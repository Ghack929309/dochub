import asyncio
import json
import logging
from functools import lru_cache

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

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
    from backend.config import get_settings

    settings = get_settings()
    reranker = RerankerService() if settings.enable_reranker else None
    return SearchService(
        embedding_svc=EmbeddingService(),
        reranker=reranker,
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


@router.post("/stream")
async def search_stream(
    body: SearchRequest,
    user=Depends(get_current_user),
    svc: SearchService = Depends(_get_search_service),
):
    """Stream search results as Server-Sent Events (SSE).

    Proxies (Vite dev proxy, ngrok) recognise ``text/event-stream`` and
    disable response buffering, allowing chunks to reach the browser
    immediately — unlike raw NDJSON which they tend to buffer.

    Each SSE message carries a ``data:`` line with a JSON payload:

        event: searching
        data: {}

        event: content
        data: {"results": [...], "total": N}

        event: final
        data: {"results": [...], "total": N, "cached": true|false}

        event: done
        data: {}
    """
    logger.info("POST /search/stream  query=%r  user=%s", body.query, user.id)

    async def generate():
        try:
            async for phase_data in svc.search_stream(
                query=body.query,
                user_id=user.id,
                limit=body.limit,
                category=body.category,
            ):
                phase = phase_data.get("phase", "unknown")
                payload = json.dumps(phase_data, default=str)
                yield f"event: {phase}\ndata: {payload}\n\n"
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.error("search_stream failed: %s", exc, exc_info=True)
            payload = json.dumps(
                {
                    "phase": "error",
                    "detail": "Search is temporarily unavailable. Please try again later.",
                }
            )
            yield f"event: error\ndata: {payload}\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )
