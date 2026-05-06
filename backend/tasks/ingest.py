"""
Ingestion pipeline task — runs inside the PGMQ worker.

Flow: presign → extract (LiteParse) → classify (GPT-4o) → embed (OpenAI) → persist → reorganize S3
"""

import asyncio
import logging
import time
from functools import lru_cache
from pathlib import PurePosixPath
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from supabase import create_client
from supabase.lib.client_options import SyncClientOptions

from backend.config import get_settings
from backend.services.classification_service import (
    ClassificationResult,
    ClassificationService,
)
from backend.services.document_service import DocumentService
from backend.services.embedding_service import EmbeddingService
from backend.services.extraction_service import ExtractionService
from backend.services.job_service import JobService
from backend.services.storage_service import StorageService

logger = logging.getLogger(__name__)

_UNSUPPORTED_DB_PARAMS = frozenset({"pgbouncer"})


def _clean_db_url(url: str) -> str:
    """Strip Supabase/PgBouncer URI params that psycopg rejects."""
    parsed = urlparse(url)
    qs = {k: v for k, v in parse_qs(parsed.query, keep_blank_values=True).items()
          if k not in _UNSUPPORTED_DB_PARAMS}
    return urlunparse(parsed._replace(query=urlencode(qs, doseq=True)))


# ── Cost rates (USD per token) ────────────────────────────────────────────
# GPT-4o-mini
_CHAT_INPUT_RATE = 0.15 / 1_000_000  # $0.15 per 1M input tokens
_CHAT_OUTPUT_RATE = 0.60 / 1_000_000  # $0.60 per 1M output tokens
# text-embedding-3-large
_EMBED_RATE = 0.13 / 1_000_000  # $0.13 per 1M tokens


# ── Cached singleton services (reused across jobs) ───────────────────────
@lru_cache
def _storage() -> StorageService:
    return StorageService()


@lru_cache
def _extraction() -> ExtractionService:
    return ExtractionService(_storage())


@lru_cache
def _classification() -> ClassificationService:
    return ClassificationService()


@lru_cache
def _embedding() -> EmbeddingService:
    return EmbeddingService()


class IngestionCancelled(Exception):
    """Raised when an ingestion job receives a cancel signal mid-pipeline."""


class DocumentNotFound(Exception):
    """Raised when the document row no longer exists (deleted by user).
    Terminal — do not retry."""


async def _check_ingest_control(supabase, job_id: str, job_svc: JobService) -> None:
    """Honour cancel/pause control signals on the ingestion_jobs row.

    Called at stage boundaries. Raises IngestionCancelled if the job was
    cancelled. Blocks (sleeping) while paused, until resumed or cancelled.
    """
    while True:
        row = await asyncio.to_thread(
            lambda: supabase.table("ingestion_jobs")
            .select("control_signal")
            .eq("id", job_id)
            .limit(1)
            .execute()
        )
        sig = (row.data[0].get("control_signal") if row.data else None) or None
        if sig == "cancel":
            logger.info("📄 [ingest] CANCEL signal received for job=%s", job_id)
            raise IngestionCancelled(job_id)
        if sig == "pause":
            logger.info("📄 [ingest] PAUSE signal received for job=%s", job_id)
            # Reflect paused state in the row (clear signal so resume/cancel re-arms)
            await asyncio.to_thread(
                lambda: supabase.table("ingestion_jobs")
                .update({"status": "PAUSED", "control_signal": None})
                .eq("id", job_id)
                .execute()
            )
            # Wait for resume or cancel
            while True:
                await asyncio.sleep(3)
                row2 = await asyncio.to_thread(
                    lambda: supabase.table("ingestion_jobs")
                    .select("control_signal")
                    .eq("id", job_id)
                    .limit(1)
                    .execute()
                )
                sig2 = (row2.data[0].get("control_signal") if row2.data else None) or None
                if sig2 == "cancel":
                    logger.info("📄 [ingest] CANCEL while paused job=%s", job_id)
                    raise IngestionCancelled(job_id)
                if sig2 == "resume":
                    logger.info("📄 [ingest] RESUME job=%s", job_id)
                    await asyncio.to_thread(
                        lambda: supabase.table("ingestion_jobs")
                        .update({"status": "PROCESSING", "control_signal": None})
                        .eq("id", job_id)
                        .execute()
                    )
                    return
        return


