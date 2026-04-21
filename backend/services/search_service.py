"""
High-performance hybrid search service.

Architecture: Parallel Pipeline with Embedding Cache + Lifespan-Scheduled Warm-up
===============================================================================

Latency budget (after warm-up):
  Cached embedding:
    ~50ms (parallel SQL) + <1ms (merge) + ~30ms (rerank) ≈ 80-130ms
  Cold embedding:
    ~200-500ms (OpenAI async embed — keyword SQL overlaps)
    + ~50ms (vector SQL) + ~30ms (rerank) ≈ 280-580ms

Key optimisations:
  • psycopg 3 AsyncConnectionPool — true async DB I/O, no thread-pool overhead
  • pgvector types registered per-connection via pool configure callback
  • AsyncOpenAI client  — native HTTP/2, persistent TLS, no thread-pool overhead
  • Cross-encoder warm-up scheduled in app lifespan — avoids import-time work and first-request spike
  • Startup OpenAI warm-up  — TLS handshake amortised before first real query
  • Merged SET LOCAL into one execute — saves one DB round-trip per vector search
  • hnsw.ef_search lowered 100→48 — faster scan, still excellent recall
  • tiktoken skipped for short queries — saves ~5-10ms per call
  • Fuzzy fallback via pg_trgm when keyword search returns zero results
  • Fire-and-forget search analytics — zero added latency
"""

from __future__ import annotations

import asyncio
import logging
import math
import re
import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse

import psycopg
from psycopg_pool import AsyncConnectionPool
from pgvector.psycopg import register_vector_async

from backend.config import get_settings
from backend.models import SearchResultItem
from backend.services.embedding_service import EmbeddingService
from backend.services.query_expansion_service import QueryUnderstandingService
from backend.services.reranking_service import RerankerService

logger = logging.getLogger(__name__)

# ── Tuning constants ─────────────────────────────────────────────────────
MIN_SIMILARITY = 0.3
FUZZY_SIMILARITY_THRESHOLD = 0.3
RRF_K = 50
CACHE_MAX_SIZE = 1024
CACHE_TTL_SECS = 3600  # 1 hour
RESULT_CACHE_MAX_SIZE = 256
RESULT_CACHE_TTL_SECS = 120  # 2 minutes — short enough to reflect doc changes
HNSW_EF_SEARCH = 48  # 48 is fast on CPU-only VPS; recall stays excellent for personal-scale corpora


# ── Identifier extraction (regex) ────────────────────────────────────────
# Compiled patterns to detect literal identifiers embedded in natural-
# language queries.  Ordered by specificity (most specific first).
_IDENTIFIER_PATTERNS: list[re.Pattern[str]] = [
    # Dash-separated codes: INV-2024-001, ABC-123, A1-B2-C3
    re.compile(r"\b[A-Z0-9]{2,}-[A-Z0-9]{2,}(?:-[A-Z0-9]{2,})*\b", re.IGNORECASE),
    # Phone numbers: 514-555-1234, (514)555.1234, 514.555.1234
    re.compile(r"\b\d{3}[-.)]\d{3}[-.)]\d{4}\b"),
    # Email addresses
    re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
    # Alphanumeric codes: PP46, RR123456, C1234, T4A (letter(s) + digits + optional letters)
    re.compile(r"\b[A-Z]{1,5}\d[A-Z0-9]*\b", re.IGNORECASE),
    # Codes starting with digits then letters: 4T1, 2FA
    re.compile(r"\b\d{1,5}[A-Z][A-Z0-9]*\b", re.IGNORECASE),
]


def _extract_identifiers(query: str) -> list[str]:
    """Extract literal identifiers from a natural-language query.

    Returns a list of candidate identifier strings found via regex,
    ordered by pattern specificity.  Returns [] if none found.
    """
    seen: set[str] = set()
    results: list[str] = []
    for pattern in _IDENTIFIER_PATTERNS:
        for match in pattern.finditer(query):
            token = match.group()
            upper = token.upper()
            # Skip very common English words that look like identifiers
            if upper in {
                "THE",
                "AND",
                "FOR",
                "ALL",
                "HAS",
                "NOT",
                "BUT",
                "ARE",
                "WAS",
                "CAN",
                "DID",
                "HIS",
                "HER",
                "ITS",
                "LET",
                "MAY",
                "OUR",
                "SAY",
                "SHE",
                "TOO",
                "USE",
                "HIM",
                "HOW",
                "MAN",
                "NEW",
                "NOW",
                "OLD",
                "SEE",
                "WAY",
                "WHO",
                "BOY",
                "DAY",
                "GET",
                "GOT",
                "HAD",
                "HIT",
                "PUT",
                "RAN",
                "RUN",
                "SET",
                "TRY",
                "TWO",
                "YET",
            }:
                continue
            if len(token) < 2:
                continue
            if upper not in seen:
                seen.add(upper)
                results.append(token)
    return results


