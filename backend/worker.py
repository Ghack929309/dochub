"""
PGMQ worker — run with: python -m backend.worker

Polls ingestion_jobs and reindex_jobs queues via pgmq.read_with_poll().
Replaces the former ARQ/Redis-backed worker.
"""

import asyncio
import gc
import logging
import signal

from backend.queue import (
    QueueMessage,
    archive_job,
    close_queue_pool,
    delete_job,
    init_queue_pool,
    read_jobs,
)
from backend.tasks.ingest import process_document
from backend.tasks.reindex import reindex_all_documents

# ── Configure root logger so all backend.* loggers emit to console ────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    datefmt="%H:%M:%S",
)

# Suppress verbose HTTP/HuggingFace chatter that fills logs at startup
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("huggingface_hub").setLevel(logging.WARNING)
logging.getLogger("huggingface_hub.utils._http").setLevel(logging.WARNING)
logging.getLogger("sentence_transformers").setLevel(logging.WARNING)
logging.getLogger("transformers").setLevel(logging.WARNING)

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 3  # 1 initial + 2 retries before dead-lettering (archive)

_shutdown = False


def _request_shutdown(*_):
    global _shutdown
    _shutdown = True
    logger.info("Shutdown requested — finishing current job then exiting")


async def _handle_ingestion(msg: QueueMessage) -> None:
    """Process a single ingestion job message."""
    payload = msg.message
    document_id = payload["document_id"]
    job_id = payload["job_id"]
    logger.info("Processing ingestion job: doc=%s job=%s (attempt %d/%d)", document_id, job_id, msg.read_ct, MAX_ATTEMPTS)
    try:
        await process_document({}, document_id, job_id)
        await delete_job("ingestion_jobs", msg.msg_id)
        logger.info("Ingestion complete: doc=%s job=%s", document_id, job_id)
        # Release Docling document objects and extraction buffers promptly
        await asyncio.to_thread(gc.collect)
    except Exception:
        if msg.read_ct >= MAX_ATTEMPTS:
            logger.exception("Ingestion failed after %d attempts — archiving to DLQ: doc=%s job=%s", msg.read_ct, document_id, job_id)
            await archive_job("ingestion_jobs", msg.msg_id)
        else:
            logger.exception("Ingestion failed (attempt %d/%d) — will retry after VT: doc=%s job=%s", msg.read_ct, MAX_ATTEMPTS, document_id, job_id)
            # Don't delete or archive — VT expires and message reappears automatically


async def _handle_reindex(msg: QueueMessage) -> None:
    """Process a single reindex job message."""
    logger.info("Processing reindex job: msg_id=%s (attempt %d/%d)", msg.msg_id, msg.read_ct, MAX_ATTEMPTS)
    try:
        result = await reindex_all_documents(msg.message)
        await delete_job("reindex_jobs", msg.msg_id)
        logger.info("Reindex complete: %s", result)
    except Exception:
        if msg.read_ct >= MAX_ATTEMPTS:
            logger.exception("Reindex failed after %d attempts — archiving to DLQ: msg_id=%s", msg.read_ct, msg.msg_id)
            await archive_job("reindex_jobs", msg.msg_id)
        else:
            logger.exception("Reindex failed (attempt %d/%d) — will retry after VT: msg_id=%s", msg.read_ct, MAX_ATTEMPTS, msg.msg_id)
            # Don't delete or archive — VT expires and message reappears automatically


async def _poll_loop() -> None:
    """Main worker loop — polls both queues in round-robin."""
    logger.info("Worker started — polling ingestion_jobs + reindex_jobs")
    while not _shutdown:
        # Poll ingestion queue (higher priority, VT=600s)
        msgs = await read_jobs("ingestion_jobs", vt=600, qty=1, max_poll_seconds=2)
        for msg in msgs:
            await _handle_ingestion(msg)
            if _shutdown:
                return

        # Poll reindex queue (lower frequency, VT=7200s for long reindex runs)
        msgs = await read_jobs("reindex_jobs", vt=7200, qty=1, max_poll_seconds=2)
        for msg in msgs:
            await _handle_reindex(msg)
            if _shutdown:
                return


async def main() -> None:
    signal.signal(signal.SIGINT, _request_shutdown)
    signal.signal(signal.SIGTERM, _request_shutdown)

    await init_queue_pool()
    try:
        await _poll_loop()
    finally:
        await close_queue_pool()
        logger.info("Worker stopped")


if __name__ == "__main__":
    asyncio.run(main())
