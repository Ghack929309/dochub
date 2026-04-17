"""REST router for integration management — connect / disconnect / sync providers."""

import logging
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from backend.auth import get_current_user, get_supabase_client
from backend.services.connector_service import ConnectorService
from backend.services.storage_service import StorageService
from backend.services.token_encryption_service import TokenEncryptionService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/integrations", tags=["integrations"])


# ── Request / Response models ─────────────────────────────────────────────────


class ConnectRequest(BaseModel):
    provider: str
    access_token: str
    refresh_token: str | None = None
    expires_at: str | None = None
    metadata: dict | None = None


class ConnectResponse(BaseModel):
    id: str
    provider: str
    status: str


class SyncResponse(BaseModel):
    status: str
    connected_source_id: str


class SourceItem(BaseModel):
    id: str
    provider: str
    status: str
    watched_folder: str | None = None
    sync_frequency: str | None = None
    last_sync_at: str | None = None
    last_sync_doc_count: int = 0
    provider_metadata: dict | None = None
    created_at: str | None = None


class SourceListResponse(BaseModel):
    sources: list[SourceItem]


class SyncHistoryItem(BaseModel):
    id: str
    documents_imported: int
    error: str | None = None
    synced_at: str


class SyncHistoryResponse(BaseModel):
    history: list[SyncHistoryItem]


# ── Dependency helpers ────────────────────────────────────────────────────────


def _get_connector_service(request: Request) -> ConnectorService:
    redis = getattr(request.app.state, "arq_pool", None)
    return ConnectorService(
        supabase=get_supabase_client(),
        storage=StorageService(),
        encryption=TokenEncryptionService(),
        redis=redis,
    )


# ── Endpoints ─────────────────────────────────────────────────────────────────


@router.post("/connect", response_model=ConnectResponse, status_code=201)
async def connect_provider(
    body: ConnectRequest,
    user=Depends(get_current_user),
    svc: ConnectorService = Depends(_get_connector_service),
):
    source = await svc.connect_provider(
        user_id=user.id,
        provider=body.provider.upper(),
        access_token=body.access_token,
        refresh_token=body.refresh_token,
        expires_at=body.expires_at,
        metadata=body.metadata,
    )
    return ConnectResponse(
        id=source["id"],
        provider=source["provider"],
        status=source["status"],
    )


@router.post("/{provider}/disconnect")
async def disconnect_provider(
    provider: str,
    user=Depends(get_current_user),
    svc: ConnectorService = Depends(_get_connector_service),
):
    ok = await svc.disconnect_provider(user.id, provider.upper())
    if not ok:
        raise HTTPException(status_code=404, detail="Source not found")
    return {"status": "disconnected"}


@router.get("/sources", response_model=SourceListResponse)
async def list_sources(
    user=Depends(get_current_user),
    svc: ConnectorService = Depends(_get_connector_service),
):
    sources = await svc.get_sources(user.id)
    return SourceListResponse(sources=sources)


