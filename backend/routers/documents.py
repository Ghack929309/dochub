from datetime import date
from typing import Annotated

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from pydantic import BaseModel

from backend.auth import get_current_user, get_supabase_client
from backend.services.document_service import DocumentService
from backend.services.storage_service import StorageService

router = APIRouter(prefix="/documents", tags=["documents"])


def _get_doc_service() -> DocumentService:
    return DocumentService(supabase=get_supabase_client())


class UpdateDocumentRequest(BaseModel):
    title: str | None = None
    category: str | None = None
    tags: list[str] | None = None


@router.get("")
async def list_documents(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    status: str | None = None,
    category: str | None = None,
    search: str | None = None,
    sort_by: str = Query("date", pattern="^(date|title|size)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    file_types: list[str] = Query(default=[]),
    date_from: date | None = None,
    date_to: date | None = None,
    user=Depends(get_current_user),
    svc: DocumentService = Depends(_get_doc_service),
):
    if date_from is not None and date_to is not None and date_from > date_to:
        raise HTTPException(status_code=422, detail="date_from must not be later than date_to")
    return svc.list_documents(
        user_id=user.id,
        limit=limit,
        offset=offset,
        status=status,
        category=category,
        search=search,
        sort_by=sort_by,
        sort_order=sort_order,
        file_types=file_types,
        date_from=date_from,
        date_to=date_to,
    )


@router.get("/{document_id}")
async def get_document(
    document_id: str,
    user=Depends(get_current_user),
    svc: DocumentService = Depends(_get_doc_service),
):
    return svc.get_by_id(document_id, user.id)


@router.patch("/{document_id}")
async def update_document(
    document_id: str,
    body: UpdateDocumentRequest,
    user=Depends(get_current_user),
    svc: DocumentService = Depends(_get_doc_service),
):
    updates = body.model_dump(exclude_none=True)
    return svc.update(document_id, user.id, updates)


@router.delete("/{document_id}", status_code=204)
async def delete_document(
    document_id: str,
    user=Depends(get_current_user),
    svc: DocumentService = Depends(_get_doc_service),
):
    doc = svc.get_by_id(document_id, user.id)
    if doc.get("object_key"):
        StorageService().delete_object(doc["object_key"])
    svc.delete(document_id, user.id)


class BulkDeleteRequest(BaseModel):
    ids: list[str]


@router.post("/bulk-delete")
async def bulk_delete_documents(
    body: BulkDeleteRequest,
    user=Depends(get_current_user),
    svc: DocumentService = Depends(_get_doc_service),
):
    if not body.ids:
        raise HTTPException(status_code=422, detail="No document IDs provided")
    if len(body.ids) > 100:
        raise HTTPException(status_code=422, detail="Maximum 100 documents per request")

    storage = StorageService()
    deleted = 0
    errors: list[str] = []

    for doc_id in body.ids:
        try:
            doc = svc.get_by_id(doc_id, user.id)
            if doc.get("object_key"):
                storage.delete_object(doc["object_key"])
            svc.delete(doc_id, user.id)
            deleted += 1
        except HTTPException:
            errors.append(doc_id)
        except Exception:
            errors.append(doc_id)

    return {"deleted": deleted, "errors": errors}


@router.get("/{document_id}/url")
async def get_document_url(
    document_id: str,
    user=Depends(get_current_user),
    svc: DocumentService = Depends(_get_doc_service),
):
    doc = svc.get_by_id(document_id, user.id)
    object_key = doc.get("object_key")
    if not object_key:
        raise HTTPException(status_code=404, detail="No file associated with this document")
    url = StorageService().generate_presigned_get_url(object_key)
    return {"url": url, "content_type": doc.get("content_type"), "filename": doc.get("filename")}
