from fastapi import APIRouter, Depends, HTTPException, Request

from backend.auth import get_current_user, get_supabase_client
from backend.config import get_settings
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
        raise HTTPException(
            status_code=404, detail="No ingestion job found for this document"
        )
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


@router.post("/{document_id}/retry")
async def retry_document(
    document_id: str,
    request: Request,
    user=Depends(get_current_user),
    job_svc: JobService = Depends(_get_job_service),
    doc_svc: DocumentService = Depends(_get_doc_service),
):
    """Re-enqueue ingestion for a failed document."""
    doc = doc_svc.get_by_id(document_id, user.id)
    if doc.get("status") not in ("FAILED",):
        raise HTTPException(
            status_code=400, detail="Only failed documents can be retried"
        )

    # Create a fresh ingestion job before changing document status
    job = job_svc.create_job(document_id)
    job_id = (job or {}).get("id")
    if not job_id:
        raise HTTPException(status_code=500, detail="Failed to create ingestion job")

    # Reset document status only after job is successfully created
    doc_svc.set_status(document_id, "PENDING_UPLOAD")

    # Enqueue the worker task
    redis = getattr(request.app.state, "arq_pool", None)
    if redis:
        await redis.enqueue_job("process_document", document_id, job_id)

    return {"job_id": job_id, "status": "queued"}


@router.post("/{document_id}/reprocess")
async def reprocess_document(
    document_id: str,
    request: Request,
    user=Depends(get_current_user),
    job_svc: JobService = Depends(_get_job_service),
    doc_svc: DocumentService = Depends(_get_doc_service),
):
    """Re-run the full ingestion pipeline (extract → classify → embed) for a document."""
    doc = doc_svc.get_by_id(document_id, user.id)
    if doc.get("status") in ("PROCESSING", "PENDING_UPLOAD"):
        raise HTTPException(
            status_code=400, detail="Document is already being processed"
        )

    # Create a fresh ingestion job before changing document status
    job = job_svc.create_job(document_id)
    job_id = (job or {}).get("id")
    if not job_id:
        raise HTTPException(status_code=500, detail="Failed to create ingestion job")

    # Reset document status only after job is successfully created
    doc_svc.set_status(document_id, "PENDING_UPLOAD")

    # Enqueue the worker task (same pipeline as a fresh upload)
    redis = getattr(request.app.state, "arq_pool", None)
    if redis:
        await redis.enqueue_job("process_document", document_id, job_id)

    return {"job_id": job_id, "status": "queued"}


@router.post("/reindex")
async def trigger_reindex(request: Request):
    """Trigger re-indexing of all documents with current embedding model.

    Accepts either a valid user JWT or the SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY) as Bearer token.
    """
    auth_header = request.headers.get("authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing authorization header")

    token = auth_header.split(" ", 1)[1]
    settings = get_settings()

    # Allow service-key auth for admin/CLI callers
    if token != settings.supabase_key:
        # Fall back to normal user auth
        from backend.auth import get_current_user as _auth

        await _auth(request)

    from arq import create_pool

    from backend.worker import get_redis_settings

    redis = await create_pool(get_redis_settings())
    job = await redis.enqueue_job("reindex_all_documents")
    return {"job_id": job.job_id, "status": "queued"}
