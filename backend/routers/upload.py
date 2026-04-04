from fastapi import APIRouter, Depends, Request

from backend.auth import get_current_user, get_supabase_client
from backend.models import (
    ConfirmUploadRequest,
    DocumentRecord,
    DuplicateCheckRequest,
    DuplicateCheckResponse,
    PresignRequest,
    PresignResponse,
)
from backend.services.storage_service import StorageService
from backend.services.upload_service import UploadService

router = APIRouter(prefix="/upload", tags=["upload"])


def _get_upload_service(request: Request) -> UploadService:
    redis = getattr(request.app.state, "arq_pool", None)
    return UploadService(
        supabase=get_supabase_client(),
        storage=StorageService(),
        redis=redis,
    )


@router.post("/presign", response_model=PresignResponse)
async def presign_upload(
    body: PresignRequest,
    user=Depends(get_current_user),
    svc: UploadService = Depends(_get_upload_service),
):
    return svc.presign(body, user.id)


@router.post("/check-duplicate", response_model=DuplicateCheckResponse)
async def check_duplicate(
    body: DuplicateCheckRequest,
    user=Depends(get_current_user),
    svc: UploadService = Depends(_get_upload_service),
):
    return svc.check_duplicate(body, user.id)


@router.post("/confirm", response_model=DocumentRecord)
async def confirm_upload(
    body: ConfirmUploadRequest,
    user=Depends(get_current_user),
    svc: UploadService = Depends(_get_upload_service),
):
    return svc.confirm(body, user.id)
