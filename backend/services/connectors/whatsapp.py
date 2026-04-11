"""WhatsApp connector — communicates with Baileys sidecar via HTTP."""

import base64
import logging
from uuid import uuid4

import httpx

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


@register_connector("WHATSAPP")
class WhatsAppConnector(AbstractConnector):

    def _sidecar_url(self) -> str:
        return get_settings().whatsapp_sidecar_url.rstrip("/")

    async def authenticate(self, connected_source: dict) -> dict:
        url = self._sidecar_url()
        user_id = connected_source["user_id"]

        try:
            async with httpx.AsyncClient(timeout=10) as client:
                # Check status first
                status_resp = await client.get(f"{url}/status", params={"userId": user_id})
                status_resp.raise_for_status()
                status = status_resp.json()

                if status.get("connected"):
                    return {"status": "connected"}

                # Start connection — will generate QR
                connect_resp = await client.post(
                    f"{url}/connect", json={"userId": user_id}
                )
                connect_resp.raise_for_status()
                result = connect_resp.json()

                # Store QR in provider_metadata for frontend to render
                if result.get("qr"):
                    return {
                        "status": "qr_pending",
                        "_provider_metadata": {"qr": result["qr"]},
                    }
                return {"status": result.get("status", "connecting")}

        except httpx.ConnectError:
            raise RuntimeError(
                f"WhatsApp sidecar not reachable at {url}. "
                "Ensure the sidecar is running (docker-compose up whatsapp-sidecar)."
            )

    async def fetch_documents(
        self, connected_source: dict, storage_service, supabase
    ) -> list[dict]:
        url = self._sidecar_url()
        user_id = connected_source["user_id"]
        cursor = connected_source.get("sync_cursor")  # ISO timestamp
        metadata = connected_source.get("provider_metadata") or {}
        contacts = metadata.get("contacts", [])
        groups = metadata.get("groups", [])
        new_docs: list[dict] = []

        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(
                    f"{url}/messages",
                    json={
                        "userId": user_id,
                        "since": cursor or "1970-01-01T00:00:00Z",
                        "contacts": contacts,
                        "groups": groups,
                    },
                )
                resp.raise_for_status()
                messages = resp.json().get("messages", [])

        except httpx.ConnectError:
            raise RuntimeError(
                f"WhatsApp sidecar not reachable at {url}. Cannot fetch messages."
            )

        latest_ts = cursor
        for msg in messages:
            try:
                doc = await self._process_message(
                    msg, user_id, connected_source, storage_service, supabase
                )
                if doc:
                    new_docs.append(doc)
                # Track latest timestamp for cursor
                ts = msg.get("timestamp", "")
                if ts and (not latest_ts or ts > latest_ts):
                    latest_ts = ts
            except Exception:
                logger.exception("Failed to process WhatsApp message %s", msg.get("id"))

        if latest_ts:
            connected_source["_new_sync_cursor"] = latest_ts

        return new_docs

    async def _process_message(
        self, msg, user_id, source, storage, supabase
    ) -> dict | None:
        mime = msg.get("mimeType", "")
        if mime not in _SUPPORTED_MIMES:
            return None

        msg_id = msg.get("id", "")
        provider_file_id = f"whatsapp:{msg_id}"

        # Dedup check
        existing = (
            supabase.table("synced_file_ids")
            .select("id")
            .eq("connected_source_id", source["id"])
            .eq("provider_file_id", provider_file_id)
            .execute()
        )
        if existing.data:
            return None

        # Decode base64 media
        data_b64 = msg.get("data", "")
        if not data_b64:
            return None
        data = base64.b64decode(data_b64)

        name = msg.get("fileName", f"whatsapp-{msg_id}")

        # Determine file type and doc_type for path
        file_type = "PDF"
        doc_type = "pdf"
        if "image" in mime:
            file_type = "IMAGE"
            doc_type = "image"
        elif "wordprocessing" in mime:
            file_type = "DOCX"
            doc_type = "docx"
        elif "spreadsheet" in mime:
            file_type = "XLSX"
            doc_type = "xlsx"

        # Upload to Tigris using structured path: {user_id}/whatsapp/{doc_type}/{uuid}/{filename}
        object_key = f"{user_id}/whatsapp/{doc_type}/{uuid4()}/{name}"
        storage.upload_bytes(object_key, data, mime)

        doc_result = (
            supabase.table("documents")
            .insert({
                "user_id": user_id,
                "title": name,
                "filename": name,
                "content_type": mime,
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
        return doc

    async def revoke(self, connected_source: dict) -> bool:
        url = self._sidecar_url()
        user_id = connected_source["user_id"]

        try:
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.post(
                    f"{url}/disconnect", json={"userId": user_id}
                )
                resp.raise_for_status()
                return True
        except Exception:
            logger.warning("WhatsApp disconnect failed — sidecar may be down")
            return True

    def get_provider_name(self) -> str:
        return "WHATSAPP"
