from uuid import uuid4
from pathlib import PurePosixPath

from fastapi import APIRouter, Depends, HTTPException

from backend.auth import get_current_user, get_supabase_client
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
from backend.storage import generate_presigned_put_url

router = APIRouter(prefix="/upload", tags=["upload"])


def _derive_title(filename: str) -> str:
    """Strip extension to derive a human-readable title."""
    return PurePosixPath(filename).stem


def _derive_file_type(filename: str) -> str:
    """Derive display file type from extension."""
    ext = PurePosixPath(filename).suffix.lstrip(".").upper()
    return ext if ext else "FILE"


@router.post("/presign", response_model=PresignResponse)
async def presign_upload(body: PresignRequest, user=Depends(get_current_user)):
    if body.content_type not in ACCEPTED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type: {body.content_type}. Accepted: {', '.join(sorted(ACCEPTED_CONTENT_TYPES))}",
        )

    object_key = f"{user.id}/{uuid4()}/{body.filename}"
    upload_url = generate_presigned_put_url(object_key, body.content_type)

    return PresignResponse(upload_url=upload_url, object_key=object_key)


@router.post("/check-duplicate", response_model=DuplicateCheckResponse)
async def check_duplicate(
    body: DuplicateCheckRequest, user=Depends(get_current_user)
):
    client = get_supabase_client()
    result = (
        client.table("documents")
        .select("id, filename, sha256_hash")
        .eq("user_id", user.id)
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


@router.post("/confirm", response_model=DocumentRecord)
async def confirm_upload(
    body: ConfirmUploadRequest, user=Depends(get_current_user)
):
    client = get_supabase_client()
    title = body.title if body.title else _derive_title(body.filename)
    file_type = _derive_file_type(body.filename)

    row = {
        "user_id": user.id,
        "title": title,
        "filename": body.filename,
        "content_type": body.content_type,
        "file_type": file_type,
        "file_size": body.file_size,
        "sha256_hash": body.sha256_hash,
        "object_key": body.object_key,
        "status": "READY",
        "source": body.source,
    }
    result = client.table("documents").insert(row).execute()

    if not result.data:
        raise HTTPException(status_code=500, detail="Failed to create document record")

    doc = result.data[0]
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
        status=doc.get("status", "READY"),
        source=doc.get("source", "Upload"),
        category=doc.get("category", "Other"),
        created_at=doc.get("created_at"),
    )
