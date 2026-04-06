"""
ARQ worker — run with: arq backend.worker.WorkerSettings
"""

from urllib.parse import urlparse

from arq import func
from arq.connections import RedisSettings

from backend.config import get_settings
from backend.tasks.ingest import process_document
from backend.tasks.reindex import reindex_all_documents


def get_redis_settings() -> RedisSettings:
    settings = get_settings()
    parsed = urlparse(settings.redis_url)
    return RedisSettings(
        host=parsed.hostname or "localhost",
        port=parsed.port or 6379,
        password=parsed.password,
        database=int(parsed.path.lstrip("/") or 0),
    )


class WorkerSettings:
    functions = [
        process_document,
        func(reindex_all_documents, name="reindex_all_documents", timeout=3600),
    ]
    redis_settings = get_redis_settings()
    max_jobs = 3
    job_timeout = 600  # 10 minutes per document
