"""Gmail connector — fetch email attachments via Gmail API."""

import asyncio
import base64
import logging
import time
from uuid import uuid4

from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from googleapiclient.discovery import build

from backend.config import get_settings
from backend.services.connector_base import AbstractConnector, register_connector

logger = logging.getLogger(__name__)

# MIME types we accept from email attachments
_SUPPORTED_MIMES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/jpeg",
    "image/png",
    "image/webp",
}

_MAX_RESULTS = 50
_MAX_RETRIES = 3


def _build_google_creds(source: dict) -> Credentials:
    """Build google-auth Credentials from a connected-source dict."""
    settings = get_settings()
    return Credentials(
        token=source["access_token"],
        refresh_token=source.get("refresh_token"),
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
    )


def _refresh_if_needed(creds: Credentials) -> dict:
    """Proactively refresh if token expires within 5 min.

    Returns updated token fields dict, or empty dict if no refresh needed.
    """
    if creds.expired or (creds.expiry and creds.expiry.timestamp() - time.time() < 300):
        creds.refresh(Request())
        return {
            "access_token": creds.token,
            "refresh_token": creds.refresh_token,
            "token_expires_at": creds.expiry.isoformat() if creds.expiry else None,
        }
    return {}


async def _retry_on_rate_limit(fn, *args, max_retries=_MAX_RETRIES, **kwargs):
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


def _mime_to_doc_type(mime: str) -> str:
    if "image" in mime:
        return "image"
    if "wordprocessing" in mime:
        return "docx"
    if "spreadsheet" in mime:
        return "xlsx"
    return "pdf"


@register_connector("GMAIL")
class GmailConnector(AbstractConnector):

    async def authenticate(self, connected_source: dict) -> dict:
        creds = _build_google_creds(connected_source)
        return _refresh_if_needed(creds)

    async def fetch_documents(
        self, connected_source: dict, storage_service, supabase
    ) -> list[dict]:
        creds = _build_google_creds(connected_source)
        service = build("gmail", "v1", credentials=creds, cache_discovery=False)
        user_id = connected_source["user_id"]
        cursor = connected_source.get("sync_cursor")

        new_docs: list[dict] = []
        message_ids: list[str] = []

        if cursor:
            # Incremental sync via history API
            try:
                history = await _retry_on_rate_limit(
                    service.users().history().list,
                    userId="me",
                    startHistoryId=cursor,
                    historyTypes=["messageAdded"],
                )
                for record in history.get("history", []):
                    for msg_added in record.get("messagesAdded", []):
                        message_ids.append(msg_added["message"]["id"])
                # Update cursor to latest historyId
                if history.get("historyId"):
                    connected_source["_new_sync_cursor"] = history["historyId"]
            except Exception as exc:
                if "404" in str(exc):
                    # historyId too old — fall back to full scan
                    logger.warning("Gmail historyId expired, falling back to full scan")
                    cursor = None
                else:
                    raise

        if not cursor:
            # Initial sync — get recent messages with attachments
            result = await _retry_on_rate_limit(
                service.users().messages().list,
                userId="me",
                q="has:attachment",
                maxResults=_MAX_RESULTS,
            )
            message_ids = [m["id"] for m in result.get("messages", [])]
            # Set initial cursor
            profile = await _retry_on_rate_limit(service.users().getProfile, userId="me")
            connected_source["_new_sync_cursor"] = profile.get("historyId", "")

        # Process each message
        for msg_id in message_ids:
            try:
                msg = await _retry_on_rate_limit(
                    service.users().messages().get,
                    userId="me",
                    id=msg_id,
                    format="full",
                )
                docs = await self._process_message(
                    service, msg, user_id, connected_source, storage_service, supabase
                )
                new_docs.extend(docs)
            except Exception:
                logger.exception("Failed to process Gmail message %s", msg_id)

        return new_docs

    async def _process_message(
        self, service, msg: dict, user_id: str, source: dict, storage, supabase
    ) -> list[dict]:
        """Extract attachments from a message and upload to Tigris."""
        docs = []
        parts = msg.get("payload", {}).get("parts", [])

        for part in parts:
            mime = part.get("mimeType", "")
            filename = part.get("filename", "")
            att_id = part.get("body", {}).get("attachmentId")

            if not att_id or not filename or mime not in _SUPPORTED_MIMES:
                continue

            provider_file_id = f"gmail:{msg['id']}:{att_id}"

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

            # Download attachment
            att = await _retry_on_rate_limit(
                service.users().messages().attachments().get,
                userId="me",
                messageId=msg["id"],
                id=att_id,
            )
            data = base64.urlsafe_b64decode(att["data"])

            # Upload to Tigris using structured path: {user_id}/gmail/{doc_type}/{uuid}/{filename}
            doc_type = _mime_to_doc_type(mime)
            object_key = f"{user_id}/gmail/{doc_type}/{uuid4()}/{filename}"
            storage.upload_bytes(object_key, data, mime)

            # Determine file type
            if doc_type == "pdf":
                file_type = "PDF"
            elif doc_type == "image":
                file_type = "IMAGE"
            elif doc_type == "docx":
                file_type = "DOCX"
            elif doc_type == "xlsx":
                file_type = "XLSX"
            else:
                file_type = "PDF"

            # Create document row
            subject = ""
            for header in msg.get("payload", {}).get("headers", []):
                if header["name"].lower() == "subject":
                    subject = header["value"]
                    break

            title = filename or subject or "Gmail attachment"
            doc_result = (
                supabase.table("documents")
                .insert(
                    {
                        "user_id": user_id,
                        "title": title,
                        "filename": filename,
                        "content_type": mime,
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

            # Create ingestion job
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
        return "GMAIL"
