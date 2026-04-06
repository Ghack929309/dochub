import logging
import threading
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse

import psycopg2
import psycopg2.extras
import psycopg2.pool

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
    WITH semantic AS (
        SELECT
            c.document_id,
            c.content                                       AS chunk_content,
            c.embedding <=> %(query_embedding)s::vector     AS distance,
            ROW_NUMBER() OVER (
                PARTITION BY c.document_id
                ORDER BY c.embedding <=> %(query_embedding)s::vector ASC
            ) AS chunk_rank,
            ROW_NUMBER() OVER (
                ORDER BY c.embedding <=> %(query_embedding)s::vector ASC
            ) AS sem_rank
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE d.user_id  = %(user_id)s
          AND d.status    = 'READY'
          AND c.embedding IS NOT NULL
          AND (%(category)s IS NULL OR d.category = %(category)s)
        ORDER BY c.embedding <=> %(query_embedding)s::vector ASC
        LIMIT %(scan_limit)s
    ),
    keyword AS (
        SELECT
            c.document_id,
            c.content                                       AS chunk_content,
            ts_rank_cd(
                to_tsvector('english', c.content),
                websearch_to_tsquery('english', %(query_text)s)
            )                                               AS kw_score,
            ROW_NUMBER() OVER (
                PARTITION BY c.document_id
                ORDER BY ts_rank_cd(
                    to_tsvector('english', c.content),
                    websearch_to_tsquery('english', %(query_text)s)
                ) DESC
            ) AS chunk_rank,
            ROW_NUMBER() OVER (
                ORDER BY ts_rank_cd(
                    to_tsvector('english', c.content),
                    websearch_to_tsquery('english', %(query_text)s)
                ) DESC
            ) AS kw_rank
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE d.user_id  = %(user_id)s
          AND d.status    = 'READY'
          AND (%(category)s IS NULL OR d.category = %(category)s)
          AND to_tsvector('english', c.content) @@
              websearch_to_tsquery('english', %(query_text)s)
        ORDER BY kw_score DESC
        LIMIT %(scan_limit)s
    ),
    sem_best AS (
        SELECT * FROM semantic WHERE chunk_rank = 1
    ),
    kw_best AS (
        SELECT * FROM keyword WHERE chunk_rank = 1
    ),
    combined AS (
        SELECT
            COALESCE(s.document_id, k.document_id) AS document_id,
            COALESCE(s.chunk_content, k.chunk_content) AS chunk_content,
            s.distance,
            -- RRF fusion: semantic + keyword + document metadata
            COALESCE(1.0  / (50 + s.sem_rank), 0.0)   AS rrf_sem,
            COALESCE(0.75 / (50 + k.kw_rank),  0.0)   AS rrf_kw
        FROM sem_best s
        FULL OUTER JOIN kw_best k ON s.document_id = k.document_id
    )
    SELECT
        c.document_id,
        d.title,
        d.filename,
        d.category,
        d.summary,
        d.tags,
        d.created_at,
        c.chunk_content,
        -- Final RRF score with document metadata boost
        c.rrf_sem + c.rrf_kw
          + COALESCE(
              0.5 / (50 + ROW_NUMBER() OVER (
                  ORDER BY ts_rank_cd(d.search_vector,
                      websearch_to_tsquery('english', %(query_text)s)) DESC
              )),
              0.0
            ) * CASE
                WHEN d.search_vector @@ websearch_to_tsquery('english', %(query_text)s)
                THEN 1 ELSE 0
              END                                       AS rrf_score,
        CASE WHEN c.distance IS NOT NULL
             THEN 1.0 - c.distance
             ELSE 0.0 END                               AS similarity
    FROM combined c
    JOIN documents d ON d.id = c.document_id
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

    def __init__(self, embedding_svc: EmbeddingService):
        self._embed = embedding_svc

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

        # Scan more chunks than final limit so dedup still yields enough docs
        scan_limit = limit * 5

        params = {
            "query_embedding": str(query_vector),
            "query_text": query,
            "user_id": user_id,
            "scan_limit": scan_limit,
            "match_count": limit,
            "category": category,
        }

        pool = _get_pool()
        conn = pool.getconn()
        try:
            conn.autocommit = False
            with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                # Tune HNSW for better recall (SET LOCAL scoped to this txn)
                cur.execute("SET LOCAL hnsw.ef_search = 100;")
                cur.execute(SEARCH_SQL, params)
                rows = cur.fetchall()
            conn.commit()
        finally:
            conn.autocommit = True
            pool.putconn(conn)

        logger.info("Search returned %d rows", len(rows))

        for i, row in enumerate(rows[:3]):
            logger.info("  row[%d] doc=%s rrf=%.4f sim=%.4f title=%s",
                        i, row.get("document_id"),
                        float(row.get("rrf_score", 0)),
                        float(row.get("similarity", 0)),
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
                score=round(float(row.get("rrf_score", 0)), 4),
            )
            for row in rows
        ]
