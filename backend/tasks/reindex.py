"""
Re-ingestion task — re-chunks and re-embeds all documents with the current
embedding model and chunk size. Idempotent and resumable.

Triggered after embedding model upgrade or chunk size change.
"""
import asyncio
import logging
from functools import lru_cache

from supabase import create_client

from backend.config import get_settings
from backend.services.embedding_service import EmbeddingService
from backend.services.extraction_service import ExtractionService
from backend.services.storage_service import StorageService

logger = logging.getLogger(__name__)

# text-embedding-3-large rate
_EMBED_RATE = 0.13 / 1_000_000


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
    Re-chunk and re-embed every READY document whose chunks use an outdated
    embedding model. Idempotent — skips documents already using the current model.
    """
    settings = get_settings()
    supabase = create_client(settings.supabase_url, settings.supabase_key)
    embedding = _embedding()
    extraction = _extraction()
    current_model = embedding.model_name

    # Find documents that need re-indexing:
    # Any READY document that has chunks NOT using the current model
    result = await asyncio.to_thread(
        lambda: supabase.table("documents")
        .select("id, object_key, filename")
        .eq("status", "READY")
        .execute()
    )
    all_docs = result.data or []

    processed = 0
    skipped = 0
    failed = 0
    total_tokens = 0

    for doc in all_docs:
        doc_id = doc["id"]
        try:
            # Check if this doc already has chunks with current model
            chunks_check = await asyncio.to_thread(
                lambda did=doc_id: supabase.table("document_chunks")
                .select("id", count="exact")
                .eq("document_id", did)
                .eq("embedding_model", current_model)
                .execute()
            )
            if chunks_check.count and chunks_check.count > 0:
                skipped += 1
                continue

            logger.info("Re-indexing document %s", doc_id)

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
                })

            for i in range(0, len(chunk_rows), 50):
                batch = chunk_rows[i:i + 50]
                await asyncio.to_thread(
                    lambda b=batch: supabase.table("document_chunks")
                    .insert(b).execute()
                )

            # 5. Update document chunk_count
            await asyncio.to_thread(
                lambda did=doc_id: supabase.table("documents")
                .update({"chunk_count": len(chunk_rows)})
                .eq("id", did)
                .execute()
            )

            processed += 1
            logger.info("Re-indexed document %s: %d chunks", doc_id, len(chunk_rows))

        except Exception as exc:
            logger.error("Failed to re-index document %s: %s", doc_id, exc)
            failed += 1

    estimated_cost = total_tokens * _EMBED_RATE
    logger.info(
        "Re-indexing complete: %d processed, %d skipped, %d failed, %d tokens ($%.4f)",
        processed, skipped, failed, total_tokens, estimated_cost
    )

    return {
        "processed": processed,
        "skipped": skipped,
        "failed": failed,
        "total_tokens": total_tokens,
        "estimated_cost": round(estimated_cost, 6),
    }
