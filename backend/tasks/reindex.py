"""
Re-ingestion task — re-chunks and re-embeds all documents with the current
embedding model and chunk size. Idempotent and resumable.

Triggered after embedding model upgrade or chunk size change.
"""
import asyncio
import logging
import time
from functools import lru_cache
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from supabase import create_client
from supabase.lib.client_options import SyncClientOptions

from backend.config import get_settings
from backend.services.embedding_service import EmbeddingService
from backend.services.extraction_service import ExtractionService
from backend.services.storage_service import StorageService

logger = logging.getLogger(__name__)

# text-embedding-3-large rate
_EMBED_RATE = 0.13 / 1_000_000

# Query parameters that are Supabase/PgBouncer-specific and not understood
# by psycopg's connection URI parser.
_UNSUPPORTED_PARAMS = frozenset({"pgbouncer"})


def _clean_db_url(url: str) -> str:
    """Strip Supabase-specific URI query parameters that psycopg rejects."""
    parsed = urlparse(url)
    qs = {k: v for k, v in parse_qs(parsed.query, keep_blank_values=True).items()
          if k not in _UNSUPPORTED_PARAMS}
    cleaned = parsed._replace(query=urlencode(qs, doseq=True))
    return urlunparse(cleaned)


@lru_cache
def _storage() -> StorageService:
    return StorageService()


@lru_cache
def _extraction() -> ExtractionService:
    return ExtractionService(_storage())


@lru_cache
def _embedding() -> EmbeddingService:
    return EmbeddingService()


