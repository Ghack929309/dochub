from fastapi import APIRouter
from fastapi.responses import JSONResponse

router = APIRouter(prefix="/documents", tags=["documents"])


@router.get("")
async def list_documents():
    return JSONResponse(
        status_code=501,
        content={"detail": "Not implemented — available in Phase 5"},
    )
