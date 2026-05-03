"""SSE streaming chat endpoint backed by ChatService."""

import asyncio
import json
import logging
from functools import lru_cache

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from backend.auth import get_current_user
from backend.models import ChatRequest
from backend.services.chat_service import ChatService
from backend.services.embedding_service import EmbeddingService
from backend.services.query_expansion_service import QueryUnderstandingService
from backend.services.reranking_service import RerankerService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chat", tags=["chat"])


@lru_cache
def _get_chat_service() -> ChatService:
    return ChatService(
        embedding_svc=EmbeddingService(),
        query_understanding=QueryUnderstandingService(),
        reranker_svc=RerankerService(),
    )


@router.post("/stream")
async def chat_stream(
    body: ChatRequest,
    user=Depends(get_current_user),
    svc: ChatService = Depends(_get_chat_service),
):
    """Stream a RAG chat completion as SSE.

    Phases: ``retrieving`` → ``sources`` → ``content`` (delta tokens) →
    ``done`` | ``error``.
    """
    logger.info(
        "POST /chat/stream user=%s scope=%s doc=%s msgs=%d",
        user.id,
        body.scope,
        body.document_id,
        len(body.messages),
    )

    messages = [m.model_dump() for m in body.messages]

    async def generate():
        try:
            async for phase in svc.stream_chat(
                messages=messages,
                user_id=user.id,
                scope=body.scope,
                document_id=body.document_id,
            ):
                phase_name = phase.get("phase", "unknown")
                payload = json.dumps(phase, default=str)
                logger.debug("Emitting chat phase: %s", phase_name)
                logger.debug("Phase payload: %s", payload)
                yield f"event: {phase_name}\ndata: {payload}\n\n"
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001
            logger.error("chat_stream failed: %s", exc, exc_info=True)
            payload = json.dumps(
                {"phase": "error", "detail": "Chat is temporarily unavailable."}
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