@router.post("/{provider}/sync", response_model=SyncResponse)
async def trigger_sync(
    provider: str,
    request: Request,
    user=Depends(get_current_user),
):
    """Manually trigger a sync — enqueues an ARQ job rather than blocking."""
    db = get_supabase_client()
    result = (
        db.table("connected_sources")
        .select("id")
        .eq("user_id", user.id)
        .eq("provider", provider.upper())
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Source not found")

    source_id = result.data[0]["id"]

    redis = getattr(request.app.state, "arq_pool", None)
    if redis:
        await redis.enqueue_job("sync_provider", source_id)
    else:
        logger.warning("Redis unavailable — sync not enqueued")
        raise HTTPException(status_code=503, detail="Job queue unavailable")

    return SyncResponse(status="sync_queued", connected_source_id=source_id)


@router.get("/{source_id}/history", response_model=SyncHistoryResponse)
async def get_sync_history(
    source_id: str,
    user=Depends(get_current_user),
):
    db = get_supabase_client()

    # Verify the source belongs to the user
    source = (
        db.table("connected_sources")
        .select("id")
        .eq("id", source_id)
        .eq("user_id", user.id)
        .execute()
    )
    if not source.data:
        raise HTTPException(status_code=404, detail="Source not found")

    result = (
        db.table("sync_history")
        .select("id, documents_imported, error, synced_at")
        .eq("connected_source_id", source_id)
        .order("synced_at", desc=True)
        .limit(50)
        .execute()
    )
    return SyncHistoryResponse(history=result.data or [])


# ── Webhook endpoints ────────────────────────────────────────────────────────


class GmailPushPayload(BaseModel):
    message: dict


class DropboxWebhookPayload(BaseModel):
    list_folder: dict | None = None


@router.post("/webhooks/gmail")
async def gmail_webhook(
    body: GmailPushPayload,
    request: Request,
):
    """Gmail push notification receiver — enqueues sync for the matching source."""
    import base64
    import json

    from backend.config import get_settings

    settings = get_settings()

    # Verify shared secret token appended to the push subscription URL
    # (configure push endpoint as <base_url>/webhooks/gmail?token=<secret>)
    if settings.pubsub_verification_token:
        provided = request.query_params.get("token", "")
        if not provided or not secrets.compare_digest(
            provided, settings.pubsub_verification_token
        ):
            raise HTTPException(status_code=403, detail="Invalid verification token")

    # Decode Pub/Sub message data
    raw = body.message.get("data", "")
    try:
        decoded = json.loads(base64.b64decode(raw))
        email = decoded.get("emailAddress", "")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid push data")

    if not email:
        raise HTTPException(status_code=400, detail="No emailAddress in notification")

    db = get_supabase_client()
    result = (
        db.table("connected_sources")
        .select("id")
        .eq("provider", "GMAIL")
        .eq("provider_metadata->>email", email)
        .limit(1)
        .execute()
    )

    source = (result.data or [None])[0]
    source_id = source["id"] if source else None

    if not source_id:
        logger.warning("Gmail webhook — no source found for %s", email)
        return {"status": "ignored"}

    redis = getattr(request.app.state, "arq_pool", None)
    if redis:
        await redis.enqueue_job("sync_provider", source_id)

    return {"status": "ok"}


@router.get("/webhooks/dropbox")
async def dropbox_webhook_verify(request: Request):
    """Dropbox webhook challenge verification."""
    challenge = request.query_params.get("challenge")
    if challenge:
        from fastapi.responses import PlainTextResponse
        return PlainTextResponse(challenge)
    raise HTTPException(status_code=400, detail="Missing challenge")


@router.post("/webhooks/dropbox")
async def dropbox_webhook(
    request: Request,
):
    """Dropbox file change webhook — validates signature and enqueues sync."""
    import hashlib
    import hmac

    from backend.config import get_settings

    settings = get_settings()
    body_bytes = await request.body()

    # Validate X-Dropbox-Signature
    signature = request.headers.get("X-Dropbox-Signature", "")
    if settings.dropbox_app_secret:
        expected = hmac.new(
            settings.dropbox_app_secret.encode(),
            body_bytes,
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(signature, expected):
            raise HTTPException(status_code=403, detail="Invalid signature")

    import json
    try:
        payload = json.loads(body_bytes)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON")

    accounts = (payload.get("list_folder") or {}).get("accounts", [])
    if not accounts:
        return {"status": "ignored"}

    db = get_supabase_client()
    redis = getattr(request.app.state, "arq_pool", None)

    for account_id in accounts:
        result = (
            db.table("connected_sources")
            .select("id, provider_metadata")
            .eq("provider", "DROPBOX")
            .execute()
        )
        for src in result.data or []:
            meta = src.get("provider_metadata") or {}
            if meta.get("account_id") == account_id:
                if redis:
                    await redis.enqueue_job("sync_provider", src["id"])
                break

    return {"status": "ok"}
