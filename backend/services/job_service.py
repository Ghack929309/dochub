import logging
from datetime import datetime

from supabase import Client

logger = logging.getLogger(__name__)


class JobService:
    """Manage ingestion_jobs lifecycle in Supabase."""

    def __init__(self, supabase: Client):
        self._db = supabase

    def create_job(self, document_id: str) -> dict:
        row = {
            "document_id": document_id,
            "status": "QUEUED",
            "attempt": 0,
            "updated_at": datetime.utcnow().isoformat(),
        }
        result = self._db.table("ingestion_jobs").insert(row).execute()
        return result.data[0] if result.data else {}

    def increment_attempt(self, job_id: str) -> None:
        """Increment the attempt counter for a job (called on each retry)."""
        job = self._db.table("ingestion_jobs").select("attempt").eq("id", job_id).execute()
        current = job.data[0]["attempt"] if job.data else 0
        self._db.table("ingestion_jobs").update({"attempt": current + 1}).eq("id", job_id).execute()

    def update_job(
        self,
        job_id: str,
        status: str,
        stage: str | None = None,
        error_message: str | None = None,
        tokens_used: int | None = None,
        estimated_cost: float | None = None,
    ) -> dict:
        now = datetime.utcnow().isoformat()
        updates: dict = {
            "status": status,
            "updated_at": now,
        }
        if status == "PROCESSING" and not stage:
            updates["started_at"] = now
        if status in ("COMPLETED", "FAILED"):
            updates["completed_at"] = now
        if stage:
            updates["stage"] = stage
        if error_message:
            updates["error"] = error_message
        if tokens_used is not None:
            updates["tokens_used"] = tokens_used
        if estimated_cost is not None:
            updates["estimated_cost"] = estimated_cost

        result = (
            self._db.table("ingestion_jobs")
            .update(updates)
            .eq("id", job_id)
            .execute()
        )
        return result.data[0] if result.data else {}

    def get_by_document(self, document_id: str) -> list[dict]:
        result = (
            self._db.table("ingestion_jobs")
            .select("*")
            .eq("document_id", document_id)
            .order("created_at", desc=True)
            .execute()
        )
        return result.data or []

    def get_latest_by_document(self, document_id: str) -> dict | None:
        result = (
            self._db.table("ingestion_jobs")
            .select("*")
            .eq("document_id", document_id)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        return result.data[0] if result.data else None
