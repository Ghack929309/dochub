"""Google Drive connector — fetch files from watched folder via Changes API."""

import asyncio
import io
import logging
import time
from uuid import uuid4

from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseDownload

from backend.config import get_settings
from backend.services.connector_base import AbstractConnector, register_connector

logger = logging.getLogger(__name__)

# MIME types we accept from Drive files
_SUPPORTED_MIMES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/jpeg",
    "image/png",
    "image/webp",
}

# Google-native doc types that we export as PDF
_EXPORTABLE_MIMES = {
    "application/vnd.google-apps.document",
    "application/vnd.google-apps.spreadsheet",
}

_MAX_RETRIES = 3
_MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB


def _build_google_creds(source: dict) -> Credentials:
    settings = get_settings()
    return Credentials(
        token=source["access_token"],
        refresh_token=source.get("refresh_token"),
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
    )


def _refresh_if_needed(creds: Credentials) -> dict:
    if creds.expired or (creds.expiry and creds.expiry.timestamp() - time.time() < 300):
        creds.refresh(Request())
        return {
            "access_token": creds.token,
            "refresh_token": creds.refresh_token,
            "token_expires_at": creds.expiry.isoformat() if creds.expiry else None,
        }
    return {}


async def _retry(fn, *args, max_retries=_MAX_RETRIES, **kwargs):
    """Execute a Google API call in a thread with exponential backoff on 429.

    ``fn(*args, **kwargs)`` must return an HttpRequest; ``.execute()`` is
    called inside a thread so the event loop is never blocked.
    """
    for attempt in range(max_retries):
        try:
            req = fn(*args, **kwargs)
            return await asyncio.to_thread(req.execute)
        except Exception as exc:
            if "429" in str(exc) or "rateLimitExceeded" in str(exc):
                wait = 2 ** attempt
                logger.warning("Google API 429 — retrying in %ds (attempt %d)", wait, attempt + 1)
                await asyncio.sleep(wait)
                continue
            raise
    raise RuntimeError(f"Google API call failed after {max_retries} retries")


def _download_media(request) -> bytes:
    """Download a Drive file using MediaIoBaseDownload (blocking — run in thread)."""
    buffer = io.BytesIO()
    downloader = MediaIoBaseDownload(buffer, request)
    done = False
    while not done:
        _, done = downloader.next_chunk()
    return buffer.getvalue()


def _mime_to_doc_type(mime: str) -> str:
    if "image" in mime:
        return "image"
    if "wordprocessing" in mime:
        return "docx"
    if "spreadsheet" in mime:
        return "xlsx"
    return "pdf"


