"""REST router for integration management — connect / disconnect / sync providers."""

import logging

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
        provider=body.provider,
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
    ok = await svc.disconnect_provider(user.id, provider)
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
