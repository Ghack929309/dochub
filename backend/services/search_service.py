"""
High-performance hybrid search service.

Architecture: Parallel Pipeline with Embedding Cache
=====================================================

Previous design (sequential, 2-4 s):
  1. OpenAI embed_single(query)   ← ~300-800 ms network round-trip
  2. Monolithic SQL (vector + keyword + FULL OUTER JOIN + RRF)  ← ~50-200 ms
  3. Cross-encoder rerank         ← ~30-200 ms

New design (parallel, targets <500 ms):
  1. Check in-memory embedding LRU cache
     • HIT  → query vector available instantly → Phase 2a
     • MISS → fire OpenAI API call in background thread → Phase 2b
  2a. (cache hit)  Start vector SQL + keyword SQL in parallel        → ~max(50, 50) ms
  2b. (cache miss) Start keyword SQL immediately (no embedding needed)
                   Wait for embedding, then start vector SQL
                   Keyword SQL overlaps with the API call             → ~300-800 ms total
  3. Python-side Reciprocal Rank Fusion merge                        → <1 ms
  4. Cross-encoder rerank (top candidates only)                      → ~30 ms

Latency budget:
  Cached:  ~50 ms (parallel SQL) + ~1 ms (merge) + ~30 ms (rerank) ≈ 80-130 ms
  Cold:    ~300-800 ms (embedding, keyword overlaps) + ~50 ms (vector) + ~30 ms (rerank) ≈ 380-900 ms

Key changes vs. previous implementation:
  • Embedding cache eliminates repeat-query API calls entirely
  • Async pipeline unblocks the FastAPI event loop
  • Split SQL lets Postgres use simpler, faster plans per query
  • Parallel I/O overlaps keyword search with embedding fetch
  • Larger connection pool (2-10) supports concurrent search threads
  • Python-side RRF removes the FULL OUTER JOIN + correlated subquery
"""

import asyncio
import logging
import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse

import psycopg2
import psycopg2.extras
import psycopg2.pool

from backend.config import get_settings
from backend.models import SearchResultItem
from backend.services.embedding_service import EmbeddingService
from backend.services.reranking_service import RerankerService

logger = logging.getLogger(__name__)

# ── Tuning constants ─────────────────────────────────────────────────────
MIN_SIMILARITY = 0.3
RRF_K = 50
CACHE_MAX_SIZE = 1024
CACHE_TTL_SECS = 3600  # 1 hour


# ── Query Embedding Cache ────────────────────────────────────────────────

class _EmbeddingCache:
    """Thread-safe LRU cache with TTL for query embeddings.

    Eliminates the dominant latency source (~300-800 ms OpenAI API round-trip)
    for queries the user has already issued.  Normalises on lowercase/stripped
    text so "Tax" and " tax " share a cache slot.

    Memory: each 1 536-dim float32 vector ≈ 12 KiB.
    At max_size=1 024 → ~12 MiB peak, well within any server budget.
    """

    def __init__(self, max_size: int = CACHE_MAX_SIZE, ttl: int = CACHE_TTL_SECS):
        self._cache: OrderedDict[str, tuple[list[float], float]] = OrderedDict()
        self._max_size = max_size
        self._ttl = ttl
        self._lock = threading.Lock()
        self._hits = 0
        self._misses = 0

    @staticmethod
    def _normalize(query: str) -> str:
        return query.strip().lower()

    def get(self, query: str) -> list[float] | None:
        key = self._normalize(query)
        with self._lock:
            entry = self._cache.get(key)
            if entry is None:
                self._misses += 1
                return None
            vector, ts = entry
            if time.monotonic() - ts > self._ttl:
                del self._cache[key]
                self._misses += 1
                return None
            self._cache.move_to_end(key)
            self._hits += 1
            return vector

    def put(self, query: str, vector: list[float]) -> None:
        key = self._normalize(query)
        with self._lock:
            if key in self._cache:
                self._cache.move_to_end(key)
            elif len(self._cache) >= self._max_size:
                self._cache.popitem(last=False)
            self._cache[key] = (vector, time.monotonic())

    @property
    def stats(self) -> dict:
        with self._lock:
            total = self._hits + self._misses
            return {
                "hits": self._hits,
                "misses": self._misses,
                "hit_rate": round(self._hits / total, 3) if total else 0.0,
                "size": len(self._cache),
            }


_embedding_cache = _EmbeddingCache()


# ── SQL Queries (split for parallel execution) ──────────────────────────

