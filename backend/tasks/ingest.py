"""
Ingestion pipeline task — runs inside the ARQ worker.

Flow: download → extract (Docling) → classify (GPT-4o) → embed (OpenAI) → persist
"""

import json
import logging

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
    2. Classify via GPT-4o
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
        job_svc.update_job(job_id, "PROCESSING")
        doc_svc.set_status(document_id, "PROCESSING")

        # 1. Fetch document metadata
        doc = supabase.table("documents").select("*").eq("id", document_id).execute()
        if not doc.data:
            raise ValueError(f"Document {document_id} not found")
        doc_row = doc.data[0]
        object_key = doc_row["object_key"]
        filename = doc_row.get("filename", "")

        # 2. Extract text + chunks
        logger.info("Extracting document %s", document_id)
        result = extraction.extract(object_key)

        # 3. Classify
        logger.info("Classifying document %s", document_id)
        classification_result = classification.classify(result.markdown, filename)

        # 4. Embed chunks
        logger.info("Embedding %d chunks for document %s", len(result.chunks), document_id)
        chunk_texts = [c["text"] for c in result.chunks]

        # Batch in groups of 100 to stay within API limits
        all_vectors = []
        for i in range(0, len(chunk_texts), 100):
            batch = chunk_texts[i : i + 100]
            vectors = embedding.embed_texts(batch)
            all_vectors.extend(vectors)

        # 5. Persist chunks to document_chunks table
        chunk_rows = []
        for i, chunk in enumerate(result.chunks):
            chunk_rows.append(
                {
                    "document_id": document_id,
                    "chunk_index": i,
                    "content": chunk["text"],
                    "embedding": all_vectors[i] if i < len(all_vectors) else None,
                    "meta": json.dumps(chunk.get("meta", {})),
                }
            )

        if chunk_rows:
            # Insert in batches of 50
            for i in range(0, len(chunk_rows), 50):
                batch = chunk_rows[i : i + 50]
                supabase.table("document_chunks").insert(batch).execute()

        # 6. Update document with classification + extracted data
        doc_svc.set_status(
            document_id,
            "READY",
            extra={
                "category": classification_result.category,
                "summary": classification_result.summary,
                "tags": classification_result.tags,
                "language": classification_result.language,
                "extracted_text": result.markdown[:10000],  # store first 10k chars
                "page_count": result.page_count,
                "chunk_count": len(result.chunks),
            },
        )

        # 7. Mark job complete
        job_svc.update_job(job_id, "COMPLETED")
        logger.info("Document %s processing complete", document_id)

        return {"status": "ok", "chunks": len(result.chunks)}

    except Exception as e:
        logger.exception("Failed to process document %s", document_id)
        job_svc.update_job(job_id, "FAILED", error_message=str(e))
        doc_svc.set_status(document_id, "FAILED")
        raise
