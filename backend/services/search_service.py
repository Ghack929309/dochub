import logging
import threading
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse

import psycopg2
import psycopg2.extras
import psycopg2.pool

from backend.config import get_settings
from backend.models import SearchResultItem
from backend.services.embedding_service import EmbeddingService
from backend.services.reranking_service import RerankerService
from backend.services.query_expansion_service import QueryExpansionService

logger = logging.getLogger(__name__)

# Minimum cosine similarity threshold — results below this are filtered out
# unless they have a keyword match (keeps keyword-only hits visible).
MIN_SIMILARITY = 0.3


def _clean_dsn(dsn: str) -> str:
    """Strip Supabase-specific query params (e.g. pgbouncer) that psycopg2
    doesn't understand."""
    parsed = urlparse(dsn)
    qs = parse_qs(parsed.query)
    qs.pop("pgbouncer", None)
    clean_query = urlencode(qs, doseq=True)
    return urlunparse(parsed._replace(query=clean_query))

SEARCH_SQL = """
    WITH sem_chunks AS (
        -- Fast HNSW index scan: retrieve nearest chunks
        SELECT
            c.document_id,
            c.content                                       AS chunk_content,
            c.embedding <=> %(query_embedding)s::vector     AS distance
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE d.user_id  = %(user_id)s
          AND d.status    = 'READY'
          AND c.embedding IS NOT NULL
          AND c.embedding_model = %(embedding_model)s
          AND (%(category)s IS NULL OR d.category = %(category)s)
        ORDER BY c.embedding <=> %(query_embedding)s::vector ASC
        LIMIT %(scan_limit)s
    ),
    semantic AS (
        -- Best chunk per document
        SELECT DISTINCT ON (document_id)
            document_id, chunk_content, distance
        FROM sem_chunks
        ORDER BY document_id, distance
    ),
    sem_ranked AS (
        -- Global semantic rank across deduplicated documents
        SELECT *, ROW_NUMBER() OVER (ORDER BY distance) AS sem_rank
        FROM semantic
    ),
    keyword AS (
        -- Keyword signal from pre-computed search_vector (stored tsvector + GIN)
        SELECT
            d.id AS document_id,
            ROW_NUMBER() OVER (
                ORDER BY ts_rank_cd(d.search_vector,
                    websearch_to_tsquery('english', %(query_text)s)) DESC
            ) AS kw_rank
        FROM documents d
        WHERE d.user_id  = %(user_id)s
          AND d.status    = 'READY'
          AND d.search_vector @@ websearch_to_tsquery('english', %(query_text)s)
          AND (%(category)s IS NULL OR d.category = %(category)s)
    )
    SELECT
        COALESCE(s.document_id, k.document_id) AS document_id,
        d.title,
        d.filename,
        d.category,
        d.summary,
        d.tags,
        d.created_at,
        COALESCE(s.chunk_content,
            (SELECT content FROM document_chunks
             WHERE document_id = COALESCE(s.document_id, k.document_id)
             LIMIT 1)) AS chunk_content,
        (1.0 / (%(rrf_k)s + COALESCE(s.sem_rank, 999))
         + 1.0 / (%(rrf_k)s + COALESCE(k.kw_rank, 999))) AS rrf_score,
        COALESCE(1.0 - s.distance, 0.0)                    AS similarity
    FROM sem_ranked s
    FULL OUTER JOIN keyword k ON s.document_id = k.document_id
    JOIN documents d ON d.id = COALESCE(s.document_id, k.document_id)
    WHERE COALESCE(1.0 - s.distance, 0.0) >= %(min_similarity)s
       OR k.document_id IS NOT NULL
    ORDER BY rrf_score DESC
    LIMIT %(match_count)s;
"""

# ── Module-level connection pool (created once) ──────────────────────────
_pool_lock = threading.Lock()
_pool: psycopg2.pool.ThreadedConnectionPool | None = None


def _get_pool() -> psycopg2.pool.ThreadedConnectionPool:
    global _pool
    if _pool is None:
        with _pool_lock:
            if _pool is None:
                dsn = _clean_dsn(get_settings().database_url)
                _pool = psycopg2.pool.ThreadedConnectionPool(
                    minconn=1, maxconn=5, dsn=dsn
                )
                logger.info("psycopg2 ThreadedConnectionPool initialized (1-5)")
    return _pool


class SearchService:
    """Semantic search over document chunks using pgvector cosine similarity."""

    def __init__(
        self,
        embedding_svc: EmbeddingService,
        reranker: RerankerService | None = None,
        query_expander: QueryExpansionService | None = None,
    ):
        self._embed = embedding_svc
        self._reranker = reranker
        self._expander = query_expander

    def search(
        self,
        query: str,
        user_id: str,
        limit: int = 20,
        category: str | None = None,
    ) -> list[SearchResultItem]:
        logger.info("Search query=%r  user=%s  limit=%d  category=%s",
                     query, user_id, limit, category)

        # Query expansion for short queries (per D-04)
        search_query = query
        if self._expander and self._expander.should_expand(query):
            search_query = self._expander.expand(query)
            logger.info("Expanded query: %r -> %r", query, search_query)

        query_vector = self._embed.embed_single(search_query)
        logger.info("Embedding generated: dim=%d", len(query_vector))

        # Scan more chunks than final limit so dedup still yields enough docs
        scan_limit = limit * 5

        settings = get_settings()
        params = {
            "query_embedding": str(query_vector),
            "query_text": search_query,
            "user_id": user_id,
            "scan_limit": scan_limit,
            "match_count": limit,
            "category": category,
            "rrf_k": 50,
            "min_similarity": MIN_SIMILARITY,
            "embedding_model": settings.openai_embedding_model,
        }

        pool = _get_pool()
        conn = pool.getconn()
        try:
            with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                # HNSW tuning for better recall on filtered queries
                cur.execute("SET LOCAL hnsw.ef_search = 100;")
                cur.execute("SET LOCAL hnsw.iterative_scan = relaxed_order;")
                cur.execute(SEARCH_SQL, params)
                rows = cur.fetchall()
            conn.commit()
        finally:
            pool.putconn(conn)

        logger.info("Search returned %d rows", len(rows))

        for i, row in enumerate(rows[:3]):
            logger.info("  row[%d] doc=%s rrf=%.4f sim=%.4f title=%s",
                        i, row.get("document_id"),
                        float(row.get("rrf_score", 0)),
                        float(row.get("similarity", 0)),
                        row.get("title"))

        results = [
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
                snippet=(row.get("chunk_content") or "")[:300],
                score=round(float(row.get("rrf_score", 0)), 4),
            )
            for row in rows
        ]

        # Cross-encoder reranking for better ranking accuracy (per D-02)
        if self._reranker and results:
            result_dicts = [
                {**r.model_dump(), "snippet": r.snippet}
                for r in results
            ]
            reranked = self._reranker.rerank(
                query=query,  # Use original query, not expanded
                results=result_dicts,
                content_key="snippet",
            )
            results = [
                SearchResultItem(**{k: v for k, v in d.items() if k != "rerank_score"})
                for d in reranked
            ]
            logger.info("Reranked %d results", len(results))

        return results