VECTOR_SEARCH_SQL = """
    WITH sem_chunks AS (
        SELECT
            c.document_id,
            c.content                                   AS chunk_content,
            c.embedding <=> %(query_embedding)s::vector AS distance
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE d.user_id  = %(user_id)s
          AND d.status   = 'READY'
          AND c.embedding IS NOT NULL
          AND c.embedding_model = %(embedding_model)s
          AND (%(category)s IS NULL OR d.category = %(category)s)
        ORDER BY c.embedding <=> %(query_embedding)s::vector ASC
        LIMIT %(scan_limit)s
    )
    SELECT DISTINCT ON (sc.document_id)
        sc.document_id,
        d.title,
        d.filename,
        d.category,
        d.summary,
        d.tags,
        d.created_at,
        sc.chunk_content,
        1.0 - sc.distance AS similarity
    FROM sem_chunks sc
    JOIN documents d ON d.id = sc.document_id
    ORDER BY sc.document_id, sc.distance;
"""

KEYWORD_SEARCH_SQL = """
    SELECT
        d.id AS document_id,
        d.title,
        d.filename,
        d.category,
        d.summary,
        d.tags,
        d.created_at,
        ts_rank_cd(d.search_vector,
            websearch_to_tsquery('english', %(query_text)s)) AS kw_score
    FROM documents d
    WHERE d.user_id  = %(user_id)s
      AND d.status   = 'READY'
      AND d.search_vector @@ websearch_to_tsquery('english', %(query_text)s)
      AND (%(category)s IS NULL OR d.category = %(category)s)
    ORDER BY kw_score DESC
    LIMIT %(kw_limit)s;
"""


# ── Connection Pool ──────────────────────────────────────────────────────

def _clean_dsn(dsn: str) -> str:
    """Strip Supabase-specific query params that psycopg2 doesn't understand."""
    parsed = urlparse(dsn)
    qs = parse_qs(parsed.query)
    qs.pop("pgbouncer", None)
    return urlunparse(parsed._replace(query=urlencode(qs, doseq=True)))


_pool_lock = threading.Lock()
_pool: psycopg2.pool.ThreadedConnectionPool | None = None


def _get_pool() -> psycopg2.pool.ThreadedConnectionPool:
    """Lazy-init connection pool (2-10 connections).

    Sized for parallel search queries: each search uses up to 2 connections
    concurrently (vector + keyword), so 10 supports ~5 concurrent searches.
    """
    global _pool
    if _pool is None:
        with _pool_lock:
            if _pool is None:
                dsn = _clean_dsn(get_settings().database_url)
                _pool = psycopg2.pool.ThreadedConnectionPool(
                    minconn=2, maxconn=10, dsn=dsn,
                )
                logger.info("psycopg2 pool initialised (2-10 connections)")
    return _pool


# Dedicated thread pool for search I/O (embedding API + DB queries)
_executor = ThreadPoolExecutor(max_workers=6, thread_name_prefix="search")


# ── Search Service ───────────────────────────────────────────────────────

