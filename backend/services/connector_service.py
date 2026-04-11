"""Orchestration service for provider sync lifecycle."""

import logging
from datetime import datetime, timezone

from supabase import Client

import backend.services.connectors  # Ensure @register_connector decorators run
from backend.services.connector_base import get_connector
from backend.services.storage_service import StorageService
from backend.services.token_encryption_service import TokenEncryptionService

logger = logging.getLogger(__name__)


class ConnectorService:
    """High-level orchestrator — resolves the right connector, manages
    token encryption, drives the sync lifecycle, and records audit trails.
    """

    def __init__(
        self,
        supabase: Client,
        storage: StorageService,
        encryption: TokenEncryptionService,
        redis=None,
    ) -> None:
        self._db = supabase
        self._storage = storage
        self._encryption = encryption
        self._redis = redis

    # ── Connect / Disconnect ──────────────────────────────────────────

    async def connect_provider(
        self,
        user_id: str,
        provider: str,
        access_token: str,
        refresh_token: str | None = None,
        expires_at: str | None = None,
        metadata: dict | None = None,
    ) -> dict:
        """Store encrypted tokens and create / update a ConnectedSource row."""
        encrypted_access = self._encryption.encrypt(access_token)
        encrypted_refresh = (
            self._encryption.encrypt(refresh_token) if refresh_token else None
        )

        row = {
            "user_id": user_id,
            "provider": provider,
            "access_token": encrypted_access,
            "refresh_token": encrypted_refresh,
            "token_expires_at": expires_at,
            "status": "CONNECTED",
            "provider_metadata": metadata,
        }

        result = (
            self._db.table("connected_sources")
            .upsert(row, on_conflict="user_id,provider")
            .execute()
        )
        source = result.data[0] if result.data else row

        # Audit log
        self._db.table("audit_logs").insert(
            {
                "user_id": user_id,
                "action": "SOURCE_CONNECTED",
                "resource_type": "connected_source",
                "resource_id": source.get("id"),
                "metadata": {"provider": provider},
            }
        ).execute()

        return source

    async def disconnect_provider(self, user_id: str, provider: str) -> bool:
        """Revoke tokens at the provider and mark source as DISCONNECTED."""
        result = (
            self._db.table("connected_sources")
            .select("*")
            .eq("user_id", user_id)
            .eq("provider", provider)
            .execute()
        )
        if not result.data:
            return False

        source = result.data[0]

        # Decrypt for revocation
        source["access_token"] = self._encryption.decrypt(source["access_token"])
        if source.get("refresh_token"):
            source["refresh_token"] = self._encryption.decrypt(
                source["refresh_token"]
            )

        connector = get_connector(provider)
        try:
            await connector.revoke(source)
        except Exception:
            logger.warning("Token revocation failed for %s — continuing disconnect", provider)

        # Clear tokens and mark disconnected (NULL so decrypt is never attempted)
        self._db.table("connected_sources").update(
            {
                "access_token": None,
                "refresh_token": None,
                "status": "DISCONNECTED",
            }
        ).eq("id", source["id"]).execute()

        self._db.table("audit_logs").insert(
            {
                "user_id": user_id,
                "action": "SOURCE_DISCONNECTED",
                "resource_type": "connected_source",
                "resource_id": source["id"],
                "metadata": {"provider": provider},
            }
        ).execute()

        return True

    # ── Sync ──────────────────────────────────────────────────────────

    async def sync_provider(self, connected_source_id: str) -> dict:
        """Run a full sync cycle for one connected source."""
        result = (
            self._db.table("connected_sources")
            .select("*")
            .eq("id", connected_source_id)
            .execute()
        )
        if not result.data:
            raise ValueError(f"ConnectedSource {connected_source_id} not found")

        source = result.data[0]

        # Guard: refuse to sync a source that is not CONNECTED or has no token
        if source.get("status") != "CONNECTED" or not source.get("access_token"):
            raise ValueError(
                f"ConnectedSource {connected_source_id} is not available for sync"
            )

        # Decrypt tokens
        source["access_token"] = self._encryption.decrypt(source["access_token"])
        if source.get("refresh_token"):
            source["refresh_token"] = self._encryption.decrypt(
                source["refresh_token"]
            )

        connector = get_connector(source["provider"])

        # ── Authenticate / refresh ────────────────────────────────────
        try:
            updated_tokens = await connector.authenticate(source)
            if updated_tokens:
                # Detect "connection pending" responses (e.g. WhatsApp QR scan).
                # authenticate() may return {"status": "qr_pending", ...} when the
                # provider is not yet fully connected.  In that case we must NOT
                # proceed to fetch_documents — instead persist any provider_metadata
                # (e.g. the QR payload) and return early without marking ERROR.
                connection_status = updated_tokens.get("status")
                if connection_status and connection_status != "connected":
                    db_update: dict = {"status": "PENDING"}
                    if "_provider_metadata" in updated_tokens:
                        db_update["provider_metadata"] = updated_tokens[
                            "_provider_metadata"
                        ]
                    self._db.table("connected_sources").update(db_update).eq(
                        "id", connected_source_id
                    ).execute()
                    return {
                        "documents_synced": 0,
                        "pending": True,
                        "connection_status": connection_status,
                    }

                # Normal token refresh — only process standard token fields.
                encrypted_updates = {}
                if "access_token" in updated_tokens:
                    source["access_token"] = updated_tokens["access_token"]
                    encrypted_updates["access_token"] = self._encryption.encrypt(
                        updated_tokens["access_token"]
                    )
                if "refresh_token" in updated_tokens:
                    source["refresh_token"] = updated_tokens["refresh_token"]
                    encrypted_updates["refresh_token"] = self._encryption.encrypt(
                        updated_tokens["refresh_token"]
                    )
                if "token_expires_at" in updated_tokens:
                    encrypted_updates["token_expires_at"] = updated_tokens[
                        "token_expires_at"
                    ]
                if encrypted_updates:
                    self._db.table("connected_sources").update(
                        encrypted_updates
                    ).eq("id", connected_source_id).execute()
        except Exception as exc:
            logger.error("Auth failed for source %s: %s", connected_source_id, exc)
            self._db.table("connected_sources").update({"status": "ERROR"}).eq(
                "id", connected_source_id
            ).execute()
            self._record_sync_history(connected_source_id, 0, str(exc))
            raise

        # ── Mark syncing ──────────────────────────────────────────────
        self._db.table("connected_sources").update({"status": "SYNCING"}).eq(
            "id", connected_source_id
        ).execute()

        # ── Fetch documents ───────────────────────────────────────────
        try:
            new_docs = await connector.fetch_documents(
                source, self._storage, self._db
            )
        except Exception as exc:
            logger.error("Fetch failed for source %s: %s", connected_source_id, exc)
            self._db.table("connected_sources").update({"status": "ERROR"}).eq(
                "id", connected_source_id
            ).execute()
            self._record_sync_history(connected_source_id, 0, str(exc))
            raise

        # ── Record synced file IDs ────────────────────────────────────
        synced_file_rows = [
            {
                "connected_source_id": connected_source_id,
                "provider_file_id": doc["provider_file_id"],
                "document_id": doc.get("id"),
            }
            for doc in new_docs
            if doc.get("provider_file_id")
        ]
        if synced_file_rows:
            self._db.table("synced_file_ids").upsert(
                synced_file_rows,
                on_conflict="connected_source_id,provider_file_id",
            ).execute()

        # ── Enqueue ingestion jobs ────────────────────────────────────
        if self._redis and new_docs:
            for doc in new_docs:
                try:
                    await self._redis.enqueue_job(
                        "process_document", doc["id"], doc.get("job_id", "")
                    )
                except Exception:
                    logger.warning("Failed to enqueue job for doc %s", doc["id"])

        # ── Update source state ───────────────────────────────────────
        now = datetime.now(timezone.utc).isoformat()
        update_payload: dict = {
            "status": "CONNECTED",
            "last_sync_at": now,
            "last_sync_doc_count": len(new_docs),
        }
        # Persist cursor if connector updated it
        if source.get("_new_sync_cursor"):
            update_payload["sync_cursor"] = source["_new_sync_cursor"]

        self._db.table("connected_sources").update(update_payload).eq(
            "id", connected_source_id
        ).execute()

        self._record_sync_history(connected_source_id, len(new_docs))

        return {"documents_synced": len(new_docs), "errors": []}

    # ── List sources (safe — no tokens exposed) ───────────────────────

    async def get_sources(self, user_id: str) -> list[dict]:
        """Return all connected sources for a user, without token fields."""
        result = (
            self._db.table("connected_sources")
            .select(
                "id, provider, status, watched_folder, sync_frequency, "
                "last_sync_at, last_sync_doc_count, provider_metadata, created_at"
            )
            .eq("user_id", user_id)
            .execute()
        )
        return result.data or []

    # ── Helpers ───────────────────────────────────────────────────────

    def _record_sync_history(
        self, connected_source_id: str, docs_imported: int, error: str | None = None
    ) -> None:
        self._db.table("sync_history").insert(
            {
                "connected_source_id": connected_source_id,
                "documents_imported": docs_imported,
                "error": error,
            }
        ).execute()
