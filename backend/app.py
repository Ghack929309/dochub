import logging
from contextlib import asynccontextmanager

from arq.connections import create_pool
from fastapi import FastAPI

from backend.config import get_settings
from backend.routers import auth, documents, health, jobs, search, upload, usage
from backend.worker import get_redis_settings

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: create ARQ pool for job enqueuing
    try:
        app.state.arq_pool = await create_pool(get_redis_settings())
        logger.info("ARQ Redis pool connected")
    except Exception:
        logger.warning("Redis not available — jobs will not be enqueued")
        app.state.arq_pool = None

    # ── Search subsystem warm-up ────────────────────────────────────────
    # The reranker model is already pre-loading via a background thread
    # started at module-import time (reranking_service.py).
    # Here we eagerly init the DB pool and pre-warm the OpenAI TLS
    # connection so the *first* search query is as fast as subsequent ones.
    try:
        from backend.services.search_service import warmup_pool
        warmup_pool()
    except Exception as exc:
        logger.warning("DB pool warmup skipped: %s", exc)

    try:
        from backend.services.embedding_service import EmbeddingService
        _embed_svc = EmbeddingService()
        await _embed_svc.warmup()
    except Exception as exc:
        logger.warning("OpenAI warmup skipped: %s", exc)

    yield
    # Shutdown: close pool
    if getattr(app.state, "arq_pool", None):
        await app.state.arq_pool.close()


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="DocOrganizer API",
        version=settings.app_version,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )

    # Mount routers
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(documents.router)
    app.include_router(jobs.router)
    app.include_router(upload.router)
    app.include_router(search.router)
    app.include_router(usage.router)

    @app.get("/")
    async def root():
        return {"message": "DocOrganizer API"}

    return app


app = create_app()
