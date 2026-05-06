"""
PGMQ worker — run with: python -m backend.worker

Multi-process design: the entrypoint forks N child processes (configurable
via WORKER_PROCESSES / settings.worker_processes). Each child runs its own
asyncio event loop and PGMQ pool, polling the same queues. PGMQ's
read_with_poll() uses FOR UPDATE SKIP LOCKED so all children safely consume
from a shared queue without double-processing.

Why processes (not threads): LiteParse extraction is dominated by the `lit`
Node subprocess; using OS processes for the workers keeps CPython's GIL
out of the way for the surrounding Python orchestration.
"""

import asyncio
import gc
import logging
import multiprocessing
import os
import signal
import subprocess
import sys
import time

from backend.config import get_settings
from backend.pgmq import (
    QueueMessage,
    archive_job,
    close_queue_pool,
    delete_job,
    init_queue_pool,
    read_jobs,
)
from backend.tasks.ingest import DocumentNotFound, process_document
from backend.tasks.reindex import reindex_all_documents

# ── Configure root logger so all backend.* loggers emit to console ────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] [pid=%(process)d] %(message)s",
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
        # Release LiteParse output buffers and embedding tensors promptly
        await asyncio.to_thread(gc.collect)
    except DocumentNotFound:
        logger.warning(
            "Ingestion skipped — document was deleted: doc=%s job=%s",
            document_id, job_id,
        )
        await archive_job("ingestion_jobs", msg.msg_id)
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


async def _poll_loop(role: str = "both") -> None:
    """Main worker loop — polls queues based on role.

    role="ingest_only": only polls ingestion_jobs (never touches reindex).
    role="both":        polls ingestion first; only touches reindex when
                        ingestion is fully drained. This guarantees that
                        a fresh ingestion job is picked up by some worker
                        as soon as one is free, even if a long-running
                        reindex is in progress on another worker.

    qty=2 lets a worker buffer a second message while the first is in-flight
    (still processed sequentially within the worker, but cuts polling latency
    on a busy queue).
    """
    logger.info("Worker started — role=%s", role)
    while not _shutdown:
        # Always poll ingestion queue first (highest priority, VT=600s).
        # Drain it fully before considering reindex.
        ingest_msgs = await read_jobs("ingestion_jobs", vt=600, qty=2, max_poll_seconds=2)
        if ingest_msgs:
            for msg in ingest_msgs:
                await _handle_ingestion(msg)
                if _shutdown:
                    return
            # Loop back to top to check for more ingestion before reindex
            continue

        if role == "ingest_only":
            # No ingestion message: short sleep then retry. We never block
            # on reindex_jobs polling because that would keep this worker
            # idle for max_poll_seconds even when the reindex job already
            # belongs to another worker.
            await asyncio.sleep(0.5)
            continue

        # role == "both" and ingestion is empty → try reindex (lower priority)
        msgs = await read_jobs("reindex_jobs", vt=7200, qty=1, max_poll_seconds=2)
        for msg in msgs:
            await _handle_reindex(msg)
            if _shutdown:
                return


async def _worker_main(role: str = "both") -> None:
    """Entry point for a single worker process."""
    signal.signal(signal.SIGINT, _request_shutdown)
    signal.signal(signal.SIGTERM, _request_shutdown)

    # Warm up the LiteParse CLI once per child so the first ingestion job
    # doesn't pay the Node startup cost on the critical path.
    try:
        cli = get_settings().liteparse_cli_path
        out = subprocess.run(
            [cli, "--version"], check=False, capture_output=True, timeout=10,
        )
        if out.returncode == 0:
            logger.info("LiteParse CLI ready: %s", out.stdout.decode("utf-8", "replace").strip())
        else:
            logger.warning("LiteParse CLI warmup non-zero exit: %s", out.stderr.decode("utf-8", "replace").strip())
    except Exception as exc:  # noqa: BLE001
        logger.warning("LiteParse CLI warmup failed: %s", exc)

    await init_queue_pool()
    try:
        await _poll_loop(role=role)
    finally:
        await close_queue_pool()
        logger.info("Worker stopped")


def _child_entrypoint(role: str = "both") -> None:
    """multiprocessing target — runs the asyncio worker loop in a forked child."""
    asyncio.run(_worker_main(role=role))


def _supervise(num_workers: int) -> None:
    """Parent process: fork N children, forward signals, restart on crash."""
    children: list[multiprocessing.Process] = []
    parent_shutdown = {"flag": False}

    def _spawn(idx: int) -> multiprocessing.Process:
        # Only worker 0 handles reindex. Workers 1..N-1 are ingestion-only
        # so they're always free to pick up new uploads, even if worker 0
        # is mid-reindex on a long batch.
        role = "both" if idx == 0 else "ingest_only"
        proc = multiprocessing.Process(
            target=_child_entrypoint,
            args=(role,),
            name=f"pgmq-worker-{idx}-{role}",
            daemon=False,
        )
        proc.start()
        logger.info("Spawned worker %d role=%s (pid=%s)", idx, role, proc.pid)
        return proc

    for i in range(num_workers):
        children.append(_spawn(i))

    def _propagate(signum, _frame):
        parent_shutdown["flag"] = True
        logger.info("Parent received signal %s — forwarding to %d worker(s)", signum, len(children))
        for proc in children:
            if proc.is_alive():
                try:
                    os.kill(proc.pid, signum)
                except ProcessLookupError:
                    pass

    signal.signal(signal.SIGINT, _propagate)
    signal.signal(signal.SIGTERM, _propagate)

    # Supervise: respawn any child that exits unexpectedly while we're not shutting down.
    try:
        while not parent_shutdown["flag"]:
            for i, proc in enumerate(children):
                if not proc.is_alive():
                    if parent_shutdown["flag"]:
                        break
                    logger.warning(
                        "Worker %d (pid=%s) exited with code %s — respawning",
                        i, proc.pid, proc.exitcode,
                    )
                    children[i] = _spawn(i)
            time.sleep(1.0)
    finally:
        for proc in children:
            proc.join(timeout=30)
            if proc.is_alive():
                logger.warning("Worker pid=%s still alive after 30s — terminating", proc.pid)
                proc.terminate()
                proc.join(timeout=5)
        logger.info("All workers stopped")


def main() -> None:
    settings = get_settings()
    num_workers = max(1, int(os.environ.get("WORKER_PROCESSES", settings.worker_processes)))

    if num_workers == 1:
        # Single-process mode (dev / debugging) — no supervisor overhead.
        # Solo worker handles both queues, ingestion-first.
        logger.info("Starting single-process worker (role=both)")
        asyncio.run(_worker_main(role="both"))
        return

    logger.info("Starting worker supervisor with %d child process(es)", num_workers)
    # 'fork' is fastest on Linux. Falls back to default on macOS dev.
    if sys.platform != "darwin":
        try:
            multiprocessing.set_start_method("fork", force=False)
        except RuntimeError:
            pass
    _supervise(num_workers)


if __name__ == "__main__":
    main()
