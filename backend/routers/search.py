import logging

from fastapi import APIRouter, Depends, HTTPException

from backend.auth import get_current_user, get_supabase_client
from backend.models import SearchRequest, SearchResponse
from backend.services.embedding_service import EmbeddingService
from backend.services.search_service import SearchService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/search", tags=["search"])


def _get_search_service() -> SearchService:
    return SearchService(
        supabase=get_supabase_client(),
        embedding_svc=EmbeddingService(),
    )


@router.post("", response_model=SearchResponse)
async def search_documents(
    body: SearchRequest,
    user=Depends(get_current_user),
    svc: SearchService = Depends(_get_search_service),
):
    try:
        results = svc.search(
            query=body.query,
            user_id=user.id,
            limit=body.limit,
            category=body.category,
        )
    except Exception as exc:
        logger.error("Search failed: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="Search is temporarily unavailable. Please try again later.",
        )
    return SearchResponse(results=results, query=body.query, total=len(results))
