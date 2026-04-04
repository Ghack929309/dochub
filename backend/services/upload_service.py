from datetime import datetime
from pathlib import PurePosixPath
from uuid import uuid4

from arq.connections import ArqRedis
from fastapi import HTTPException
from supabase import Client

from backend.models import (
    ACCEPTED_CONTENT_TYPES,
    ConfirmUploadRequest,
    DocumentRecord,
    DuplicateCheckRequest,
    DuplicateCheckResponse,
    DuplicateMatch,
    PresignRequest,
    PresignResponse,
)
from backend.services.job_service import JobService
from backend.services.storage_service import StorageService


class UploadService:
    """Handles presigned URLs, duplicate checks, and upload confirmation."""

    def __init__(
        self,
        supabase: Client,
        storage: StorageService,
        redis: ArqRedis | None = None,
    ):
        self._db = supabase
        self._storage = storage
        self._redis = redis

    @staticmethod
    def _derive_title(filename: str) -> str:
        return PurePosixPath(filename).stem

    @staticmethod
    def _derive_file_type(filename: str) -> str:
        ext = PurePosixPath(filename).suffix.lstrip(".").upper()
        return ext if ext else "FILE"

    def presign(self, body: PresignRequest, user_id: str) -> PresignResponse:
        if body.content_type not in ACCEPTED_CONTENT_TYPES:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type: {body.content_type}. Accepted: {', '.join(sorted(ACCEPTED_CONTENT_TYPES))}",
            )
        object_key = f"{user_id}/{uuid4()}/{body.filename}"
        upload_url = self._storage.generate_presigned_put_url(
            object_key, body.content_type
        )
        return PresignResponse(upload_url=upload_url, object_key=object_key)

    def check_duplicate(
        self, body: DuplicateCheckRequest, user_id: str
    ) -> DuplicateCheckResponse:
        result = (
            self._db.table("documents")
            .select("id, filename, sha256_hash")
            .eq("user_id", user_id)
            .in_("sha256_hash", body.sha256_hashes)
            .execute()
        )
        duplicates = [
            DuplicateMatch(
                sha256_hash=row["sha256_hash"],
                document_id=row["id"],
                filename=row["filename"],
            )
            for row in (result.data or [])
        ]
        return DuplicateCheckResponse(duplicates=duplicates)

    def confirm(
        self, body: ConfirmUploadRequest, user_id: str
    ) -> DocumentRecord:
        title = body.title if body.title else self._derive_title(body.filename)
        file_type = self._derive_file_type(body.filename)
        now = datetime.utcnow().isoformat()

        row = {
            "user_id": user_id,
            "title": title,
            "filename": body.filename,
            "content_type": body.content_type,
            "file_type": file_type,
            "file_size": body.file_size,
            "sha256_hash": body.sha256_hash,
            "object_key": body.object_key,
            "status": "PENDING_PROCESSING",
            "source": body.source,
            "updated_at": now,
        }
        result = self._db.table("documents").insert(row).execute()

        if not result.data:
            raise HTTPException(
                status_code=500, detail="Failed to create document record"
            )

        doc = result.data[0]
        document_id = doc["id"]

        # Create ingestion job and enqueue
        job_svc = JobService(self._db)
        job = job_svc.create_job(document_id)

        if self._redis and job:
            import asyncio

            try:
                loop = asyncio.get_event_loop()
                if loop.is_running():
                    loop.create_task(
                        self._redis.enqueue_job(
                            "process_document", document_id, job["id"]
                        )
                    )
                else:
                    loop.run_until_complete(
                        self._redis.enqueue_job(
                            "process_document", document_id, job["id"]
                        )
                    )
            except RuntimeError:
                pass  # No event loop — job will be picked up by polling

        return DocumentRecord(
            id=doc["id"],
            user_id=doc["user_id"],
            title=doc["title"],
            filename=doc.get("filename"),
            content_type=doc.get("content_type"),
            file_type=doc.get("file_type", "PDF"),
            file_size=doc.get("file_size", 0),
            sha256_hash=doc.get("sha256_hash"),
            object_key=doc.get("object_key"),
            status=doc.get("status", "PENDING_PROCESSING"),
            source=doc.get("source", "Upload"),
            category=doc.get("category", "Other"),
            created_at=doc.get("created_at"),
        )