def _resolve_content_query(query: str) -> str | None:
    """Return a content-search query string for *query*, or ``None``.

    Resolution order:
    1. Regex identifier extraction (``_extract_identifiers``) — returns the
       first match for patterns like invoice numbers, emails, or document IDs.
    2. Backward-compat fallback — if the query is ≤20 characters and contains
       no spaces (i.e. a bare token such as "INV-99" or "receipt"), the raw
       stripped query is returned as-is.
    3. ``None`` — for natural-language queries with spaces or queries shorter
       than 2 characters that would never produce useful ILIKE results.
    """
    stripped = query.strip()
    if len(stripped) < 2:
        return None
    identifiers = _extract_identifiers(stripped)
    if identifiers:
        return identifiers[0]
    if len(stripped) <= 20 and " " not in stripped:
        return stripped
    return None


# ── Query Embedding Cache ────────────────────────────────────────────────


class _EmbeddingCache:
    """Thread-safe LRU cache with TTL for query embeddings.

    Eliminates the dominant latency source (~300-800 ms OpenAI API round-trip)
    for queries the user has already issued.  Normalises on lowercase/stripped
    text so "Tax" and " tax " share a cache slot.

    Memory: each 1536-dim float32 vector ≈ 12 KiB.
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


# ── Search Result Cache ──────────────────────────────────────────────────


class _SearchResultCache:
    """Thread-safe LRU cache with TTL for fully-resolved search results.

    Keyed on (user_id, normalized_query, category) so repeated identical
    stream requests return instantly without re-running the pipeline.
    TTL is kept short (120 s) to ensure freshness after document ingestion.
    """

    def __init__(
        self,
        max_size: int = RESULT_CACHE_MAX_SIZE,
        ttl: int = RESULT_CACHE_TTL_SECS,
    ):
        self._cache: OrderedDict[str, tuple[list[dict], float]] = OrderedDict()
        self._max_size = max_size
        self._ttl = ttl
        self._lock = threading.Lock()
        self._hits = 0
        self._misses = 0

    @staticmethod
    def _key(user_id: str, query: str, category: str | None) -> str:
        norm = query.strip().lower()
        return f"{user_id}:{norm}:{category or ''}"

    def get(self, user_id: str, query: str, category: str | None) -> list[dict] | None:
        key = self._key(user_id, query, category)
        with self._lock:
            entry = self._cache.get(key)
            if entry is None:
                self._misses += 1
                return None
            results, ts = entry
            if time.monotonic() - ts > self._ttl:
                del self._cache[key]
                self._misses += 1
                return None
            self._cache.move_to_end(key)
            self._hits += 1
            return results

    def put(
        self, user_id: str, query: str, category: str | None, results: list[dict]
    ) -> None:
        key = self._key(user_id, query, category)
        with self._lock:
            if key in self._cache:
                self._cache.move_to_end(key)
            elif len(self._cache) >= self._max_size:
                self._cache.popitem(last=False)
            self._cache[key] = (results, time.monotonic())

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


_result_cache = _SearchResultCache()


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
          AND (%(category)s::text IS NULL OR d.category = %(category)s)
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

# Combined SET LOCAL statement — a single round-trip instead of two.
_HNSW_SET_LOCAL = (
    f"SET LOCAL hnsw.ef_search = {HNSW_EF_SEARCH};"
    " SET LOCAL hnsw.iterative_scan = relaxed_order;"
)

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
      AND (%(category)s::text IS NULL OR d.category = %(category)s)
    ORDER BY kw_score DESC
    LIMIT %(kw_limit)s;
"""

FUZZY_SEARCH_SQL = """
    SELECT
        d.id AS document_id,
        d.title,
        d.filename,
        d.category,
        d.summary,
        d.tags,
        d.created_at,
        GREATEST(
            similarity(d.title, %(query_text)s),
            similarity(array_to_string(d.tags, ' '), %(query_text)s)
        ) AS fuzzy_score
    FROM documents d
    WHERE d.user_id  = %(user_id)s
      AND d.status   = 'READY'
      AND (%(category)s::text IS NULL OR d.category = %(category)s)
      AND (
          d.title %% %(query_text)s
          OR array_to_string(d.tags, ' ') %% %(query_text)s
      )
    ORDER BY fuzzy_score DESC
    LIMIT %(fuzzy_limit)s;
"""

