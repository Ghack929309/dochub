"""
ARQ worker — run with: arq backend.worker.WorkerSettings
"""

import logging
from urllib.parse import urlparse

from arq import func
from arq.connections import RedisSettings

from backend.config import get_settings
from backend.tasks.ingest import process_document
from backend.tasks.reindex import reindex_all_documents
from backend.tasks.sync import sync_provider

# ── Configure root logger so all backend.* loggers emit to console ────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    datefmt="%H:%M:%S",
)


def get_redis_settings() -> RedisSettings:
    settings = get_settings()
    parsed = urlparse(settings.redis_url)
    return RedisSettings(
        host=parsed.hostname or "localhost",
        port=parsed.port or 6379,
        password=parsed.password,
        database=int(parsed.path.lstrip("/") or 0),
        conn_timeout=30,
        conn_retries=5,
        conn_retry_delay=1,
    )


class WorkerSettings:
    functions = [
        process_document,
        func(reindex_all_documents, name="reindex_all_documents", timeout=7200),
        func(sync_provider, name="sync_provider", timeout=600),
    ]
    redis_settings = get_redis_settings()
    max_jobs = 5  # serialize jobs — Tigris returns 403 on concurrent S3 ops
    job_timeout = 600  # 10 minutes per document
