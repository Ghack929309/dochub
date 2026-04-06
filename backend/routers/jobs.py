from fastapi import APIRouter, Depends, HTTPException

from backend.auth import get_current_user, get_supabase_client
from backend.services.job_service import JobService
from backend.services.document_service import DocumentService

router = APIRouter(prefix="/jobs", tags=["jobs"])


def _get_job_service() -> JobService:
    return JobService(supabase=get_supabase_client())


def _get_doc_service() -> DocumentService:
    return DocumentService(supabase=get_supabase_client())


@router.get("/{document_id}/status")
async def get_job_status(
    document_id: str,
    user=Depends(get_current_user),
    job_svc: JobService = Depends(_get_job_service),
    doc_svc: DocumentService = Depends(_get_doc_service),
):
    # Verify user owns the document
    doc_svc.get_by_id(document_id, user.id)

    job = job_svc.get_latest_by_document(document_id)
    if not job:
        raise HTTPException(status_code=404, detail="No ingestion job found for this document")
    return job


@router.get("/{document_id}/history")
async def get_job_history(
    document_id: str,
    user=Depends(get_current_user),
    job_svc: JobService = Depends(_get_job_service),
    doc_svc: DocumentService = Depends(_get_doc_service),
):
    doc_svc.get_by_id(document_id, user.id)
    return job_svc.get_by_document(document_id)


@router.post("/reindex")
async def trigger_reindex(user=Depends(get_current_user)):
    """Trigger re-indexing of all documents with current embedding model."""
    from arq import create_pool

    from backend.worker import get_redis_settings

    redis = await create_pool(get_redis_settings())
    job = await redis.enqueue_job("reindex_all_documents")
    return {"job_id": job.job_id, "status": "queued"}