async def process_document(ctx: dict, document_id: str, job_id: str) -> dict:
    """
    Full ingestion pipeline for a single document.

    1. Extract text + chunks via LiteParse (streamed from presigned URL)
    2. Classify via GPT-4o-mini
    3. Embed each chunk via OpenAI
    4. Persist chunks + embeddings to document_chunks
    5. Update document status to READY
    6. Track token usage, cost, and user storage
    """
    settings = get_settings()
    supabase = create_client(
        settings.supabase_url,
        settings.supabase_key,
        options=SyncClientOptions(
            postgrest_client_timeout=30,
            storage_client_timeout=30,
        ),
    )

    doc_svc = DocumentService(supabase)
    job_svc = JobService(supabase)
    storage = _storage()
    extraction = _extraction()
    classification = _classification()
    embedding = _embedding()

    # Token / cost accumulators for this job attempt
    total_tokens = 0
    estimated_cost = 0.0

    try:
        pipeline_start = time.perf_counter()

        # Increment attempt counter
        job_svc.increment_attempt(job_id)

        await _check_ingest_control(supabase, job_id, job_svc)
        job_svc.update_job(job_id, "PROCESSING", stage="FETCH")
        doc_svc.set_status(document_id, "PROCESSING")

        # 1. Fetch document metadata
        doc = await asyncio.to_thread(
            lambda: supabase.table("documents")
            .select("*")
            .eq("id", document_id)
            .execute()
        )
        if not doc.data:
            raise DocumentNotFound(f"Document {document_id} not found")
        doc_row = doc.data[0]
        object_key = doc_row["object_key"]
        filename = doc_row.get("filename", "")
        user_id = doc_row["user_id"]
        file_size = int(doc_row.get("file_size", 0))

        logger.info(
            "📄 [ingest] START doc=%s file=%s size=%d key=%s",
            document_id,
            filename,
            file_size,
            object_key,
        )

        # 2. Extract text + chunks (CPU + I/O heavy — run in thread).
        # We generate a short-lived presigned GET URL and stream bytes
        # straight into the lit subprocess; nothing is downloaded to
        # disk or held in a full in-memory buffer.
        await _check_ingest_control(supabase, job_id, job_svc)
        logger.info("📄 [ingest] EXTRACT doc=%s", document_id)
        job_svc.update_job(job_id, "PROCESSING", stage="EXTRACT")
        t_extract = time.perf_counter()
        presigned_url = storage.presign_get(object_key, expires=600)
        result = await asyncio.to_thread(extraction.extract, object_key, presigned_url)
        extract_ms = (time.perf_counter() - t_extract) * 1000
        logger.info(
            "📄 [ingest] EXTRACT done doc=%s chunks=%d pages=%d %.1fs",
            document_id,
            len(result.chunks),
            result.page_count,
            extract_ms / 1000,
        )

        # 3. Classify — skip if GPT Vision already classified during extraction
        if result.vision_classification:
            logger.info(
                "📄 [ingest] CLASSIFY skipped (vision already classified) doc=%s cat=%s",
                document_id,
                result.vision_classification.get("category"),
            )
            vc = result.vision_classification
            classification_result = ClassificationResult(
                category=vc.get("category", "Other"),
                subcategory=vc.get("subcategory"),
                document_title=vc.get("document_title"),
                document_date=vc.get("document_date"),
                summary=vc.get("summary", ""),
                tags=vc.get("tags", []),
                language=vc.get("language", "en"),
                prompt_tokens=vc.get("prompt_tokens", 0),
                completion_tokens=vc.get("completion_tokens", 0),
                total_tokens=vc.get("total_tokens", 0),
            )
        else:
            await _check_ingest_control(supabase, job_id, job_svc)
            logger.info("📄 [ingest] CLASSIFY doc=%s", document_id)
            job_svc.update_job(job_id, "PROCESSING", stage="CLASSIFY")
            t_classify = time.perf_counter()
            classification_result = await asyncio.to_thread(
                classification.classify, result.markdown, filename
            )
            classify_ms = (time.perf_counter() - t_classify) * 1000
            logger.info(
                "📄 [ingest] CLASSIFY done doc=%s category=%s title=%s %.1fs",
                document_id,
                classification_result.category,
                classification_result.document_title,
                classify_ms / 1000,
            )

        # Track classification tokens
        total_tokens += classification_result.total_tokens
        estimated_cost += (
            classification_result.prompt_tokens * _CHAT_INPUT_RATE
            + classification_result.completion_tokens * _CHAT_OUTPUT_RATE
        )

        # 4. Embed chunks (OpenAI API call — run in thread)
        await _check_ingest_control(supabase, job_id, job_svc)
        logger.info(
            "📄 [ingest] EMBED doc=%s chunks=%d", document_id, len(result.chunks)
        )
        job_svc.update_job(job_id, "PROCESSING", stage="EMBED")
        t_embed = time.perf_counter()
        chunk_texts = [c["text"] for c in result.chunks]

        all_vectors: list[list[float]] = []
        for i in range(0, len(chunk_texts), 256):
            batch = chunk_texts[i : i + 256]
            embed_result = await asyncio.to_thread(embedding.embed_texts, batch)
            all_vectors.extend(embed_result.vectors)
            total_tokens += embed_result.total_tokens
            estimated_cost += embed_result.total_tokens * _EMBED_RATE
        embed_ms = (time.perf_counter() - t_embed) * 1000
        logger.info(
            "📄 [ingest] EMBED done doc=%s vectors=%d tokens=%d %.1fs",
            document_id,
            len(all_vectors),
            total_tokens,
            embed_ms / 1000,
        )

        # 4b. Embed the classification summary as an additional searchable chunk
        summary_text = f"[Document Summary] {classification_result.summary}"
        summary_embed_result = await asyncio.to_thread(
            embedding.embed_texts, [summary_text]
        )
        total_tokens += summary_embed_result.total_tokens
        estimated_cost += summary_embed_result.total_tokens * _EMBED_RATE

        # 5. Delete existing chunks (safe for retries)
        await asyncio.to_thread(
            lambda: supabase.table("document_chunks")
            .delete()
            .eq("document_id", document_id)
            .execute()
        )

        # 6. Persist chunks to document_chunks table
        chunk_rows = []
        for i, chunk in enumerate(result.chunks):
            vector = all_vectors[i] if i < len(all_vectors) else None
            chunk_rows.append(
                {
                    "document_id": document_id,
                    "chunk_index": i,
                    "content": chunk["text"],
                    "token_count": chunk.get("token_count", len(chunk["text"].split())),
                    "embedding": str(vector) if vector else None,
                    "embedding_model": embedding.model_name,
                    "meta": chunk.get("meta") or {},
                }
            )

        # Append the summary as one more chunk
        summary_vector = (
            summary_embed_result.vectors[0] if summary_embed_result.vectors else None
        )
        chunk_rows.append(
            {
                "document_id": document_id,
                "chunk_index": len(result.chunks),
                "content": summary_text,
                "token_count": len(summary_text.split()),
                "embedding": str(summary_vector) if summary_vector else None,
                "embedding_model": embedding.model_name,
                "meta": {"bbox_source": "summary"},
            }
        )

        # Bulk-insert chunks via direct psycopg3 connection to bypass
        # PostgREST. PostgREST translates each batch into a single SQL
        # VALUES(...) statement; for large PDFs (hundreds of chunks × 1536
        # embedding floats each) this single statement exceeds Supabase's
        # statement_timeout. psycopg3 executemany sends one parameterized
        # statement per row — fast, no timeout risk, no HTTP overhead.
        import psycopg
        from psycopg.types.json import Jsonb

        _INSERT_SQL = """
            INSERT INTO document_chunks
                (document_id, chunk_index, content, token_count,
                 embedding, embedding_model, meta)
            VALUES (%s, %s, %s, %s, %s::vector, %s, %s)
        """

        def _rows_iter():
            for row in chunk_rows:
                yield (
                    row["document_id"],
                    row["chunk_index"],
                    row["content"],
                    row["token_count"],
                    row["embedding"],        # already a '[x, y, ...]' string
                    row["embedding_model"],
                    Jsonb(row["meta"] or {}),
                )

        async def _bulk_insert():
            db_url = _clean_db_url(get_settings().database_url)
            # prepare_threshold=None disables prepared statements — required
            # for PgBouncer transaction pooling (Supabase pooler).
            async with await psycopg.AsyncConnection.connect(
                db_url, autocommit=True, prepare_threshold=None
            ) as conn:
                async with conn.cursor() as cur:
                    await cur.executemany(_INSERT_SQL, list(_rows_iter()))

        if chunk_rows:
            await _bulk_insert()

        inserted_count = len(chunk_rows)
        logger.info(
            "📄 [ingest] ✅ CHUNKS INSERTED doc=%s count=%d",
            document_id, inserted_count,
        )

        # 7. Update document with classification + extracted data + AI title + usage
        extra = {
            "category": classification_result.category,
            "summary": classification_result.summary,
            "tags": classification_result.tags,
            "embedding_model": embedding.model_name,
            "indexed_at": __import__("datetime").datetime.utcnow().isoformat(),
            "tokens_used": total_tokens,
            "estimated_cost": round(estimated_cost, 6),
        }

        # Rename document based on AI-generated title
        if classification_result.document_title:
            extra["title"] = classification_result.document_title

        # Save document date if the AI extracted one
        if classification_result.document_date:
            extra["document_date"] = classification_result.document_date

        # 8. Reorganize S3: move to userId/category/filename
        category = classification_result.category
        file_ext = PurePosixPath(filename).suffix if filename else ""
        safe_name = PurePosixPath(filename).stem if filename else document_id
        short_id = document_id[:8]  # collision guard
        new_object_key = f"{user_id}/{category}/{safe_name}_{short_id}{file_ext}"

        if object_key != new_object_key:
            logger.info("Moving S3 object %s → %s", object_key, new_object_key)
            await asyncio.to_thread(storage.move_object, object_key, new_object_key)
            extra["object_key"] = new_object_key

        doc_svc.set_status(document_id, "READY", extra=extra)

        # 9. Mark job complete with usage stats
        job_svc.update_job(
            job_id,
            "COMPLETED",
            tokens_used=total_tokens,
            estimated_cost=round(estimated_cost, 6),
        )

        # 10. Update user usage stats
        await asyncio.to_thread(
            _upsert_user_usage,
            supabase,
            user_id,
            file_size,
            total_tokens,
            estimated_cost,
        )

        pipeline_s = time.perf_counter() - pipeline_start
        logger.info(
            "📄 [ingest] ✅ DONE doc=%s file=%s category=%s chunks=%d tokens=%d cost=$%.6f time=%.1fs",
            document_id,
            filename,
            classification_result.category,
            len(result.chunks),
            total_tokens,
            estimated_cost,
            pipeline_s,
        )

        return {
            "status": "ok",
            "chunks": len(result.chunks),
            "tokens": total_tokens,
            "cost": estimated_cost,
        }

    except IngestionCancelled:
        # Graceful cancel — mark CANCELLED, don't re-raise (so worker delete the msg)
        try:
            job_svc.update_job(
                job_id,
                "CANCELLED",
                error_message="Cancelled by user",
                tokens_used=total_tokens if total_tokens else None,
                estimated_cost=round(estimated_cost, 6) if estimated_cost else None,
            )
            doc_svc.set_status(document_id, "FAILED")
        except Exception:
            logger.exception("Failed to mark CANCELLED for %s", document_id)
        return {"status": "cancelled"}

    except Exception as e:
        pipeline_s = time.perf_counter() - pipeline_start
        _fname = filename if "filename" in locals() else "?"
        logger.exception(
            "📄 [ingest] ❌ FAILED doc=%s file=%s error=%s time=%.1fs",
            document_id,
            _fname,
            str(e)[:200],
            pipeline_s,
        )
        try:
            job_svc.update_job(
                job_id,
                "FAILED",
                error_message=str(e),
                tokens_used=total_tokens if total_tokens else None,
                estimated_cost=round(estimated_cost, 6) if estimated_cost else None,
            )
            doc_svc.set_status(document_id, "FAILED")
        except Exception:
            logger.exception("Failed to update error status for %s", document_id)
        raise


def _upsert_user_usage(
    supabase, user_id: str, file_size: int, tokens: int, cost: float
) -> None:
    """Insert or update the user_usage row with cumulative stats."""
    from datetime import datetime

    now = datetime.utcnow().isoformat()

    existing = supabase.table("user_usage").select("*").eq("user_id", user_id).execute()
    if existing.data:
        row = existing.data[0]
        supabase.table("user_usage").update(
            {
                "storage_used": int(row["storage_used"]) + file_size,
                "document_count": row["document_count"] + 1,
                "total_tokens_used": row["total_tokens_used"] + tokens,
                "total_cost": round(row["total_cost"] + cost, 6),
                "updated_at": now,
            }
        ).eq("user_id", user_id).execute()
    else:
        supabase.table("user_usage").insert(
            {
                "user_id": user_id,
                "storage_used": file_size,
                "document_count": 1,
                "total_tokens_used": tokens,
                "total_cost": round(cost, 6),
                "updated_at": now,
            }
        ).execute()
