import asyncio
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.config import get_settings
from backend.pgmq import QueueUnavailableError, close_queue_pool, init_queue_pool
from backend.routers import auth, chat, documents, health, jobs, search, upload, usage

# Make our INFO logs visible when no logging has been configured yet.
# This avoids overriding or duplicating handlers installed by uvicorn/gunicorn.
if not logging.getLogger().handlers:
    logging.basicConfig(
        level=os.environ.get("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s — %(message)s",
    )

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    # Startup: create PGMQ queue pool for job enqueuing
    try:
        await init_queue_pool()
        logger.info("PGMQ queue pool connected")
    except Exception:
        logger.warning("PGMQ queue pool not available — jobs will not be enqueued")

    # ── Search subsystem warm-up ────────────────────────────────────────
    # Eagerly init the async DB pool for search queries.
    try:
        from backend.services.search_service import init_pool

        await init_pool()
    except Exception as exc:
        logger.warning("Search DB pool init skipped: %s", exc)

    # ── Cross-encoder reranker warm-up (API process only) ───────────────
    # Runs in a background thread so it never blocks request handling.
    # The worker does NOT import reranking_service, so the model only
    # loads in this process.
    if settings.enable_reranker:
        try:
            from backend.services.reranking_service import warmup_reranker

            loop = asyncio.get_running_loop()
            loop.run_in_executor(None, warmup_reranker)
            logger.info("Cross-encoder reranker warmup scheduled (background)")
        except Exception as exc:
            logger.warning("Reranker warmup scheduling failed (non-fatal): %s", exc)

    yield
    # Shutdown: close pools
    try:
        from backend.services.search_service import close_pool

        await close_pool()
    except Exception as exc:
        logger.warning("Search DB pool close failed: %s", exc)
    await close_queue_pool()


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="DocOrganizer API",
        version=settings.app_version,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )

    # Configure CORS
    cors_origins = [origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(QueueUnavailableError)
    async def queue_unavailable_handler(request: Request, exc: QueueUnavailableError):
        return JSONResponse(
            status_code=503,
            content={"detail": "Job queue is currently unavailable. Please try again later."},
        )

    # Mount routers
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(documents.router)
    app.include_router(jobs.router)
    app.include_router(upload.router)
    app.include_router(search.router)
    app.include_router(chat.router)
    app.include_router(usage.router)

    @app.get("/")
    async def root():
        return {"message": "DocOrganizer API"}

    return app


app = create_app()
