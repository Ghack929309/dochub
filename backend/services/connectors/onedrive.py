"""OneDrive connector — fetch files from watched folder via MS Graph delta API."""

import logging
import time
from uuid import uuid4

import httpx

from backend.config import get_settings
from backend.services.connector_base import AbstractConnector, register_connector
from backend.services.connectors.outlook import _refresh_ms_token, _graph_get, _GRAPH_BASE

logger = logging.getLogger(__name__)

_SUPPORTED_MIMES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/jpeg",
    "image/png",
    "image/webp",
}

_MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB


@register_connector("ONEDRIVE")
class OneDriveConnector(AbstractConnector):

    async def authenticate(self, connected_source: dict) -> dict:
        return _refresh_ms_token(
            connected_source,
            scopes=["Files.Read", "Files.Read.All"],
        )

    async def fetch_documents(
        self, connected_source: dict, storage_service, supabase
    ) -> list[dict]:
        user_id = connected_source["user_id"]
        access_token = connected_source["access_token"]
        cursor = connected_source.get("sync_cursor")
        watched_folder = connected_source.get("watched_folder") or "root"
        new_docs: list[dict] = []

        async with httpx.AsyncClient(timeout=30) as client:
            if cursor:
                # Incremental sync via deltaLink
                url = cursor
            else:
                # Initial sync — list files in folder
                if watched_folder == "root":
                    url = (
                        f"{_GRAPH_BASE}/me/drive/root/delta"
                        "?$select=id,name,file,size,parentReference"
                        "&$top=100"
                    )
                else:
                    url = (
                        f"{_GRAPH_BASE}/me/drive/items/{watched_folder}/delta"
                        "?$select=id,name,file,size,parentReference"
                        "&$top=100"
                    )

            while url:
                data = await _graph_get(client, url, access_token)

                for item in data.get("value", []):
                    # Skip folders and deleted items
                    if "file" not in item or "@microsoft.graph.downloadUrl" not in item:
                        if "@removed" in item:
                            continue
                        # Items without file property are folders
                        if "file" not in item:
                            continue

                    try:
                        doc = await self._process_item(
                            client, item, user_id, connected_source, access_token, storage_service, supabase
                        )
                        if doc:
                            new_docs.append(doc)
                    except Exception:
                        logger.exception("Failed to process OneDrive item %s", item.get("name"))

                # Pagination or deltaLink
                url = data.get("@odata.nextLink")
                if not url and "@odata.deltaLink" in data:
                    connected_source["_new_sync_cursor"] = data["@odata.deltaLink"]

        return new_docs

    async def _process_item(
        self, client, item, user_id, source, access_token, storage, supabase
    ) -> dict | None:
        file_info = item.get("file", {})
        mime = file_info.get("mimeType", "")
        name = item.get("name", "unknown")
        size = int(item.get("size", 0))
        item_id = item["id"]

        if mime not in _SUPPORTED_MIMES:
            return None

        if size > _MAX_FILE_SIZE:
            logger.warning("Skipping OneDrive file %s — too large (%d bytes)", name, size)
            return None

        provider_file_id = f"onedrive:{item_id}"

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

        # Download file content
        download_url = f"{_GRAPH_BASE}/me/drive/items/{item_id}/content"
        resp = await client.get(
            download_url,
            headers={"Authorization": f"Bearer {access_token}"},
            follow_redirects=True,
        )
        resp.raise_for_status()
        data = resp.content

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

        # Upload to Tigris using structured path: {user_id}/onedrive/{doc_type}/{uuid}/{filename}
        object_key = f"{user_id}/onedrive/{doc_type}/{uuid4()}/{name}"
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
        # MS Graph has no programmatic token revoke endpoint
        logger.info("MS tokens cannot be revoked programmatically — will expire naturally")
        return True

    def get_provider_name(self) -> str:
        return "ONEDRIVE"