async def reindex_all_documents(ctx: dict) -> dict:
    """
    Re-chunk and re-embed every READY document using the current
    embedding model and chunking settings.

    Resumable: tracks processed doc IDs in the reindex_progress Postgres
    table so retries skip documents that were already successfully re-indexed.

    Supports pause/cancel signals written to reindex_job_runs.control_signal.
    """
    import psycopg

    settings = get_settings()
    supabase = create_client(
        settings.supabase_url,
        settings.supabase_key,
        options=SyncClientOptions(
            postgrest_client_timeout=30,
            storage_client_timeout=30,
        ),
    )
    embedding = _embedding()
    extraction = _extraction()
    storage = _storage()
    current_model = embedding.model_name

    # ── Resume support via reindex_progress table ───────────────────────────────────────
    reindex_run = ctx.get("run", "default")
    # Tracking row ID passed by the API when creating the job
    job_run_id: str | None = ctx.get("job_run_id")

    def _update_job(**fields):
        """Write progress/status fields to reindex_job_runs (best-effort)."""
        if not job_run_id:
            return
        try:
            supabase.table("reindex_job_runs").update(fields).eq("id", job_run_id).execute()
        except Exception as e:
            logger.warning("Could not update reindex_job_runs row: %s", e)

    def _check_control_signal() -> str | None:
        """Poll the DB for a control signal. Returns 'pause', 'cancel', or None."""
        if not job_run_id:
            return None
        try:
            row = supabase.table("reindex_job_runs").select("control_signal").eq("id", job_run_id).single().execute()
            return (row.data or {}).get("control_signal")
        except Exception:
            return None

    processed = 0
    skipped = 0
    failed = 0
    total_tokens = 0

    from datetime import datetime

    # Check for a cancel signal that was set while the job was still PENDING
    # (before the worker dequeued it). If found, honour it immediately instead
    # of clearing it unconditionally when we transition to RUNNING.
    early_signal = _check_control_signal()
    if early_signal == "cancel":
        logger.info("🔄 [reindex] CANCELLED before starting (signal set while PENDING)")
        _update_job(
            status="CANCELLED",
            control_signal=None,
            completed_at=datetime.utcnow().isoformat(),
        )
        return {"processed": 0, "skipped": 0, "failed": 0, "total_tokens": 0, "estimated_cost": 0.0}

    # Mark as running — do NOT include control_signal=None here so we don't
    # race with a cancel signal arriving between the check above and this write.
    _update_job(status="RUNNING", started_at=datetime.utcnow().isoformat())

    # Single async connection reused for all progress-tracking operations
    # (read already-done, per-doc insert, final cleanup) to avoid repeated
    # connection overhead and blocking the event loop.
    async with await psycopg.AsyncConnection.connect(
        _clean_db_url(settings.database_url), autocommit=True, prepare_threshold=None
    ) as pg_conn:
        # Read already-completed documents from a previous attempt
        cur = await pg_conn.execute(
            "SELECT document_id FROM reindex_progress WHERE reindex_run = %s",
            [reindex_run],
        )
        rows = await cur.fetchall()
        already_done: set[str] = {r[0] for r in rows}
        if already_done:
            logger.info(
                "🔄 [reindex] Resuming — %d documents already completed in previous attempt",
                len(already_done),
            )

        # Find all READY documents for full corpus re-indexing
        result = await asyncio.to_thread(
            lambda: supabase.table("documents")
            .select("id, object_key, filename")
            .eq("status", "READY")
            .execute()
        )
        all_docs = result.data or []
        total_docs = len(all_docs)
        logger.info("🔄 [reindex] Starting — %d documents total, %d remaining", total_docs, total_docs - len(already_done))
        reindex_start = time.perf_counter()

        # Seed total count in tracking row
        _update_job(total_docs=total_docs, skipped_docs=len(already_done))

        cancelled = False

        # ── Concurrent processing setup ────────────────────────────────
        # Run up to N documents in parallel inside this single worker
        # process. Each task is mostly I/O (S3 download, OpenAI embed,
        # Supabase REST writes) with one CPU-bound segment (LiteParse
        # extract) which already runs in to_thread → unblocks the loop.
        concurrency = max(1, get_settings().reindex_concurrency)
        sem = asyncio.Semaphore(concurrency)

        # Shared mutable counters (asyncio is single-threaded; updates
        # between awaits are safe, but we hold a lock around the
        # combined read-modify-write of `_update_job` to avoid stale
        # counter snapshots reaching the DB).
        counters_lock = asyncio.Lock()
        # Serialise writes to the single async pg connection (psycopg
        # AsyncConnection forbids concurrent operations on one conn).
        pg_lock = asyncio.Lock()

        cancel_event = asyncio.Event()
        pause_event = asyncio.Event()

        async def _signal_watcher():
            """Background task: poll DB for control_signal every 3s."""
            while not cancel_event.is_set():
                await asyncio.sleep(3)
                sig = await asyncio.to_thread(_check_control_signal)
                if sig == "cancel":
                    logger.info("🔄 [reindex] CANCEL signal received — draining in-flight tasks")
                    cancel_event.set()
                    return
                elif sig == "pause" and not pause_event.is_set():
                    logger.info("🔄 [reindex] PAUSE signal received")
                    pause_event.set()
                    _update_job(status="PAUSED", control_signal=None)
                elif sig == "resume" and pause_event.is_set():
                    logger.info("🔄 [reindex] RESUME signal received")
                    _update_job(status="RUNNING", control_signal=None)
                    pause_event.clear()

        watcher = asyncio.create_task(_signal_watcher())

        async def _process_one(idx: int, doc: dict) -> None:
            nonlocal processed, skipped, failed, total_tokens
            doc_id = doc["id"]
            doc_filename = doc.get("filename", "?")
            doc_key = doc.get("object_key", "?")

            # Skip documents completed in a previous attempt
            if doc_id in already_done:
                async with counters_lock:
                    skipped += 1
                logger.info(
                    "🔄 [reindex] [%d/%d] ⏭️  SKIP doc=%s file=%s (already done)",
                    idx, total_docs, doc_id, doc_filename,
                )
                return

            async with sem:
                # Honour cancel/pause before starting CPU-heavy work
                if cancel_event.is_set():
                    return
                while pause_event.is_set() and not cancel_event.is_set():
                    await asyncio.sleep(2)
                if cancel_event.is_set():
                    return

                t_doc = time.perf_counter()
                try:
                    logger.info(
                        "🔄 [reindex] [%d/%d] START doc=%s file=%s key=%s",
                        idx, total_docs, doc_id, doc_filename, doc_key,
                    )

                    # 1. Re-extract via LiteParse (presigned-URL streaming)
                    object_key = doc["object_key"]
                    presigned_url = storage.presign_get(object_key, expires=600)
                    ext_result = await asyncio.to_thread(
                        extraction.extract, object_key, presigned_url,
                    )

                    # 2. Re-embed chunks (batches of 256 → fewer API round trips)
                    chunk_texts = [c["text"] for c in ext_result.chunks]
                    all_vectors = []
                    doc_tokens = 0
                    for i in range(0, len(chunk_texts), 256):
                        batch = chunk_texts[i:i + 256]
                        embed_result = await asyncio.to_thread(embedding.embed_texts, batch)
                        all_vectors.extend(embed_result.vectors)
                        doc_tokens += embed_result.total_tokens

                    # 3. Delete old chunks (idempotent)
                    await asyncio.to_thread(
                        lambda did=doc_id: supabase.table("document_chunks")
                        .delete()
                        .eq("document_id", did)
                        .execute()
                    )

                    # 4. Insert new chunks via direct psycopg3 (bypasses PostgREST
                    #    statement_timeout; one parameterized stmt per row).
                    chunk_rows = []
                    for i, chunk in enumerate(ext_result.chunks):
                        vector = all_vectors[i] if i < len(all_vectors) else None
                        chunk_rows.append({
                            "document_id": doc_id,
                            "chunk_index": i,
                            "content": chunk["text"],
                            "token_count": chunk.get("token_count", len(chunk["text"].split())),
                            "embedding": str(vector) if vector else None,
                            "embedding_model": current_model,
                            "meta": chunk.get("meta") or {},
                        })

                    _INSERT_SQL = """
                        INSERT INTO document_chunks
                            (document_id, chunk_index, content, token_count,
                             embedding, embedding_model, meta)
                        VALUES (%s, %s, %s, %s, %s::vector, %s, %s)
                    """
                    from psycopg.types.json import Jsonb
                    chunk_params = [
                        (
                            r["document_id"], r["chunk_index"], r["content"],
                            r["token_count"], r["embedding"],
                            r["embedding_model"], Jsonb(r["meta"] or {}),
                        )
                        for r in chunk_rows
                    ]
                    async with pg_lock:
                        async with pg_conn.cursor() as cur:
                            await cur.executemany(_INSERT_SQL, chunk_params)

                    # 5. Update document-level embedding metadata
                    await asyncio.to_thread(
                        lambda did=doc_id: supabase.table("documents")
                        .update({
                            "embedding_model": current_model,
                            "indexed_at": datetime.utcnow().isoformat(),
                        })
                        .eq("id", did)
                        .execute()
                    )

                    doc_s = time.perf_counter() - t_doc
                    async with counters_lock:
                        processed += 1
                        total_tokens += doc_tokens
                        snap = (processed, skipped, failed, total_tokens)
                    logger.info(
                        "🔄 [reindex] [%d/%d] ✅ doc=%s file=%s chunks=%d tokens=%d %.1fs",
                        idx, total_docs, doc_id, doc_filename,
                        len(chunk_rows), snap[3], doc_s,
                    )

                    # Mark this document as done so retries skip it
                    async with pg_lock:
                        await pg_conn.execute(
                            "INSERT INTO reindex_progress (reindex_run, document_id)"
                            " VALUES (%s, %s) ON CONFLICT DO NOTHING",
                            [reindex_run, doc_id],
                        )

                    _update_job(processed_docs=snap[0], skipped_docs=snap[1],
                                failed_docs=snap[2], total_tokens=snap[3])

                except Exception as exc:  # noqa: BLE001
                    doc_s = time.perf_counter() - t_doc
                    logger.error(
                        "🔄 [reindex] [%d/%d] ❌ doc=%s file=%s error=%s %.1fs",
                        idx, total_docs, doc_id, doc_filename, str(exc)[:200], doc_s,
                    )
                    async with counters_lock:
                        failed += 1
                        snap_failed = failed
                    _update_job(failed_docs=snap_failed)

        # Launch all per-doc tasks; the Semaphore caps in-flight concurrency.
        tasks = [
            asyncio.create_task(_process_one(idx, doc))
            for idx, doc in enumerate(all_docs, 1)
        ]
        await asyncio.gather(*tasks, return_exceptions=False)
        cancelled = cancel_event.is_set()

        # Stop the watcher
        cancel_event.set()
        try:
            await asyncio.wait_for(watcher, timeout=5)
        except asyncio.TimeoutError:
            watcher.cancel()

        if cancelled:
            _update_job(
                status="CANCELLED",
                control_signal=None,
                completed_at=datetime.utcnow().isoformat(),
                processed_docs=processed,
                skipped_docs=skipped,
                failed_docs=failed,
                total_tokens=total_tokens,
            )

        total_s = time.perf_counter() - reindex_start
        estimated_cost = total_tokens * _EMBED_RATE
        logger.info(
            "🔄 [reindex] COMPLETE — %d/%d ok, %d failed, %d skipped, %d tokens, $%.4f, %.1fs total",
            processed, total_docs, failed, skipped, total_tokens, estimated_cost, total_s,
        )

        if not cancelled:
            final_status = "FAILED" if failed else "COMPLETED"
            _update_job(
                status=final_status,
                completed_at=datetime.utcnow().isoformat(),
                processed_docs=processed,
                skipped_docs=skipped,
                failed_docs=failed,
                total_tokens=total_tokens,
                error_message=f"{failed} document(s) failed" if failed else None,
            )

        # Clean up progress tracking now that the full batch is done
        if not failed and not cancelled:
            await pg_conn.execute(
                "DELETE FROM reindex_progress WHERE reindex_run = %s",
                [reindex_run],
            )
            logger.info("🔄 [reindex] Cleared resume state (all docs succeeded)")
        else:
            logger.info(
                "🔄 [reindex] Kept resume state (%d failed docs will retry next run)",
                failed,
            )

    return {
        "processed": processed,
        "skipped": skipped,
        "failed": failed,
        "total_tokens": total_tokens,
        "estimated_cost": round(estimated_cost, 6),
    }