class SearchService:
    """High-performance hybrid search with parallel execution and caching."""

    def __init__(
        self,
        embedding_svc: EmbeddingService,
        reranker: RerankerService | None = None,
    ):
        self._embed = embedding_svc
        self._reranker = reranker

    # ── public async entry point ─────────────────────────────────────────

    async def search(
        self,
        query: str,
        user_id: str,
        limit: int = 20,
        category: str | None = None,
    ) -> list[SearchResultItem]:
        t_start = time.perf_counter()
        logger.info("search start query=%r user=%s limit=%d cat=%s",
                     query, user_id, limit, category)

        settings = get_settings()
        loop = asyncio.get_running_loop()

        # ── Phase 1: Start keyword search immediately (no embedding needed)
        kw_future = loop.run_in_executor(
            _executor, self._keyword_search, query, user_id, limit, category,
        )

        # ── Phase 2: Get query embedding (cache hit or OpenAI API)
        t_embed = time.perf_counter()
        cached_vector = _embedding_cache.get(query)
        if cached_vector is not None:
            query_vector = cached_vector
            embed_source = "cache"
        else:
            query_vector = await loop.run_in_executor(
                _executor, self._embed.embed_single, query,
            )
            _embedding_cache.put(query, query_vector)
            embed_source = "api"
        embed_ms = (time.perf_counter() - t_embed) * 1000
        logger.info("embedding src=%s dim=%d %.1fms cache=%s",
                     embed_source, len(query_vector), embed_ms,
                     _embedding_cache.stats)

        # ── Phase 3: Start vector search (needs embedding)
        vec_future = loop.run_in_executor(
            _executor,
            self._vector_search,
            query_vector, user_id, limit, category,
            settings.openai_embedding_model,
        )

        # ── Phase 4: Await both DB results
        keyword_rows, vector_rows = await asyncio.gather(kw_future, vec_future)

        # ── Phase 5: RRF merge in Python (<1 ms)
        t_merge = time.perf_counter()
        merged = self._rrf_merge(vector_rows, keyword_rows, limit)
        merge_ms = (time.perf_counter() - t_merge) * 1000
        logger.info("rrf_merge: %d vec + %d kw → %d merged (%.2fms)",
                     len(vector_rows), len(keyword_rows), len(merged), merge_ms)

        # ── Phase 6: Build result items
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
                snippet=(row.get("chunk_content") or row.get("summary") or "")[:300],
                score=round(float(row.get("rrf_score", 0)), 4),
            )
            for row in merged
        ]

        # ── Phase 7: Cross-encoder rerank (offloaded to thread)
        if self._reranker and results:
            results = await loop.run_in_executor(
                _executor, self._do_rerank, query, results,
            )

        total_ms = (time.perf_counter() - t_start) * 1000
        logger.info("search done query=%r results=%d total=%.0fms "
                     "(embed=%.0fms merge=%.1fms)",
                     query, len(results), total_ms, embed_ms, merge_ms)

        return results

    # ── private: vector search ───────────────────────────────────────────

    def _vector_search(
        self,
        query_vector: list[float],
        user_id: str,
        limit: int,
        category: str | None,
        embedding_model: str,
    ) -> list[dict]:
        t = time.perf_counter()
        scan_limit = limit * 5
        params = {
            "query_embedding": str(query_vector),
            "user_id": user_id,
            "scan_limit": scan_limit,
            "category": category,
            "embedding_model": embedding_model,
        }
        pool = _get_pool()
        conn = pool.getconn()
        try:
            with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                cur.execute("SET LOCAL hnsw.ef_search = 100;")
                cur.execute("SET LOCAL hnsw.iterative_scan = relaxed_order;")
                cur.execute(VECTOR_SEARCH_SQL, params)
                rows = cur.fetchall()
            conn.commit()
        finally:
            pool.putconn(conn)
        ms = (time.perf_counter() - t) * 1000
        logger.info("vector_search: %d rows %.1fms", len(rows), ms)
        return rows

    # ── private: keyword search ──────────────────────────────────────────

    def _keyword_search(
        self,
        query: str,
        user_id: str,
        limit: int,
        category: str | None,
    ) -> list[dict]:
        t = time.perf_counter()
        params = {
            "query_text": query,
            "user_id": user_id,
            "category": category,
            "kw_limit": limit * 2,
        }
        pool = _get_pool()
        conn = pool.getconn()
        try:
            with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                cur.execute(KEYWORD_SEARCH_SQL, params)
                rows = cur.fetchall()
            conn.commit()
        finally:
            pool.putconn(conn)
        ms = (time.perf_counter() - t) * 1000
        logger.info("keyword_search: %d rows %.1fms", len(rows), ms)
        return rows

    # ── private: RRF merge ───────────────────────────────────────────────

    @staticmethod
    def _rrf_merge(
        vector_rows: list[dict],
        keyword_rows: list[dict],
        limit: int,
        rrf_k: int = RRF_K,
    ) -> list[dict]:
        """Reciprocal Rank Fusion of vector and keyword results.

        Preserves the same filtering behaviour as the previous SQL approach:
        a result is kept if its cosine similarity >= MIN_SIMILARITY OR it
        appeared in the keyword results.
        """
        doc_scores: dict[str, float] = {}
        doc_data: dict[str, dict] = {}

        # Vector results ranked by similarity (highest first)
        sorted_vec = sorted(
            vector_rows,
            key=lambda r: float(r.get("similarity", 0)),
            reverse=True,
        )
        for rank, row in enumerate(sorted_vec, 1):
            doc_id = str(row["document_id"])
            doc_scores[doc_id] = 1.0 / (rrf_k + rank)
            doc_data[doc_id] = dict(row)

        # Keyword results (already ordered by kw_score from SQL)
        kw_doc_ids: set[str] = set()
        for rank, row in enumerate(keyword_rows, 1):
            doc_id = str(row["document_id"])
            kw_doc_ids.add(doc_id)
            doc_scores[doc_id] = doc_scores.get(doc_id, 0) + 1.0 / (rrf_k + rank)
            if doc_id not in doc_data:
                doc_data[doc_id] = dict(row)

        # Apply MIN_SIMILARITY filter (keep keyword matches regardless)
        filtered: list[tuple[str, float]] = []
        for doc_id, score in doc_scores.items():
            sim = float(doc_data[doc_id].get("similarity", 0))
            if sim >= MIN_SIMILARITY or doc_id in kw_doc_ids:
                doc_data[doc_id]["rrf_score"] = score
                filtered.append((doc_id, score))

        filtered.sort(key=lambda x: x[1], reverse=True)
        return [doc_data[doc_id] for doc_id, _ in filtered[:limit]]

    # ── private: reranking ───────────────────────────────────────────────

    def _do_rerank(
        self, query: str, results: list[SearchResultItem],
    ) -> list[SearchResultItem]:
        result_dicts = [
            {**r.model_dump(), "snippet": r.snippet}
            for r in results
        ]
        reranked = self._reranker.rerank(
            query=query,
            results=result_dicts,
            content_key="snippet",
        )
        return [
            SearchResultItem(**{k: v for k, v in d.items() if k != "rerank_score"})
            for d in reranked
        ]