CONTENT_SEARCH_SQL = """
    SELECT DISTINCT ON (d.id)
        d.id AS document_id,
        d.title,
        d.filename,
        d.category,
        d.summary,
        d.tags,
        d.created_at,
        c.content AS chunk_content,
        1.0 AS content_score
    FROM document_chunks c
    JOIN documents d ON d.id = c.document_id
    WHERE d.user_id  = %(user_id)s
      AND d.status   = 'READY'
      AND c.content ILIKE '%%' || %(query_text)s || '%%'
      AND (%(category)s::text IS NULL OR d.category = %(category)s)
    ORDER BY d.id, length(c.content) ASC
    LIMIT %(content_limit)s;
"""

ANALYTICS_INSERT_SQL = """
    INSERT INTO search_analytics
        (user_id, query, result_count, latency_ms,
         top_result_id, top_result_score, category_filter, embedding_source)
    VALUES
        (%(user_id)s, %(query)s, %(result_count)s, %(latency_ms)s,
         %(top_result_id)s, %(top_result_score)s, %(category_filter)s, %(embedding_source)s);
"""


# ── Async Connection Pool (psycopg 3) ───────────────────────────────────


def _clean_dsn(dsn: str) -> str:
    """Strip Supabase-specific query params that psycopg doesn't understand."""
    parsed = urlparse(dsn)
    qs = parse_qs(parsed.query)
    qs.pop("pgbouncer", None)
    return urlunparse(parsed._replace(query=urlencode(qs, doseq=True)))


_pool: AsyncConnectionPool | None = None


async def _configure_connection(conn: psycopg.AsyncConnection) -> None:
    """Called by the pool for every new connection — register pgvector types
    and set dict_row as the default row factory (replaces RealDictCursor)."""
    await register_vector_async(conn)
    from psycopg.rows import dict_row as _dict_row

    conn.row_factory = _dict_row


async def init_pool() -> None:
    """Create and open the async connection pool.  Call once from app lifespan."""
    global _pool
    if _pool is not None:
        return
    dsn = _clean_dsn(get_settings().database_url)
    _pool = AsyncConnectionPool(
        conninfo=dsn,
        min_size=1,
        max_size=4,
        configure=_configure_connection,
        open=False,
    )
    await _pool.open(wait=True, timeout=10.0)
    logger.info("psycopg3 AsyncConnectionPool opened (2-10 connections)")


async def close_pool() -> None:
    """Close the pool gracefully.  Call once from app lifespan shutdown."""
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None
        logger.info("psycopg3 AsyncConnectionPool closed")


def _get_pool() -> AsyncConnectionPool:
    """Return the pool, raising if not yet initialised."""
    if _pool is None:
        raise RuntimeError(
            "Search connection pool not initialised — "
            "call init_pool() from app lifespan before serving requests."
        )
    return _pool


# Dedicated thread pool kept only for the CPU-bound reranker.
_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="search")


# ── Search Service ───────────────────────────────────────────────────────


