from fastapi import APIRouter, Depends, HTTPException, Request

from backend.auth import get_current_user, get_supabase_client
from backend.config import get_settings
from backend.pgmq import send_job, queue_metrics, list_queue_messages
from backend.services.job_service import JobService
from backend.services.document_service import DocumentService

router = APIRouter(prefix="/jobs", tags=["jobs"])

def _get_job_service() -> JobService:
    return JobService(supabase=get_supabase_client())


def _get_doc_service() -> DocumentService:
    return DocumentService(supabase=get_supabase_client())


# ── Reindex routes (literal paths) must be declared BEFORE /{document_id}/* ──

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

    # Determine who's calling
    user_id: str | None = None
    is_service = token == settings.supabase_key

    if not is_service:
        # Normal user JWT validation
        from backend.auth import get_current_user as _auth
        user = await _auth(request)
        user_id = user.id

    # Block if a job is already PENDING or RUNNING
    supabase = get_supabase_client()
    existing = (
        supabase.table("reindex_job_runs")
        .select("id, status")
        .in_("status", ["PENDING", "RUNNING", "PAUSED"])
        .limit(1)
        .execute()
    )
    if existing.data:
        active = existing.data[0]
        raise HTTPException(
            status_code=409,
            detail=f"A reindex job is already active (id={active['id']}, status={active['status']})",
        )

    # Create a tracking row first
    row = (
        supabase.table("reindex_job_runs")
        .insert({"run_label": "manual", "triggered_by": user_id, "status": "PENDING"})
        .execute()
    )
    job_row = row.data[0] if row.data else {}
    job_run_id = job_row.get("id")

    # Enqueue PGMQ message carrying the tracking row ID
    msg_id = await send_job("reindex_jobs", {"run": "manual", "job_run_id": job_run_id})

    # Patch the tracking row with the message ID
    if job_run_id:
        supabase.table("reindex_job_runs").update({"msg_id": msg_id}).eq("id", job_run_id).execute()

    return {"job_id": job_run_id, "msg_id": str(msg_id), "status": "queued"}


