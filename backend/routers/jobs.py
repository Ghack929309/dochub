from fastapi import APIRouter
from fastapi.responses import JSONResponse

router = APIRouter(prefix="/jobs", tags=["jobs"])


@router.get("")
async def list_jobs():
    return JSONResponse(
        status_code=501,
        content={"detail": "Not implemented — available in Phase 4"},
    )
