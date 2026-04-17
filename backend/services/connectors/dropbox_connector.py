"""Dropbox connector — fetch files from watched folder via list_folder cursor."""

import asyncio
import logging
import mimetypes
from uuid import uuid4

import dropbox
from dropbox.exceptions import ApiError, AuthError, RateLimitError
from dropbox.files import FileMetadata, DeletedMetadata, ListFolderError

from backend.config import get_settings
from backend.services.connector_base import AbstractConnector, register_connector

logger = logging.getLogger(__name__)

_SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".xlsx", ".jpg", ".jpeg", ".png", ".webp"}

_MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB
_MAX_RETRIES = 3

_EXT_TO_MIME = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}

_EXT_TO_FILE_TYPE = {
    ".pdf": "PDF",
    ".docx": "DOCX",
    ".xlsx": "XLSX",
    ".jpg": "IMAGE",
    ".jpeg": "IMAGE",
    ".png": "IMAGE",
    ".webp": "IMAGE",
}


def _get_extension(name: str) -> str:
    """Extract lowercase file extension."""
    dot = name.rfind(".")
    return name[dot:].lower() if dot != -1 else ""


@register_connector("DROPBOX")
class DropboxConnector(AbstractConnector):

    def _build_client(self, connected_source: dict) -> dropbox.Dropbox:
        settings = get_settings()
        return dropbox.Dropbox(
            oauth2_access_token=connected_source.get("access_token"),
            oauth2_refresh_token=connected_source.get("refresh_token"),
            app_key=settings.dropbox_app_key,
            app_secret=settings.dropbox_app_secret,
        )

    async def authenticate(self, connected_source: dict) -> dict:
        dbx = self._build_client(connected_source)
        try:
            # check_and_refresh_access_token triggers refresh if needed
            dbx.check_and_refresh_access_token()
            if dbx._oauth2_access_token != connected_source.get("access_token"):
                return {
                    "access_token": dbx._oauth2_access_token,
                }
        except AuthError:
            logger.warning("Dropbox auth failed — token may be invalid")
        return {}

    async def fetch_documents(
        self, connected_source: dict, storage_service, supabase
    ) -> list[dict]:
        dbx = self._build_client(connected_source)
        user_id = connected_source["user_id"]
        cursor = connected_source.get("sync_cursor")
        watched_folder = connected_source.get("watched_folder") or ""
        new_docs: list[dict] = []

        entries: list[FileMetadata] = []

        if cursor:
            # Incremental sync
            try:
                result = await self._retry_call(dbx.files_list_folder_continue, cursor)
            except ApiError as e:
                if isinstance(e.error, ListFolderError) or "reset" in str(e):
                    logger.warning("Dropbox cursor expired, falling back to full scan")
                    cursor = None
                else:
                    raise

        if not cursor:
            # Initial sync
            result = await self._retry_call(
                dbx.files_list_folder, watched_folder, recursive=False, limit=100
            )

        entries.extend(result.entries)
        while result.has_more:
            result = await self._retry_call(dbx.files_list_folder_continue, result.cursor)
            entries.extend(result.entries)

        connected_source["_new_sync_cursor"] = result.cursor

        # Process entries
        for entry in entries:
            if isinstance(entry, DeletedMetadata):
                continue
            if not isinstance(entry, FileMetadata):
                continue

            try:
                doc = await self._process_entry(
                    dbx, entry, user_id, connected_source, storage_service, supabase
                )
                if doc:
                    new_docs.append(doc)
            except Exception:
                logger.exception("Failed to process Dropbox file %s", entry.name)

        return new_docs

    async def _process_entry(
        self, dbx, entry: FileMetadata, user_id, source, storage, supabase
    ) -> dict | None:
        ext = _get_extension(entry.name)
        if ext not in _SUPPORTED_EXTENSIONS:
            return None

        if entry.size > _MAX_FILE_SIZE:
            logger.warning("Skipping Dropbox file %s — too large (%d bytes)", entry.name, entry.size)
            return None

        provider_file_id = f"dropbox:{entry.id}"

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

        # Download file
        _, response = await self._retry_call(dbx.files_download, entry.path_lower)
        data = response.content

        content_type = _EXT_TO_MIME.get(ext, "application/octet-stream")
        file_type = _EXT_TO_FILE_TYPE.get(ext, "PDF")
        name = entry.name

        # Upload to Tigris using structured path: {user_id}/dropbox/{doc_type}/{uuid}/{filename}
        doc_type = file_type.lower()
        object_key = f"{user_id}/dropbox/{doc_type}/{uuid4()}/{name}"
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
        return doc

    async def revoke(self, connected_source: dict) -> bool:
        dbx = self._build_client(connected_source)
        try:
            dbx.auth_token_revoke()
            return True
        except Exception:
            logger.warning("Dropbox token revoke failed — token will expire naturally")
            return True

    def get_provider_name(self) -> str:
        return "DROPBOX"

    async def _retry_call(self, fn, *args, **kwargs):
        """Retry Dropbox SDK calls (in a thread) on rate limit with async backoff."""
        for attempt in range(_MAX_RETRIES):
            try:
                return await asyncio.to_thread(fn, *args, **kwargs)
            except RateLimitError as e:
                wait = e.backoff if hasattr(e, "backoff") else 2 ** attempt
                logger.warning("Dropbox rate limit — retrying in %ds", wait)
                await asyncio.sleep(wait)
        return await asyncio.to_thread(fn, *args, **kwargs)  # Final attempt without catching