class SearchService:
    """High-performance hybrid search with parallel execution and caching."""

    def __init__(
        self,
        embedding_svc: EmbeddingService,
        reranker: RerankerService | None = None,
        query_understanding: QueryUnderstandingService | None = None,
    ):
        self._embed = embedding_svc
        self._reranker = reranker
        self._query_understand = query_understanding

    # ── public async entry point ─────────────────────────────────────────

    async def search(
        self,
        query: str,
        user_id: str,
        limit: int = 20,
        category: str | None = None,
    ) -> list[SearchResultItem]:
        t_start = time.perf_counter()
        logger.info(
            "search start query=%r user=%s limit=%d cat=%s",
            query,
            user_id,
            limit,
            category,
        )

        settings = get_settings()
        loop = asyncio.get_running_loop()

        # ── Phase 0: Query understanding + embedding in parallel ─────────
        # Query understanding translates, expands abbreviations, and enriches
        # the query for keyword search.  The embedding uses the English
        # translation.  Both are async OpenAI calls that run concurrently.
        normalized_query = _EmbeddingCache._normalize(query)
        t_embed = time.perf_counter()
        cached_vector = _embedding_cache.get(normalized_query)

        # Build the set of concurrent tasks for Phase 0
        understand_task = None
        if self._query_understand:
            understand_task = asyncio.create_task(
                self._query_understand.understand(query)
            )

        if cached_vector is not None:
            query_vector = cached_vector
            embed_source = "cache"
        else:
            query_vector = await self._embed.embed_single_async(normalized_query)
            _embedding_cache.put(normalized_query, query_vector)
            embed_source = "api"
        embed_ms = (time.perf_counter() - t_embed) * 1000
        logger.info(
            "embedding src=%s dim=%d %.1fms cache=%s",
            embed_source,
            len(query_vector),
            embed_ms,
            _embedding_cache.stats,
        )

        # ── Phase 1: Fire independent DB queries immediately ─────────────
        # Vector search only needs the embedding (ready now) — don't wait
        # for query understanding which can take 300-800ms.
        vec_task = asyncio.create_task(
            self._vector_search(
                query_vector,
                user_id,
                limit,
                category,
                settings.openai_embedding_model,
            ),
        )

        # Content search: try regex identifier extraction first, then
        # fall back to the raw query for short single-token queries (backward compat).
        # Queries WITH spaces (e.g. "Receipts over $500") are natural language —
        # ILIKE with the full phrase would never match anything useful.
        content_task = None
        content_query = _resolve_content_query(query)
        if content_query:
            logger.info(
                "content query resolved: %r from query %r", content_query, query.strip()
            )
            content_task = asyncio.create_task(
                self._content_search(content_query, user_id, limit, category),
            )

        # ── Phase 2: Resolve query understanding, then fire keyword search ─
        if understand_task is not None:
            understood = await understand_task
            kw_query = understood.search_query
            logger.info(
                "query_understand result: lang=%s  kw_query=%r",
                understood.detected_language,
                kw_query,
            )
        else:
            kw_query = query

        kw_task = asyncio.create_task(
            self._keyword_search(kw_query, user_id, limit, category),
        )

        # ── Phase 3: Await remaining DB results ──────────────────────────
        keyword_rows, vector_rows = await asyncio.gather(kw_task, vec_task)
        content_rows: list[dict] = []
        if content_task is not None:
            try:
                content_rows = await asyncio.wait_for(content_task, timeout=2.0)
            except asyncio.TimeoutError:
                logger.warning("content_search timed out (2s) — skipping")
                content_task.cancel()
            if content_rows:
                logger.info("content_search returned %d rows", len(content_rows))

        # Merge content-search hits into keyword results (exact match = strong signal)
        if content_rows:
            existing_ids = {str(r["document_id"]) for r in keyword_rows}
            for row in content_rows:
                if str(row["document_id"]) not in existing_ids:
                    keyword_rows.append(row)
                    existing_ids.add(str(row["document_id"]))

        # ── Phase 4: Fuzzy fallback if keyword + content returned nothing ─
        if not keyword_rows:
            logger.info("keyword_search returned 0 rows — trying fuzzy fallback")
            keyword_rows = await self._fuzzy_search(kw_query, user_id, limit, category)
            if keyword_rows:
                logger.info("fuzzy_search fallback returned %d rows", len(keyword_rows))

        # ── Phase 5: RRF merge in Python (<1 ms)
        t_merge = time.perf_counter()
        merged = self._rrf_merge(vector_rows, keyword_rows, limit)
        merge_ms = (time.perf_counter() - t_merge) * 1000
        logger.info(
            "rrf_merge: %d vec + %d kw → %d merged (%.2fms)",
            len(vector_rows),
            len(keyword_rows),
            len(merged),
            merge_ms,
        )

        # ── Phase 6: Build result payloads with raw retrieval signals
        result_rows = [self._build_result_row(row) for row in merged]

        # ── Phase 7: Cross-encoder rerank (offloaded to thread — CPU-bound)
        if self._reranker and result_rows:
            result_rows = await loop.run_in_executor(
                _executor,
                self._do_rerank,
                query,
                result_rows,
            )

        result_rows = self._apply_confidence_scores(result_rows)

        results = [
            SearchResultItem(
                document_id=row["document_id"],
                title=row["title"],
                filename=row["filename"],
                category=row["category"],
                summary=row["summary"],
                tags=row["tags"],
                created_at=row["created_at"],
                snippet=row["snippet"],
                score=row["score"],
            )
            for row in result_rows
        ]

        total_ms = (time.perf_counter() - t_start) * 1000
        logger.info(
            "search done query=%r results=%d total=%.0fms (embed=%.0fms merge=%.1fms)",
            query,
            len(results),
            total_ms,
            embed_ms,
            merge_ms,
        )

        # ── Fire-and-forget analytics insert ─────────────────────────────
        asyncio.create_task(
            self._record_analytics(
                user_id=user_id,
                query=query,
                result_count=len(results),
                latency_ms=int(total_ms),
                top_result=results[0] if results else None,
                category_filter=category,
                embedding_source=embed_source,
            )
        )

        # ── Populate result cache for stream reuse ───────────────────────
        result_dicts = [
            {
                "document_id": r.document_id,
                "title": r.title,
                "filename": r.filename,
                "category": r.category,
                "summary": r.summary,
                "tags": r.tags,
                "created_at": r.created_at,
                "snippet": r.snippet,
                "score": r.score,
            }
            for r in results
        ]
        _result_cache.put(user_id, query, category, result_dicts)

        return results

    # ── public async streaming entry point ───────────────────────────────

    async def search_stream(
        self,
        query: str,
        user_id: str,
        limit: int = 20,
        category: str | None = None,
    ):
        """Async generator that yields search phases as dicts.

        Phase 0 ("cached"):   full results served from cache (~0ms).
        Phase 0 ("searching"): heartbeat so the client knows work started.
        Phase 1 ("content"):  content-search results only (fast, ~30-50ms).
                              Only emitted when identifiers are found in the query.
        Phase 2 ("final"):    full merged + reranked results.
        Phase 3 ("done"):     signals the stream is complete.
        """
        t_start = time.perf_counter()
        logger.info(
            "search_stream start query=%r user=%s limit=%d cat=%s",
            query,
            user_id,
            limit,
            category,
        )

        # ── Fast path: result cache hit → yield immediately ──────────────
        cached_results = _result_cache.get(user_id, query, category)
        if cached_results is not None:
            total_ms = (time.perf_counter() - t_start) * 1000
            logger.info(
                "stream: result cache HIT — returning %d results in %.1fms",
                len(cached_results),
                total_ms,
            )
            yield {
                "phase": "final",
                "results": cached_results[:limit],
                "total": len(cached_results[:limit]),
                "cached": True,
            }
            yield {"phase": "done"}
            # Fire-and-forget analytics for cached hit
            asyncio.create_task(
                self._record_analytics(
                    user_id=user_id,
                    query=query,
                    result_count=len(cached_results[:limit]),
                    latency_ms=int(total_ms),
                    top_result=SearchResultItem(**cached_results[0])
                    if cached_results
                    else None,
                    category_filter=category,
                    embedding_source="result_cache",
                )
            )
            return

        # ── Cache miss: emit heartbeat so client knows work started ──────
        yield {"phase": "searching"}

        settings = get_settings()
        loop = asyncio.get_running_loop()

        # ── Embedding + understanding in parallel ────────────────────────
        normalized_query = _EmbeddingCache._normalize(query)
        cached_vector = _embedding_cache.get(normalized_query)

        vec_task: asyncio.Task | None = None
        content_task: asyncio.Task | None = None
        kw_task: asyncio.Task | None = None
        understand_task: asyncio.Task | None = None
        try:
            if self._query_understand:
                understand_task = asyncio.create_task(
                    self._query_understand.understand(query)
                )

            if cached_vector is not None:
                query_vector = cached_vector
                embed_source = "cache"
            else:
                query_vector = await self._embed.embed_single_async(normalized_query)
                _embedding_cache.put(normalized_query, query_vector)
                embed_source = "api"

            # ── Fire all DB searches ─────────────────────────────────────────
            vec_task = asyncio.create_task(
                self._vector_search(
                    query_vector,
                    user_id,
                    limit,
                    category,
                    settings.openai_embedding_model,
                ),
            )

            # Content search with identifier extraction
            content_query = _resolve_content_query(query)
            if content_query:
                content_task = asyncio.create_task(
                    self._content_search(content_query, user_id, limit, category),
                )

            # ── Phase 1: Yield content results fast (if any) ────────────────
            if content_task is not None:
                try:
                    content_rows = await asyncio.wait_for(content_task, timeout=2.0)
                except asyncio.TimeoutError:
                    logger.warning("stream: content_search timed out (2s)")
                    content_task.cancel()
                    content_rows = []

                if content_rows:
                    # Build lightweight result payloads for early display
                    early_rows = [self._build_result_row(r) for r in content_rows[:limit]]
                    # Apply basic confidence (no reranking yet)
                    early_rows = self._apply_confidence_scores(early_rows)
                    early_results = [
                        {
                            "document_id": r["document_id"],
                            "title": r["title"],
                            "filename": r["filename"],
                            "category": r["category"],
                            "summary": r["summary"],
                            "tags": r["tags"],
                            "created_at": r["created_at"],
                            "snippet": r["snippet"],
                            "score": r["score"],
                        }
                        for r in early_rows
                    ]
                    yield {
                        "phase": "content",
                        "results": early_results,
                        "total": len(early_results),
                    }
                    logger.info(
                        "stream: yielded %d content results at %.0fms",
                        len(early_results),
                        (time.perf_counter() - t_start) * 1000,
                    )
            else:
                content_rows = []

            # ── Resolve understanding + keyword search ───────────────────────
            if understand_task is not None:
                understood = await understand_task
                kw_query = understood.search_query
            else:
                kw_query = query

            kw_task = asyncio.create_task(
                self._keyword_search(kw_query, user_id, limit, category),
            )

            keyword_rows, vector_rows = await asyncio.gather(kw_task, vec_task)

            # Merge content-search hits into keyword results
            if content_rows:
                existing_ids = {str(r["document_id"]) for r in keyword_rows}
                for row in content_rows:
                    if str(row["document_id"]) not in existing_ids:
                        keyword_rows.append(row)
                        existing_ids.add(str(row["document_id"]))

            # Fuzzy fallback
            if not keyword_rows:
                keyword_rows = await self._fuzzy_search(kw_query, user_id, limit, category)

            # ── Phase 2: Full merge + rerank → yield final results ───────────
            merged = self._rrf_merge(vector_rows, keyword_rows, limit)
            result_rows = [self._build_result_row(row) for row in merged]

            if self._reranker and result_rows:
                result_rows = await loop.run_in_executor(
                    _executor,
                    self._do_rerank,
                    query,
                    result_rows,
                )

            result_rows = self._apply_confidence_scores(result_rows)

            final_results = [
                {
                    "document_id": r["document_id"],
                    "title": r["title"],
                    "filename": r["filename"],
                    "category": r["category"],
                    "summary": r["summary"],
                    "tags": r["tags"],
                    "created_at": r["created_at"],
                    "snippet": r["snippet"],
                    "score": r["score"],
                }
                for r in result_rows
            ]

            # ── Populate result cache ────────────────────────────────────────
            _result_cache.put(user_id, query, category, final_results)

            total_ms = (time.perf_counter() - t_start) * 1000
            yield {
                "phase": "final",
                "results": final_results,
                "total": len(final_results),
                "cached": False,
            }
            logger.info(
                "stream: yielded %d final results at %.0fms",
                len(final_results),
                total_ms,
            )

            yield {"phase": "done"}

            # Fire-and-forget analytics
            asyncio.create_task(
                self._record_analytics(
                    user_id=user_id,
                    query=query,
                    result_count=len(final_results),
                    latency_ms=int(total_ms),
                    top_result=SearchResultItem(**final_results[0])
                    if final_results
                    else None,
                    category_filter=category,
                    embedding_source=embed_source,
                )
            )
        except asyncio.CancelledError:
            logger.debug(
                "search_stream cancelled query=%r user=%s", query, user_id
            )
            raise
        finally:
            for task in (understand_task, vec_task, content_task, kw_task):
                if task is not None and not task.done():
                    task.cancel()

    # ── private: vector search (async) ───────────────────────────────────

    async def _vector_search(
        self,
        query_vector: list[float],
        user_id: str,
        limit: int,
        category: str | None,
        embedding_model: str,
    ) -> list[dict]:
        t = time.perf_counter()
        # Scan 5× the requested limit to give DISTINCT ON enough candidates
        # per document (each doc may have multiple matching chunks).
        scan_limit = limit * 5
        params = {
            "query_embedding": str(query_vector),
            "user_id": user_id,
            "scan_limit": scan_limit,
            "category": category,
            "embedding_model": embedding_model,
        }
        pool = _get_pool()
        last_exc: Exception | None = None
        for attempt in range(2):
            try:
                async with pool.connection() as conn:
                    await conn.execute(_HNSW_SET_LOCAL)
                    cur = await conn.execute(VECTOR_SEARCH_SQL, params)
                    rows = await cur.fetchall()
                break
            except psycopg.Error as exc:
                last_exc = exc
                if attempt == 0:
                    logger.warning(
                        "vector_search: connection error (attempt 1), retrying: %s", exc
                    )
                    continue
                raise
        else:
            raise last_exc  # type: ignore[misc]
        ms = (time.perf_counter() - t) * 1000
        logger.info("vector_search: %d rows %.1fms", len(rows), ms)
        return rows

    # ── private: keyword search (async) ──────────────────────────────────

    async def _keyword_search(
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
            # Fetch 2× limit so RRF merge has enough keyword candidates
            # to fuse with the (potentially different) vector result set.
            "kw_limit": limit * 2,
        }
        pool = _get_pool()
        last_exc: Exception | None = None
        for attempt in range(2):
            try:
                async with pool.connection() as conn:
                    cur = await conn.execute(KEYWORD_SEARCH_SQL, params)
                    rows = await cur.fetchall()
                break
            except psycopg.Error as exc:
                last_exc = exc
                if attempt == 0:
                    logger.warning(
                        "keyword_search: connection error (attempt 1), retrying: %s",
                        exc,
                    )
                    continue
                raise
        else:
            raise last_exc  # type: ignore[misc]
        ms = (time.perf_counter() - t) * 1000
        logger.info("keyword_search: %d rows %.1fms", len(rows), ms)
        return rows

    # ── private: fuzzy search fallback (pg_trgm) ────────────────────────

    async def _fuzzy_search(
        self,
        query: str,
        user_id: str,
        limit: int,
        category: str | None,
    ) -> list[dict]:
        """Trigram-based fuzzy search — called only when keyword search returns 0 rows."""
        t = time.perf_counter()
        params = {
            "query_text": query,
            "user_id": user_id,
            "category": category,
            "fuzzy_limit": limit * 2,
        }
        pool = _get_pool()
        try:
            async with pool.connection() as conn:
                # SET LOCAL does not support parameterised placeholders,
                # so we inline the constant (it is a hardcoded float, not user input).
                await conn.execute(
                    f"SET LOCAL pg_trgm.similarity_threshold = {FUZZY_SIMILARITY_THRESHOLD}",
                )
                cur = await conn.execute(FUZZY_SEARCH_SQL, params)
                rows = await cur.fetchall()
        except psycopg.Error as exc:
            logger.warning("fuzzy_search failed (non-fatal): %s", exc)
            return []
        ms = (time.perf_counter() - t) * 1000
        logger.info("fuzzy_search: %d rows %.1fms", len(rows), ms)
        # Map fuzzy_score → kw_score so RRF merge treats them uniformly
        for row in rows:
            row["kw_score"] = row.pop("fuzzy_score", 0.0)
        return rows

    # ── private: content substring search (ILIKE on chunks) ────────────

    async def _content_search(
        self,
        query: str,
        user_id: str,
        limit: int,
        category: str | None,
    ) -> list[dict]:
        """Exact substring search on document_chunks.content via ILIKE.

        Catches identifiers, numbers, and literal strings that vector/keyword
        search cannot match semantically.
        """
        t = time.perf_counter()
        params = {
            "query_text": query,
            "user_id": user_id,
            "category": category,
            "content_limit": limit * 2,
        }
        pool = _get_pool()
        try:
            async with pool.connection() as conn:
                cur = await conn.execute(CONTENT_SEARCH_SQL, params)
                rows = await cur.fetchall()
        except psycopg.Error as exc:
            logger.warning("content_search failed (non-fatal): %s", exc)
            return []
        ms = (time.perf_counter() - t) * 1000
        logger.info("content_search: %d rows %.1fms", len(rows), ms)
        # Map content_score → kw_score so RRF merge treats them uniformly
        for row in rows:
            row["kw_score"] = row.pop("content_score", 1.0)
        return rows

    # ── private: analytics (fire-and-forget) ─────────────────────────────

    async def _record_analytics(
        self,
        user_id: str,
        query: str,
        result_count: int,
        latency_ms: int,
        top_result: SearchResultItem | None,
        category_filter: str | None,
        embedding_source: str,
    ) -> None:
        """Insert a row into search_analytics.  Errors are logged, never raised."""
        try:
            pool = _get_pool()
            params = {
                "user_id": user_id,
                "query": query,
                "result_count": result_count,
                "latency_ms": latency_ms,
                "top_result_id": top_result.document_id if top_result else None,
                "top_result_score": top_result.score if top_result else None,
                "category_filter": category_filter,
                "embedding_source": embedding_source,
            }
            async with pool.connection() as conn:
                await conn.execute(ANALYTICS_INSERT_SQL, params)
        except Exception as exc:
            logger.warning("search analytics insert failed (non-fatal): %s", exc)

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
            else:
                for key, value in row.items():
                    if value is not None:
                        doc_data[doc_id][key] = value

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

    @staticmethod
    def _build_result_row(row: dict) -> dict:
        created_at = row.get("created_at")
        return {
            "document_id": str(row["document_id"]),
            "title": row.get("title") or "Untitled",
            "filename": row.get("filename"),
            "category": row.get("category") or "Other",
            "summary": row.get("summary"),
            "tags": row.get("tags") or [],
            "created_at": created_at.isoformat() if created_at else None,
            "snippet": (row.get("chunk_content") or row.get("summary") or "")[:300],
            # Preserve the raw retrieval score for reranker logging.
            "score": round(float(row.get("rrf_score", 0.0)), 4),
            "rrf_score": float(row.get("rrf_score", 0.0)),
            "similarity": (
                float(row["similarity"]) if row.get("similarity") is not None else None
            ),
            "kw_score": (
                float(row["kw_score"]) if row.get("kw_score") is not None else None
            ),
        }

    @staticmethod
    def _clamp(value: float, minimum: float = 0.0, maximum: float = 1.0) -> float:
        return max(minimum, min(maximum, value))

    @staticmethod
    def _sigmoid(value: float) -> float:
        if value >= 0:
            scale = math.exp(-value)
            return 1.0 / (1.0 + scale)
        scale = math.exp(value)
        return scale / (1.0 + scale)

    @staticmethod
    def _weighted_average(values: list[tuple[float, float]]) -> float:
        total_weight = sum(weight for _, weight in values if weight > 0)
        if total_weight == 0:
            return 0.0
        total = sum(value * weight for value, weight in values if weight > 0)
        return total / total_weight

    @classmethod
    def _apply_confidence_scores(cls, rows: list[dict]) -> list[dict]:
        if not rows:
            return rows

        max_rrf = max(float(row.get("rrf_score") or 0.0) for row in rows) or 1.0
        keyword_scores = [
            max(float(row.get("kw_score") or 0.0), 0.0)
            for row in rows
            if row.get("kw_score") is not None
        ]
        max_kw = max(keyword_scores) if keyword_scores else 0.0
        total_rows = len(rows)
        previous_confidence = 1.0

        for index, row in enumerate(rows, start=1):
            similarity = row.get("similarity")
            kw_score = row.get("kw_score")

            rrf_confidence = cls._clamp(float(row.get("rrf_score") or 0.0) / max_rrf)
            similarity_confidence = (
                cls._clamp(
                    (float(similarity) - MIN_SIMILARITY)
                    / max(1.0 - MIN_SIMILARITY, 1e-6),
                )
                if similarity is not None
                else 0.0
            )
            keyword_confidence = (
                cls._clamp(
                    math.log1p(max(float(kw_score), 0.0)) / math.log1p(max_kw),
                )
                if kw_score is not None and max_kw > 0
                else 0.0
            )
            rank_confidence = (
                1.0 if total_rows == 1 else 1.0 - ((index - 1) / (total_rows - 1))
            )

            retrieval_confidence = cls._weighted_average(
                [
                    (rrf_confidence, 0.45),
                    (similarity_confidence, 0.25 if similarity is not None else 0.0),
                    (
                        keyword_confidence,
                        0.15 if kw_score is not None and max_kw > 0 else 0.0,
                    ),
                    (rank_confidence, 0.15),
                ]
            )

            rerank_score = row.get("rerank_score")
            confidence = retrieval_confidence
            if rerank_score is not None:
                rerank_confidence = cls._sigmoid(float(rerank_score))
                confidence = (rerank_confidence * 0.65) + (retrieval_confidence * 0.35)

            confidence = cls._clamp(confidence, 0.01, 0.99)
            confidence = min(confidence, previous_confidence)
            row["score"] = round(confidence, 4)
            previous_confidence = confidence

        return rows

    def _do_rerank(
        self,
        query: str,
        results: list[dict],
    ) -> list[dict]:
        reranked = self._reranker.rerank(
            query=query,
            results=results,
            content_key="snippet",
        )
        return reranked