@register_connector("GOOGLE_DRIVE")
class GoogleDriveConnector(AbstractConnector):

    async def authenticate(self, connected_source: dict) -> dict:
        creds = _build_google_creds(connected_source)
        return _refresh_if_needed(creds)

    async def fetch_documents(
        self, connected_source: dict, storage_service, supabase
    ) -> list[dict]:
        creds = _build_google_creds(connected_source)
        service = build("drive", "v3", credentials=creds, cache_discovery=False)
        user_id = connected_source["user_id"]
        cursor = connected_source.get("sync_cursor")
        folder_id = connected_source.get("watched_folder") or "root"

        new_docs: list[dict] = []
        files_to_process: list[dict] = []

        if cursor:
            # Incremental sync via changes API
            try:
                result = await _retry(
                    service.changes().list,
                    pageToken=cursor,
                    fields="changes(file(id,name,mimeType,size)),newStartPageToken,nextPageToken",
                    spaces="drive",
                    pageSize=100,
                )
                for change in result.get("changes", []):
                    f = change.get("file")
                    if f and not change.get("removed"):
                        files_to_process.append(f)

                # Handle pagination
                while result.get("nextPageToken"):
                    result = await _retry(
                        service.changes().list,
                        pageToken=result["nextPageToken"],
                        fields="changes(file(id,name,mimeType,size)),newStartPageToken,nextPageToken",
                        spaces="drive",
                        pageSize=100,
                    )
                    for change in result.get("changes", []):
                        f = change.get("file")
                        if f and not change.get("removed"):
                            files_to_process.append(f)

                connected_source["_new_sync_cursor"] = result.get(
                    "newStartPageToken", cursor
                )
            except Exception as exc:
                if "404" in str(exc):
                    logger.warning("Drive pageToken expired, falling back to full scan")
                    cursor = None
                else:
                    raise

        if not cursor:
            # Initial sync — list files in watched folder
            q = f"'{folder_id}' in parents and trashed=false"
            result = await _retry(
                service.files().list,
                q=q,
                fields="files(id,name,mimeType,size),nextPageToken",
                pageSize=100,
            )
            files_to_process = result.get("files", [])

            while result.get("nextPageToken"):
                result = await _retry(
                    service.files().list,
                    q=q,
                    fields="files(id,name,mimeType,size),nextPageToken",
                    pageSize=100,
                    pageToken=result["nextPageToken"],
                )
                files_to_process.extend(result.get("files", []))

            # Get start page token for future incremental syncs
            token_result = await _retry(service.changes().getStartPageToken)
            connected_source["_new_sync_cursor"] = token_result.get("startPageToken", "")

        # Process each file
        for file_meta in files_to_process:
            try:
                doc = await self._process_file(
                    service, file_meta, user_id, connected_source, storage_service, supabase
                )
                if doc:
                    new_docs.append(doc)
            except Exception:
                logger.exception(
                    "Failed to process Drive file %s (%s)",
                    file_meta.get("name"),
                    file_meta.get("id"),
                )

        return new_docs

    async def _process_file(
        self, service, file_meta: dict, user_id: str, source: dict, storage, supabase
    ) -> dict | None:
        file_id = file_meta["id"]
        mime = file_meta.get("mimeType", "")
        name = file_meta.get("name", "unknown")
        size = int(file_meta.get("size", 0))

        # Check MIME type
        is_exportable = mime in _EXPORTABLE_MIMES
        if mime not in _SUPPORTED_MIMES and not is_exportable:
            return None

        # Skip large files
        if size > _MAX_FILE_SIZE and not is_exportable:
            logger.warning("Skipping Drive file %s — too large (%d bytes)", name, size)
            return None

        provider_file_id = f"gdrive:{file_id}"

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

        # Download file content in a thread (MediaIoBaseDownload is blocking)
        if is_exportable:
            # Export Google-native docs as PDF
            request = service.files().export_media(fileId=file_id, mimeType="application/pdf")
            content_type = "application/pdf"
            name = name.rsplit(".", 1)[0] + ".pdf" if "." in name else name + ".pdf"
        else:
            request = service.files().get_media(fileId=file_id)
            content_type = mime

        data = await asyncio.to_thread(_download_media, request)

        # Upload to Tigris using structured path: {user_id}/google_drive/{doc_type}/{uuid}/{filename}
        doc_type = _mime_to_doc_type(content_type)
        object_key = f"{user_id}/google_drive/{doc_type}/{uuid4()}/{name}"
        storage.upload_bytes(object_key, data, content_type)

        # Determine file type
        file_type = "PDF"
        if "image" in content_type:
            file_type = "IMAGE"
        elif "wordprocessing" in content_type:
            file_type = "DOCX"
        elif "spreadsheet" in content_type:
            file_type = "XLSX"

        # Create document row
        doc_result = (
            supabase.table("documents")
            .insert(
                {
                    "user_id": user_id,
                    "title": name,
                    "filename": name,
                    "content_type": content_type,
                    "file_type": file_type,
                    "file_size": len(data),
                    "object_key": object_key,
                    "status": "PENDING_UPLOAD",
                    "source": "Integration",
                }
            )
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
        import httpx

        try:
            async with httpx.AsyncClient() as client:
                resp = await client.post(
                    "https://oauth2.googleapis.com/revoke",
                    params={"token": connected_source["access_token"]},
                )
                if resp.status_code == 200:
                    return True
                logger.warning("Google token revoke returned %d", resp.status_code)
        except Exception:
            logger.warning("Google token revoke failed — token will expire naturally")
        return True

    def get_provider_name(self) -> str:
        return "GOOGLE_DRIVE"
