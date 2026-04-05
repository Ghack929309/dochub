"""
Ingestion pipeline task — runs inside the ARQ worker.

Flow: download → extract (Docling) → classify (GPT-4o) → embed (OpenAI) → persist → reorganize S3
"""

import asyncio
import logging
from pathlib import PurePosixPath

from supabase import create_client

from backend.config import get_settings
from backend.services.classification_service import ClassificationService
from backend.services.document_service import DocumentService
from backend.services.embedding_service import EmbeddingService
from backend.services.extraction_service import ExtractionService
from backend.services.job_service import JobService
from backend.services.storage_service import StorageService

logger = logging.getLogger(__name__)


async def process_document(ctx: dict, document_id: str, job_id: str) -> dict:
    """
    Full ingestion pipeline for a single document.

    1. Extract text + chunks via Docling
    2. Classify via GPT-4o-mini
    3. Embed each chunk via OpenAI
    4. Persist chunks + embeddings to document_chunks
    5. Update document status to READY
    """
    settings = get_settings()
    supabase = create_client(settings.supabase_url, settings.supabase_key)

    doc_svc = DocumentService(supabase)
    job_svc = JobService(supabase)
    storage = StorageService()
    extraction = ExtractionService(storage)
    classification = ClassificationService()
    embedding = EmbeddingService()

    try:
        job_svc.update_job(job_id, "PROCESSING",stage="FETCH")
        doc_svc.set_status(document_id, "PROCESSING")

        # 1. Fetch document metadata
        doc = await asyncio.to_thread(
            lambda: supabase.table("documents").select("*").eq("id", document_id).execute()
        )
        if not doc.data:
            raise ValueError(f"Document {document_id} not found")
        doc_row = doc.data[0]
        object_key = doc_row["object_key"]
        filename = doc_row.get("filename", "")

        # 2. Extract text + chunks (CPU + I/O heavy — run in thread)
        logger.info("Extracting document %s", document_id)
        job_svc.update_job(job_id, "PROCESSING", stage="EXTRACT")
        result = await asyncio.to_thread(extraction.extract, object_key)

        # 3. Classify (OpenAI API call — run in thread)
        logger.info("Classifying document %s", document_id)
        job_svc.update_job(job_id, "PROCESSING", stage="CLASSIFY")
        classification_result = await asyncio.to_thread(
            classification.classify, result.markdown, filename
        )

        # 4. Embed chunks (OpenAI API call — run in thread)
        logger.info("Embedding %d chunks for document %s", len(result.chunks), document_id)
        job_svc.update_job(job_id, "PROCESSING", stage="EMBED")
        chunk_texts = [c["text"] for c in result.chunks]

        all_vectors: list[list[float]] = []
        for i in range(0, len(chunk_texts), 100):
            batch = chunk_texts[i : i + 100]
            vectors = await asyncio.to_thread(embedding.embed_texts, batch)
            all_vectors.extend(vectors)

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
                    "embedding_model": "text-embedding-3-small",
                }
            )

        if chunk_rows:
            for i in range(0, len(chunk_rows), 50):
                batch = chunk_rows[i : i + 50]
                await asyncio.to_thread(
                    lambda b=batch: supabase.table("document_chunks").insert(b).execute()
                )

        # 7. Update document with classification + extracted data + AI title
        extra = {
            "category": classification_result.category,
            "summary": classification_result.summary,
            "tags": classification_result.tags,
        }

        # Rename document based on AI-generated title
        if classification_result.document_title:
            extra["title"] = classification_result.document_title

        # Save document date if the AI extracted one
        if classification_result.document_date:
            extra["document_date"] = classification_result.document_date

        # 8. Reorganize S3: move to userId/category/filename
        user_id = doc_row["user_id"]
        category = classification_result.category
        file_ext = PurePosixPath(filename).suffix if filename else ""
        new_object_key = f"{user_id}/{category}/{document_id}{file_ext}"

        if object_key != new_object_key:
            logger.info(
                "Moving S3 object %s → %s", object_key, new_object_key
            )
            await asyncio.to_thread(
                storage.move_object, object_key, new_object_key
            )
            extra["object_key"] = new_object_key

        doc_svc.set_status(document_id, "READY", extra=extra)

        # 9. Mark job complete
        job_svc.update_job(job_id, "COMPLETED")
        logger.info("Document %s processing complete", document_id)

        return {"status": "ok", "chunks": len(result.chunks)}

    except Exception as e:
        logger.exception("Failed to process document %s", document_id)
        try:
            job_svc.update_job(job_id, "FAILED", error_message=str(e))
            doc_svc.set_status(document_id, "FAILED")
        except Exception:
            logger.exception("Failed to update error status for %s", document_id)
        raise
