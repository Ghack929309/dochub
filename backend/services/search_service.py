import logging
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse

import psycopg2
import psycopg2.extras

from backend.config import get_settings
from backend.models import SearchResultItem
from backend.services.embedding_service import EmbeddingService

logger = logging.getLogger(__name__)


def _clean_dsn(dsn: str) -> str:
    """Strip Supabase-specific query params (e.g. pgbouncer) that psycopg2
    doesn't understand."""
    parsed = urlparse(dsn)
    qs = parse_qs(parsed.query)
    qs.pop("pgbouncer", None)
    clean_query = urlencode(qs, doseq=True)
    return urlunparse(parsed._replace(query=clean_query))

SEARCH_SQL = """
    SELECT *
    FROM (
        SELECT DISTINCT ON (d.id)
            d.id            AS document_id,
            d.title,
            d.filename,
            d.category,
            d.summary,
            d.tags,
            d.created_at,
            c.content       AS chunk_content,
            1 - (c.embedding <=> %(query_embedding)s::vector) AS similarity
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE d.user_id  = %(user_id)s
          AND d.status    = 'READY'
          AND c.embedding IS NOT NULL
          AND (%(category)s IS NULL OR d.category = %(category)s)
        ORDER BY d.id,
                 (1 - (c.embedding <=> %(query_embedding)s::vector)) DESC
    ) sub
    ORDER BY sub.similarity DESC
    LIMIT %(match_count)s;
"""


class SearchService:
    """Semantic search over document chunks using pgvector cosine similarity."""

    def __init__(self, embedding_svc: EmbeddingService):
        self._embed = embedding_svc
        self._dsn = _clean_dsn(get_settings().database_url)

    def search(
        self,
        query: str,
        user_id: str,
        limit: int = 20,
        category: str | None = None,
    ) -> list[SearchResultItem]:
        logger.info("Search query=%r  user=%s  limit=%d  category=%s",
                     query, user_id, limit, category)

        query_vector = self._embed.embed_single(query)
        logger.info("Embedding generated: dim=%d", len(query_vector))

        params = {
            "query_embedding": str(query_vector),
            "user_id": user_id,
            "match_count": limit,
            "category": category,
        }

        with psycopg2.connect(self._dsn) as conn:
            with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                cur.execute(SEARCH_SQL, params)
                rows = cur.fetchall()

        logger.info("Search returned %d rows", len(rows))
        for i, row in enumerate(rows[:3]):
            logger.info("  row[%d] doc=%s sim=%.4f title=%s",
                        i, row.get("document_id"), float(row.get("similarity", 0)),
                        row.get("title"))

        return [
            SearchResultItem(
                document_id=str(row["document_id"]),
                title=row.get("title") or "Untitled",
                filename=row.get("filename"),
                category=row.get("category") or "Other",
                summary=row.get("summary"),
                tags=row.get("tags") or [],
                created_at=(
                    row["created_at"].isoformat() if row.get("created_at") else None
                ),
                snippet=row.get("chunk_content", "")[:300],
                score=round(float(row.get("similarity", 0)), 4),
            )
            for row in rows
        ]