@router.get("/reindex/status")
async def get_reindex_status(request: Request):
    """Return the current or most recent reindex job (for the calling user or admin)."""
    auth_header = request.headers.get("authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing authorization header")

    token = auth_header.split(" ", 1)[1]
    settings = get_settings()
    is_service = token == settings.supabase_key

    user_id: str | None = None
    if not is_service:
        from backend.auth import get_current_user as _auth
        user = await _auth(request)
        user_id = user.id

    supabase = get_supabase_client()

    # Admin/service sees global latest; regular user sees their own
    query = (
        supabase.table("reindex_job_runs")
        .select("*")
        .order("created_at", desc=True)
        .limit(1)
    )
    if user_id and not is_service:
        # Try to find active job first, then latest of any status
        active = (
            supabase.table("reindex_job_runs")
            .select("*")
            .in_("status", ["PENDING", "RUNNING", "PAUSED"])
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        if active.data:
            return active.data[0]
        query = query.eq("triggered_by", user_id)

    result = query.execute()
    if not result.data:
        return {"status": "idle"}
    return result.data[0]


@router.get("/reindex/admin")
async def admin_list_reindex_jobs(
    request: Request,
    limit: int = 50,
    offset: int = 0,
):
    """Admin: list all reindex jobs across all users."""
    from backend.auth import get_current_user as _auth
    user = await _auth(request)
    if not (user.app_metadata or {}).get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin only")

    supabase = get_supabase_client()
    result = (
        supabase.table("reindex_job_runs")
        .select("*")
        .order("created_at", desc=True)
        .range(offset, offset + limit - 1)
        .execute()
    )
    total_result = supabase.table("reindex_job_runs").select("id", count="exact").execute()
    return {
        "jobs": result.data,
        "total": total_result.count or 0,
        "limit": limit,
        "offset": offset,
    }


@router.post("/reindex/{job_id}/cancel")
async def cancel_reindex_job(job_id: str, request: Request):
    """Signal the worker to cancel a running reindex job."""
    auth_header = request.headers.get("authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing authorization header")

    token = auth_header.split(" ", 1)[1]
    settings = get_settings()
    is_service = token == settings.supabase_key
    user_id: str | None = None

    if not is_service:
        from backend.auth import get_current_user as _auth
        user = await _auth(request)
        user_id = user.id

    supabase = get_supabase_client()
    row = supabase.table("reindex_job_runs").select("id, status, triggered_by").eq("id", job_id).single().execute()
    if not row.data:
        raise HTTPException(status_code=404, detail="Reindex job not found")

    job = row.data
    # Non-admins may only cancel their own jobs
    if user_id and job.get("triggered_by") != user_id:
        raise HTTPException(status_code=403, detail="Not authorised to cancel this job")

    if job["status"] in ("COMPLETED", "FAILED", "CANCELLED"):
        raise HTTPException(status_code=409, detail=f"Job is already {job['status']}")

    if job["status"] == "PENDING":
        # Job hasn't been dequeued by the worker yet — cancel it directly so
        # the worker never starts processing it (avoids a race where the worker
        # clears the signal when transitioning PENDING → RUNNING).
        from datetime import datetime
        supabase.table("reindex_job_runs").update({
            "status": "CANCELLED",
            "control_signal": None,
            "completed_at": datetime.utcnow().isoformat(),
        }).eq("id", job_id).execute()
        return {"job_id": job_id, "signal": "cancel", "status": "CANCELLED"}

    # For RUNNING or PAUSED: write the signal and let the worker pick it up.
    supabase.table("reindex_job_runs").update({"control_signal": "cancel"}).eq("id", job_id).execute()
    return {"job_id": job_id, "signal": "cancel"}


@router.post("/reindex/{job_id}/pause")
async def pause_reindex_job(job_id: str, request: Request):
    """Admin: signal the worker to pause a running reindex job."""
    from backend.auth import get_current_user as _auth
    user = await _auth(request)
    if not (user.app_metadata or {}).get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin only")

    supabase = get_supabase_client()
    row = supabase.table("reindex_job_runs").select("id, status").eq("id", job_id).single().execute()
    if not row.data:
        raise HTTPException(status_code=404, detail="Reindex job not found")
    if row.data["status"] != "RUNNING":
        raise HTTPException(status_code=409, detail="Job is not running")

    supabase.table("reindex_job_runs").update({"control_signal": "pause"}).eq("id", job_id).execute()
    return {"job_id": job_id, "signal": "pause"}


@router.post("/reindex/{job_id}/resume")
async def resume_reindex_job(job_id: str, request: Request):
    """Admin: resume a paused reindex job."""
    from backend.auth import get_current_user as _auth
    user = await _auth(request)
    if not (user.app_metadata or {}).get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin only")

    supabase = get_supabase_client()
    row = supabase.table("reindex_job_runs").select("id, status").eq("id", job_id).single().execute()
    if not row.data:
        raise HTTPException(status_code=404, detail="Reindex job not found")
    if row.data["status"] != "PAUSED":
        raise HTTPException(status_code=409, detail="Job is not paused")

    supabase.table("reindex_job_runs").update({"control_signal": "resume", "status": "RUNNING"}).eq("id", job_id).execute()
    return {"job_id": job_id, "signal": "resume"}


# ── Admin: queue depth + queued messages ─────────────────────────────────

@router.get("/admin/queue-stats")
async def admin_queue_stats(request: Request):
    """Return PGMQ queue depth + oldest-message age for ingestion + reindex queues."""
    from backend.auth import get_current_user as _auth
    user = await _auth(request)
    if not (user.app_metadata or {}).get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin only")

    try:
        ingest = await queue_metrics("ingestion_jobs")
    except Exception as e:  # noqa: BLE001
        ingest = {"queue_name": "ingestion_jobs", "queue_length": 0, "error": str(e)[:200]}
    try:
        reindex = await queue_metrics("reindex_jobs")
    except Exception as e:  # noqa: BLE001
        reindex = {"queue_name": "reindex_jobs", "queue_length": 0, "error": str(e)[:200]}

    return {"ingestion": ingest, "reindex": reindex}


@router.get("/admin/queue/{queue_name}")
async def admin_list_queue(queue_name: str, request: Request, limit: int = 100):
    """Admin: list pending messages in a PGMQ queue (without dequeuing)."""
    from backend.auth import get_current_user as _auth
    user = await _auth(request)
    if not (user.app_metadata or {}).get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin only")

    if queue_name not in ("ingestion_jobs", "reindex_jobs"):
        raise HTTPException(status_code=400, detail="Unknown queue")

    try:
        msgs = await list_queue_messages(queue_name, limit=limit)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Failed to list queue: {e}") from e

    return {"queue": queue_name, "count": len(msgs), "messages": msgs}


# ── Ingestion job control: cancel / pause / resume ───────────────────────


@router.post("/ingestion/{job_id}/cancel")
async def cancel_ingestion_job(job_id: str, request: Request):
    """Cancel an in-flight ingestion job. Worker honours the signal between stages."""
    from backend.auth import get_current_user as _auth
    user = await _auth(request)
    is_admin = bool((user.app_metadata or {}).get("is_admin"))

    supabase = get_supabase_client()
    row = (
        supabase.table("ingestion_jobs")
        .select("id, status, document_id")
        .eq("id", job_id)
        .single()
        .execute()
    )
    if not row.data:
        raise HTTPException(status_code=404, detail="Ingestion job not found")
    job = row.data

    if not is_admin:
        # Verify the user owns the document
        doc = (
            supabase.table("documents")
            .select("user_id")
            .eq("id", job["document_id"])
            .single()
            .execute()
        )
        if not doc.data or doc.data["user_id"] != user.id:
            raise HTTPException(status_code=403, detail="Not authorised")

    if job["status"] in ("COMPLETED", "FAILED", "CANCELLED"):
        raise HTTPException(status_code=409, detail=f"Job is already {job['status']}")

    if job["status"] == "QUEUED":
        # Not yet picked up — finalise immediately
        from datetime import datetime
        supabase.table("ingestion_jobs").update({
            "status": "CANCELLED",
            "control_signal": None,
            "completed_at": datetime.utcnow().isoformat(),
            "error": "Cancelled by user",
        }).eq("id", job_id).execute()
        try:
            supabase.table("documents").update({"status": "FAILED"}).eq("id", job["document_id"]).execute()
        except Exception:  # noqa: BLE001
            pass
        return {"job_id": job_id, "signal": "cancel", "status": "CANCELLED"}

    # PROCESSING / PAUSED → leave a signal for the worker to pick up
    supabase.table("ingestion_jobs").update({"control_signal": "cancel"}).eq("id", job_id).execute()
    return {"job_id": job_id, "signal": "cancel"}


@router.post("/ingestion/{job_id}/pause")
async def pause_ingestion_job(job_id: str, request: Request):
    """Admin: pause an in-flight ingestion job at the next stage boundary."""
    from backend.auth import get_current_user as _auth
    user = await _auth(request)
    if not (user.app_metadata or {}).get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin only")

    supabase = get_supabase_client()
    row = supabase.table("ingestion_jobs").select("id, status").eq("id", job_id).single().execute()
    if not row.data:
        raise HTTPException(status_code=404, detail="Ingestion job not found")
    if row.data["status"] not in ("PROCESSING", "QUEUED"):
        raise HTTPException(status_code=409, detail=f"Job is {row.data['status']}, cannot pause")

    supabase.table("ingestion_jobs").update({"control_signal": "pause"}).eq("id", job_id).execute()
    return {"job_id": job_id, "signal": "pause"}


@router.post("/ingestion/{job_id}/resume")
async def resume_ingestion_job(job_id: str, request: Request):
    """Admin: resume a paused ingestion job."""
    from backend.auth import get_current_user as _auth
    user = await _auth(request)
    if not (user.app_metadata or {}).get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin only")

    supabase = get_supabase_client()
    row = supabase.table("ingestion_jobs").select("id, status").eq("id", job_id).single().execute()
    if not row.data:
        raise HTTPException(status_code=404, detail="Ingestion job not found")
    if row.data["status"] != "PAUSED":
        raise HTTPException(status_code=409, detail="Job is not paused")

    supabase.table("ingestion_jobs").update({"control_signal": "resume"}).eq("id", job_id).execute()
    return {"job_id": job_id, "signal": "resume"}


# ── Per-document ingestion job routes (parameterized — must come AFTER literal routes) ──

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
    await send_job("ingestion_jobs", {"document_id": document_id, "job_id": job_id})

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
    await send_job("ingestion_jobs", {"document_id": document_id, "job_id": job_id})

    return {"job_id": job_id, "status": "queued"}

