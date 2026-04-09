"""
Sync provider task — runs inside the ARQ worker.

Fetches new documents from a connected provider (Gmail, Drive, Outlook, etc.)
and feeds them into the ingestion pipeline.
"""

import logging
from functools import lru_cache

from supabase import create_client

from backend.config import get_settings
from backend.services.connector_service import ConnectorService
from backend.services.storage_service import StorageService
from backend.services.token_encryption_service import TokenEncryptionService

logger = logging.getLogger(__name__)


@lru_cache
def _storage() -> StorageService:
    return StorageService()


@lru_cache
def _encryption() -> TokenEncryptionService:
    return TokenEncryptionService()


def _supabase():
    settings = get_settings()
    return create_client(settings.supabase_url, settings.supabase_key)


async def sync_provider(ctx: dict, connected_source_id: str):
    """ARQ task: sync a connected source (fetch new documents from provider)."""
    redis = ctx.get("redis") or ctx.get("pool")

    service = ConnectorService(
        supabase=_supabase(),
        storage=_storage(),
        encryption=_encryption(),
        redis=redis,
    )
    try:
        result = await service.sync_provider(connected_source_id)
        logger.info("Sync complete for source %s: %s", connected_source_id, result)
        return result
    except Exception:
        logger.exception("Sync failed for source %s", connected_source_id)
        raise
