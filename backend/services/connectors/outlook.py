"""Outlook connector — fetch email attachments via MS Graph delta API."""

import asyncio
import base64
import logging
from uuid import uuid4

import httpx
import msal

from backend.config import get_settings
from backend.services.connector_base import AbstractConnector, register_connector

logger = logging.getLogger(__name__)

_SUPPORTED_MIMES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/jpeg",
    "image/png",
    "image/webp",
}

_GRAPH_BASE = "https://graph.microsoft.com/v1.0"
_MAX_RETRIES = 3


def _build_msal_app() -> msal.ConfidentialClientApplication:
    settings = get_settings()
    return msal.ConfidentialClientApplication(
        client_id=settings.onedrive_client_id,
        client_credential=settings.onedrive_client_secret,
        authority="https://login.microsoftonline.com/common",
    )


def _refresh_ms_token(connected_source: dict, scopes: list[str]) -> dict:
    """Refresh MS token via MSAL. Returns updated token fields if refreshed.
    
    IMPORTANT: MS refresh tokens rotate on each use — always save the new one.
    """
    access_token = connected_source.get("access_token", "")
    expires_at = connected_source.get("token_expires_at", "")
    
    # Check if refresh is needed (within 5 min of expiry)
    if expires_at:
        try:
            from datetime import datetime, timezone
            exp = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
            if (exp - datetime.now(timezone.utc)).total_seconds() > 300:
                return {}
        except (ValueError, TypeError):
            pass
    
    refresh_token = connected_source.get("refresh_token")
    if not refresh_token:
        return {}
    
    app = _build_msal_app()
    result = app.acquire_token_by_refresh_token(refresh_token, scopes=scopes)
    
    if "access_token" in result:
        return {
            "access_token": result["access_token"],
            "refresh_token": result.get("refresh_token", refresh_token),
            "token_expires_at": _compute_expiry(result.get("expires_in", 3600)),
        }
    
    logger.warning("MSAL token refresh failed: %s", result.get("error_description", ""))
    return {}


def _compute_expiry(expires_in: int) -> str:
    from datetime import datetime, timezone, timedelta
    return (datetime.now(timezone.utc) + timedelta(seconds=expires_in)).isoformat()


async def _graph_get(client: httpx.AsyncClient, url: str, access_token: str) -> dict:
    """GET from MS Graph with retry on 429/503."""
    for attempt in range(_MAX_RETRIES):
        resp = await client.get(
            url,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if resp.status_code == 429 or resp.status_code == 503:
            retry_after = int(resp.headers.get("Retry-After", 2 ** attempt))
            logger.warning("MS Graph %d — retrying in %ds", resp.status_code, retry_after)
            await asyncio.sleep(retry_after)
            continue
        resp.raise_for_status()
        return resp.json()
    raise RuntimeError(f"MS Graph call failed after {_MAX_RETRIES} retries")


@register_connector("OUTLOOK")
class OutlookConnector(AbstractConnector):

    async def authenticate(self, connected_source: dict) -> dict:
        return _refresh_ms_token(
            connected_source,
            scopes=["Mail.Read", "Mail.ReadBasic"],
        )

    async def fetch_documents(
        self, connected_source: dict, storage_service, supabase
    ) -> list[dict]:
        user_id = connected_source["user_id"]
        access_token = connected_source["access_token"]
        cursor = connected_source.get("sync_cursor")
        new_docs: list[dict] = []

        async with httpx.AsyncClient(timeout=30) as client:
            if cursor:
                # Incremental sync via deltaLink
                url = cursor
            else:
                # Initial sync — messages with attachments
                url = (
                    f"{_GRAPH_BASE}/me/messages"
                    "?$filter=hasAttachments eq true"
                    "&$select=id,subject,receivedDateTime"
                    "&$top=50"
                )

            while url:
                data = await _graph_get(client, url, access_token)

                for msg in data.get("value", []):
                    try:
                        docs = await self._process_message(
                            client, msg, user_id, connected_source, access_token, storage_service, supabase
                        )
                        new_docs.extend(docs)
                    except Exception:
                        logger.exception("Failed to process Outlook message %s", msg.get("id"))

                # Pagination or deltaLink
                url = data.get("@odata.nextLink")
                if not url and "@odata.deltaLink" in data:
                    connected_source["_new_sync_cursor"] = data["@odata.deltaLink"]

        return new_docs

    async def _process_message(
        self, client, msg, user_id, source, access_token, storage, supabase
    ) -> list[dict]:
        msg_id = msg["id"]
        att_url = f"{_GRAPH_BASE}/me/messages/{msg_id}/attachments"
        att_data = await _graph_get(client, att_url, access_token)
        docs = []

        for att in att_data.get("value", []):
            # Skip inline attachments
            if att.get("isInline"):
                continue

            content_type = att.get("contentType", "")
            if content_type not in _SUPPORTED_MIMES:
                continue

            att_id = att["id"]
            provider_file_id = f"outlook:{msg_id}:{att_id}"

            # Dedup check
            existing = (
                supabase.table("synced_file_ids")
                .select("id")
                .eq("connected_source_id", source["id"])
                .eq("provider_file_id", provider_file_id)
                .execute()
            )
            if existing.data:
                continue

            # Decode attachment content
            content_bytes = att.get("contentBytes", "")
            if not content_bytes:
                continue
            data = base64.b64decode(content_bytes)

            name = att.get("name", f"attachment-{att_id}")

            # Determine file type and doc_type for path
            file_type = "PDF"
            doc_type = "pdf"
            if "image" in content_type:
                file_type = "IMAGE"
                doc_type = "image"
            elif "wordprocessing" in content_type:
                file_type = "DOCX"
                doc_type = "docx"
            elif "spreadsheet" in content_type:
                file_type = "XLSX"
                doc_type = "xlsx"

            # Upload to Tigris using structured path: {user_id}/outlook/{doc_type}/{uuid}/{filename}
            object_key = f"{user_id}/outlook/{doc_type}/{uuid4()}/{name}"
            storage.upload_bytes(object_key, data, content_type)

            doc_result = (
                supabase.table("documents")
                .insert({
                    "user_id": user_id,
                    "title": name,
                    "filename": name,
                    "content_type": content_type,
                    "file_type": file_type,
                    "file_size": len(data),
                    "object_key": object_key,
                    "status": "PENDING_UPLOAD",
                    "source": "Integration",
                })
                .execute()
            )
            doc = doc_result.data[0] if doc_result.data else {}

            if doc.get("id"):
                job_result = (
                    supabase.table("ingestion_jobs")
                    .insert({"document_id": doc["id"], "status": "QUEUED"})
                    .execute()
                )
                doc["job_id"] = job_result.data[0]["id"] if job_result.data else ""

            doc["provider_file_id"] = provider_file_id
            docs.append(doc)

        return docs

    async def revoke(self, connected_source: dict) -> bool:
        # MS Graph has no programmatic token revoke endpoint
        logger.info("MS tokens cannot be revoked programmatically — will expire naturally")
        return True

    def get_provider_name(self) -> str:
        return "OUTLOOK"
