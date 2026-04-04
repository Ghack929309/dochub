"""
ARQ worker — run with: arq backend.worker.WorkerSettings
"""

from arq.connections import RedisSettings

from backend.config import get_settings
from backend.tasks.ingest import process_document


def get_redis_settings() -> RedisSettings:
    settings = get_settings()
    url = settings.redis_url
    # Parse redis://host:port into RedisSettings
    if url.startswith("redis://"):
        stripped = url[len("redis://"):]
        if ":" in stripped:
            host, port_str = stripped.split(":", 1)
            port = int(port_str.split("/")[0])
        else:
            host = stripped.split("/")[0]
            port = 6379
    else:
        host = "localhost"
        port = 6379

    return RedisSettings(host=host, port=port)


class WorkerSettings:
    functions = [process_document]
    redis_settings = get_redis_settings()
    max_jobs = 3
    job_timeout = 600  # 10 minutes per document
