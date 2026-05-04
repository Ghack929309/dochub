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
        _clean_db_url(settings.database_url), autocommit=True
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

        for idx, doc in enumerate(all_docs, 1):
            doc_id = doc["id"]
            doc_filename = doc.get("filename", "?")
            doc_key = doc.get("object_key", "?")

            # Check control signal every document
            signal = _check_control_signal()
            if signal == "cancel":
                logger.info("🔄 [reindex] CANCELLED by control signal at doc %d/%d", idx, total_docs)
                _update_job(status="CANCELLED", control_signal=None, completed_at=datetime.utcnow().isoformat(),
                            processed_docs=processed, skipped_docs=skipped, failed_docs=failed, total_tokens=total_tokens)
                cancelled = True
                break
            elif signal == "pause":
                logger.info("🔄 [reindex] PAUSED by control signal at doc %d/%d", idx, total_docs)
                _update_job(status="PAUSED", control_signal=None,
                            processed_docs=processed, skipped_docs=skipped, failed_docs=failed, total_tokens=total_tokens)
                # Wait until resumed or cancelled (poll every 5s)
                while True:
                    await asyncio.sleep(5)
                    signal = _check_control_signal()
                    if signal == "cancel":
                        logger.info("🔄 [reindex] CANCELLED while paused")
                        _update_job(status="CANCELLED", control_signal=None, completed_at=datetime.utcnow().isoformat())
                        cancelled = True
                        break
                    elif signal == "resume":
                        logger.info("🔄 [reindex] RESUMED")
                        _update_job(status="RUNNING", control_signal=None)
                        break
                if cancelled:
                    break

            # Skip documents completed in a previous attempt
            if doc_id in already_done:
                skipped += 1
                logger.info(
                    "🔄 [reindex] [%d/%d] ⏭️  SKIP doc=%s file=%s (already done)",
                    idx, total_docs, doc_id, doc_filename,
                )
                continue

            try:
                t_doc = time.perf_counter()
                logger.info(
                    "🔄 [reindex] [%d/%d] START doc=%s file=%s key=%s",
                    idx, total_docs, doc_id, doc_filename, doc_key,
                )

                # 1. Re-extract with new chunk size (512 tokens)
                object_key = doc["object_key"]
                ext_result = await asyncio.to_thread(
                    extraction.extract, object_key
                )

                # 2. Re-embed chunks
                chunk_texts = [c["text"] for c in ext_result.chunks]
                all_vectors = []
                for i in range(0, len(chunk_texts), 100):
                    batch = chunk_texts[i:i + 100]
                    embed_result = await asyncio.to_thread(
                        embedding.embed_texts, batch
                    )
                    all_vectors.extend(embed_result.vectors)
                    total_tokens += embed_result.total_tokens

                # 3. Delete old chunks (idempotent)
                await asyncio.to_thread(
                    lambda did=doc_id: supabase.table("document_chunks")
                    .delete()
                    .eq("document_id", did)
                    .execute()
                )

                # 4. Insert new chunks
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

                for i in range(0, len(chunk_rows), 50):
                    batch = chunk_rows[i:i + 50]
                    await asyncio.to_thread(
                        lambda b=batch: supabase.table("document_chunks")
                        .insert(b).execute()
                    )

                # 5. Update document-level embedding metadata
                from datetime import datetime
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
                processed += 1
                logger.info(
                    "🔄 [reindex] [%d/%d] ✅ doc=%s file=%s chunks=%d tokens=%d %.1fs",
                    idx, total_docs, doc_id, doc_filename,
                    len(chunk_rows), total_tokens, doc_s,
                )

                # Mark this document as done so retries skip it
                await pg_conn.execute(
                    "INSERT INTO reindex_progress (reindex_run, document_id)"
                    " VALUES (%s, %s) ON CONFLICT DO NOTHING",
                    [reindex_run, doc_id],
                )

                # Update live counters in tracking row (every doc)
                _update_job(processed_docs=processed, skipped_docs=skipped,
                            failed_docs=failed, total_tokens=total_tokens)

            except Exception as exc:
                doc_s = time.perf_counter() - t_doc
                logger.error(
                    "🔄 [reindex] [%d/%d] ❌ doc=%s file=%s error=%s %.1fs",
                    idx, total_docs, doc_id, doc_filename, str(exc)[:200], doc_s,
                )
                failed += 1
                _update_job(failed_docs=failed)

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

