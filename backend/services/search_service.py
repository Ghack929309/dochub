import logging

from supabase import Client

from backend.models import SearchResultItem
from backend.services.embedding_service import EmbeddingService

logger = logging.getLogger(__name__)


class SearchService:
    """Semantic search over document chunks using pgvector cosine similarity."""

    def __init__(self, supabase: Client, embedding_svc: EmbeddingService):
        self._db = supabase
        self._embed = embedding_svc

    def search(
        self,
        query: str,
        user_id: str,
        limit: int = 20,
        category: str | None = None,
    ) -> list[SearchResultItem]:
        query_vector = self._embed.embed_single(query)

        params: dict = {
            "query_embedding": str(query_vector),
            "match_user_id": user_id,
            "match_count": limit,
        }
        if category:
            params["filter_category"] = category

        try:
            result = self._db.rpc("match_document_chunks", params).execute()
        except Exception as exc:
            logger.error("Vector search RPC failed: %s", exc)
            raise
        rows = result.data or []

        return [
            SearchResultItem(
                document_id=str(row["document_id"]),
                title=row.get("title") or "Untitled",
                filename=row.get("filename"),
                category=row.get("category") or "Other",
                summary=row.get("summary"),
                tags=row.get("tags") or [],
                created_at=row.get("created_at"),
                snippet=row.get("chunk_content", "")[:300],
                score=round(row.get("similarity", 0), 4),
            )
            for row in rows
        ]
