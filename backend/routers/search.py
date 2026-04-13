import logging
from functools import lru_cache

from fastapi import APIRouter, Depends, HTTPException

from backend.auth import get_current_user
from backend.models import SearchRequest, SearchResponse
from backend.services.embedding_service import EmbeddingService
from backend.services.query_expansion_service import QueryUnderstandingService
from backend.services.reranking_service import RerankerService
from backend.services.search_service import SearchService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/search", tags=["search"])


@lru_cache
def _get_search_service() -> SearchService:
    return SearchService(
        embedding_svc=EmbeddingService(),
        reranker=RerankerService(),
        query_understanding=QueryUnderstandingService(),
    )


@router.post("", response_model=SearchResponse)
async def search_documents(
    body: SearchRequest,
    user=Depends(get_current_user),
    svc: SearchService = Depends(_get_search_service),
):
    try:
        logger.info("POST /search  query=%r  user=%s", body.query, user.id)
        results = await svc.search(
            query=body.query,
            user_id=user.id,
            limit=body.limit,
            category=body.category,
        )
        logger.info("Search OK — returning %d results", len(results))
    except Exception as exc:
        logger.error("Search failed: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=503,
            detail="Search is temporarily unavailable. Please try again later.",
        )
    return SearchResponse(results=results, query=body.query, total=len(results))
