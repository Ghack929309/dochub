# DocOrganizer — Search System Deep Dive

> A complete analysis of the backend search architecture: what it does, how it works, and the improvements that have been implemented.
>
> **Last updated:** April 2026 — reflects psycopg3 async migration, query understanding, fuzzy search, search analytics, GPT Vision fallback, and enriched classification.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Component Breakdown](#3-component-breakdown)
4. [The 7-Phase Search Pipeline](#4-the-7-phase-search-pipeline)
5. [Database & Indexing Layer](#5-database--indexing-layer)
6. [Ingestion Pipeline (How Data Gets Searchable)](#6-ingestion-pipeline-how-data-gets-searchable)
7. [Current Strengths](#7-current-strengths)
8. [Identified Weaknesses & Gaps](#8-identified-weaknesses--gaps)
9. [Improvement Proposals](#9-improvement-proposals)
10. [Implementation Roadmap](#10-implementation-roadmap)

---

## 1. Executive Summary

The search system implements a **hybrid retrieval pipeline** that combines two fundamentally different search strategies:

| Strategy                       | What It Does                                                                                                      | Powered By                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| **Semantic (Vector) Search**   | Finds documents by _meaning_ — understands that "tax return" and "W-2 form" are related even without shared words | OpenAI `text-embedding-3-large` + pgvector HNSW index  |
| **Keyword (Full-Text) Search** | Finds documents by _exact terms_ — fast and precise when the user knows the right words                           | PostgreSQL `tsvector` + GIN index with weighted fields |

These two result sets are fused using **Reciprocal Rank Fusion (RRF)**, then re-scored by a **cross-encoder reranker** (`ms-marco-MiniLM-L6-v2`) that reads each query-document pair in context to produce a final relevance ranking.

### Latency Profile (Current)

| Scenario                               | Expected Latency |
| -------------------------------------- | ---------------- |
| Cached embedding (warm)                | **80–130 ms**    |
| Cold embedding (first query)           | **280–580 ms**   |
| First-ever request (model + pool init) | **1500–3000 ms** |

---

## 2. Architecture Overview

```
                         ┌─────────────────────┐
                         │   POST /search       │
                         │   routers/search.py  │
                         └────────┬────────────┘
                                  │
                                  ▼
                    ┌─────────────────────────────┐
                    │       SearchService          │
                    │   services/search_service.py │
                    └──┬──────────┬───────────┬───┘
                       │          │           │
            ┌──────────▼──┐  ┌───▼────────┐  │
            │  Keyword     │  │ Embedding  │  │
            │  Search      │  │ Service    │  │
            │  (SQL/GIN)   │  │ (OpenAI)   │  │
            └──────┬───────┘  └───┬────────┘  │
                   │              │            │
                   │         ┌────▼─────────┐  │
                   │         │ Vector Search │  │
                   │         │ (SQL/HNSW)    │  │
                   │         └────┬──────────┘  │
                   │              │             │
                   └──────┬───────┘             │
                          ▼                     │
                   ┌──────────────┐             │
                   │  RRF Merge   │             │
                   │  (Python)    │             │
                   └──────┬───────┘             │
                          ▼                     │
                   ┌──────────────┐             │
                   │  Reranker    │◄────────────┘
                   │  (CrossEnc)  │
                   └──────┬───────┘
                          ▼
                   ┌──────────────┐
                   │  Confidence  │
                   │  Scoring     │
                   └──────┬───────┘
                          ▼
                   SearchResponse
```

### Files Involved

| File                                    | Role                                                                                      |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| `routers/search.py`                     | HTTP endpoint, dependency injection, error handling                                       |
| `services/search_service.py`            | Core orchestrator — parallel execution, RRF merge, confidence scoring                     |
| `services/embedding_service.py`         | OpenAI embedding generation (sync for ingestion, async for search)                        |
| `services/reranking_service.py`         | Cross-encoder reranking with `ms-marco-MiniLM-L6-v2`                                      |
| `services/query_expansion_service.py`   | GPT-4o-mini query expansion (⚠️ **exists but NOT integrated**)                            |
| `models.py`                             | Pydantic schemas: `SearchRequest`, `SearchResponse`, `SearchResultItem`                   |
| `migrations/001_ingestion_pipeline.sql` | Creates `document_chunks` table, HNSW index, `search_vector` column + trigger             |
| `migrations/002_search_function.sql`    | `match_document_chunks()` SQL function (legacy — superseded by inline SQL)                |
| `migrations/003_search_performance.sql` | Composite + partial indexes for search query optimization                                 |
| `tasks/ingest.py`                       | Ingestion pipeline that makes documents searchable (extract → classify → embed → persist) |
| `tasks/reindex.py`                      | Re-embeds all documents when embedding model changes                                      |

---

## 3. Component Breakdown

### 3.1 Search Router (`routers/search.py`)

**What it does:** Exposes a single `POST /search` endpoint that accepts a JSON body and returns ranked results.

**Request Model (`SearchRequest`):**

```python
{
    "query": "tax documents 2024",   # 1–500 chars, required
    "limit": 20,                      # 1–50, default 20
    "category": "Financial"           # optional filter
}
```

**Response Model (`SearchResponse`):**

```python
{
    "query": "tax documents 2024",
    "total": 5,
    "results": [
        {
            "document_id": "uuid",
            "title": "2024 T4 Tax Slip",
            "filename": "tax_slip.pdf",
            "category": "Financial",
            "summary": "Tax slip from Employer Inc for 2024...",
            "tags": ["tax", "T4", "2024"],
            "created_at": "2024-03-15T...",
            "snippet": "Best-matching chunk text (max 300 chars)...",
            "score": 0.87          # 0.0–1.0 confidence score
        }
    ]
}
```

**Key design decisions:**

- The `SearchService` is instantiated once via `@lru_cache` and reused across all requests — this avoids repeated model loading and connection pool creation.
- All search errors are caught and returned as `503 Service Unavailable` to prevent leaking internal details.
- The endpoint is protected by `get_current_user` — all results are scoped to the authenticated user.

---

### 3.2 Embedding Service (`services/embedding_service.py`)

**What it does:** Converts text into 1536-dimensional vectors using OpenAI's `text-embedding-3-large` model. These vectors capture _semantic meaning_ — similar concepts produce vectors that are close together in vector space.

**How it works:**

1. **Token truncation** — OpenAI caps embeddings at 8,191 tokens. A fast path skips tokenization entirely for texts under 2,000 characters (saves ~5–10 ms per call).
2. **Sync path** (`embed_texts`, `embed_single`) — Used by the ingestion pipeline, which runs in worker threads.
3. **Async path** (`embed_single_async`) — Used by the search service. Uses `openai.AsyncOpenAI` for HTTP/2 connection multiplexing and zero thread-pool overhead.
4. **Warmup** — Pre-establishes the TLS handshake with OpenAI on app startup, saving ~100–300 ms on the first real search.

**Why this matters for search:** The quality of search results is directly tied to the quality of the embeddings. `text-embedding-3-large` is OpenAI's most capable embedding model — it captures nuance, synonyms, and contextual meaning that keyword search misses entirely.

---

### 3.3 Embedding Cache (`_EmbeddingCache` in `search_service.py`)

**What it does:** Eliminates the most expensive operation in the pipeline — the OpenAI API call (~300–800 ms) — for queries the user has already issued.

**How it works:**

- **LRU eviction** with a max of 1,024 entries (~12 MiB of memory at peak).
- **TTL of 1 hour** — entries expire so updated embeddings eventually take effect.
- **Key normalization** — `"Tax"`, `" tax "`, and `"TAX"` all share the same cache slot via `strip().lower()`.
- **Thread-safe** — protected by a `threading.Lock` since both the async event loop and the thread pool executor could access it concurrently.
- **Hit/miss stats** — exposes `hits`, `misses`, `hit_rate`, and `size` for monitoring.

---

### 3.4 Vector Search (SQL in `search_service.py`)

**What it does:** Finds documents whose chunk embeddings are closest to the query embedding using cosine distance.

**The SQL (simplified):**

```sql
-- Step 1: Find the closest chunk embeddings
WITH sem_chunks AS (
    SELECT c.document_id, c.content, c.embedding <=> query_embedding AS distance
    FROM document_chunks c
    JOIN documents d ON d.id = c.document_id
    WHERE d.user_id = :user_id AND d.status = 'READY'
      AND c.embedding IS NOT NULL
      AND c.embedding_model = :model
      AND (:category IS NULL OR d.category = :category)
    ORDER BY distance ASC
    LIMIT :scan_limit   -- 5× the requested limit
)
-- Step 2: Pick the best chunk per document
SELECT DISTINCT ON (document_id) ...
FROM sem_chunks
JOIN documents ...
ORDER BY document_id, distance;
```

**Key design decisions:**

- **`scan_limit = limit × 5`** — Over-fetches chunks so that `DISTINCT ON` has enough candidates per document. A document may have 50 chunks but we only want the single best-matching one.
- **HNSW parameters** — `ef_search = 64` (lowered from 100) and `iterative_scan = relaxed_order` are set via `SET LOCAL` in a single round-trip.
- **Connection retry** — Automatically retries once on connection errors, closing the broken connection so the pool doesn't reuse it.

---

### 3.5 Keyword Search (SQL in `search_service.py`)

**What it does:** Finds documents using PostgreSQL's full-text search engine, matching against a pre-built `tsvector` column.

**The SQL:**

```sql
SELECT d.id, d.title, ...,
       ts_rank_cd(d.search_vector, websearch_to_tsquery('english', :query)) AS kw_score
FROM documents d
WHERE d.user_id = :user_id AND d.status = 'READY'
  AND d.search_vector @@ websearch_to_tsquery('english', :query)
  AND (:category IS NULL OR d.category = :category)
ORDER BY kw_score DESC
LIMIT :kw_limit;   -- 2× the requested limit
```

**How the `search_vector` is built (from migration 001):**

```sql
-- Trigger fires on every INSERT/UPDATE to documents
search_vector :=
    setweight(to_tsvector('english', coalesce(title, '')),    'A') ||  -- highest weight
    setweight(to_tsvector('english', coalesce(summary, '')),  'B') ||  -- medium weight
    setweight(to_tsvector('english', coalesce(filename, '')), 'C');    -- lowest weight
```

This means title matches rank higher than summary matches, which rank higher than filename matches. The `ts_rank_cd` function considers both term frequency and the weights above.

**`websearch_to_tsquery`** is used (not `plainto_tsquery`) — this gives users Google-like syntax support:

- `tax return` → matches documents containing both words
- `"tax return"` → matches the exact phrase
- `tax OR return` → matches either word
- `tax -personal` → matches "tax" but not "personal"

---

### 3.6 RRF Merge (`_rrf_merge` in `search_service.py`)

**What it does:** Combines the two ranked lists (vector + keyword) into a single unified ranking using Reciprocal Rank Fusion.

**How RRF works:**

For each result, a score is calculated based on its _rank_ (not its raw score) in each list:

```
RRF_score(doc) = Σ  1 / (k + rank_in_list)
```

Where `k = 50` (a smoothing constant). This means:

- Rank 1 in a list contributes `1/51 ≈ 0.0196`
- Rank 2 contributes `1/52 ≈ 0.0192`
- Rank 10 contributes `1/60 ≈ 0.0167`

A document that appears in **both** lists gets scores from both, naturally boosting it to the top.

**Filtering logic:**

- A document is kept if its cosine similarity ≥ 0.3 (the `MIN_SIMILARITY` threshold) **OR** it appeared in the keyword results.
- This prevents low-quality vector matches from polluting results, while ensuring keyword matches (which are always relevant by definition) are never filtered out.

**Why RRF over alternatives:**

- RRF is rank-based, not score-based, so it doesn't require normalizing the wildly different scales of cosine similarity (0–1) and BM25/ts_rank scores (0–∞).
- It's simple, fast (<1 ms), and well-studied in information retrieval literature.

---

### 3.7 Reranker Service (`services/reranking_service.py`)

**What it does:** Re-scores the merged results using a **cross-encoder** model that reads the query and each document snippet _together_ to produce a fine-grained relevance score.

**Model:** `cross-encoder/ms-marco-MiniLM-L6-v2` — a lightweight (22M params, ~100 MB) model trained on the MS MARCO passage ranking dataset.

**How it works:**

1. Builds `(query, snippet)` pairs for each result.
2. Runs all pairs through the cross-encoder in a single batch (~30 ms for 20 pairs on CPU).
3. Sorts results by the cross-encoder score (highest first).
4. Attaches the raw `rerank_score` to each result for downstream confidence scoring.

**Why this matters:**

- Vector search uses a **bi-encoder** — it embeds the query and document _independently_, then measures distance. This is fast but loses nuance.
- The cross-encoder reads query + document _together_ using full attention, catching subtle relevance signals the bi-encoder misses.
- Example: For query "bank statement", a bi-encoder might rank "river bank erosion study" high because "bank" is semantically loaded. The cross-encoder understands the full context and demotes it.

**Startup optimization:** The model is pre-loaded in a background thread at module import time, so the 500–1500 ms model load never hits a user request.

---

### 3.8 Confidence Scoring (`_apply_confidence_scores`)

**What it does:** Transforms raw retrieval signals into a single `0.01–0.99` confidence score that's meaningful to the end user.

**Input signals and their weights:**

| Signal                | Weight | Description                                                        |
| --------------------- | ------ | ------------------------------------------------------------------ |
| RRF confidence        | 0.45   | Normalized RRF score (relative to top result)                      |
| Similarity confidence | 0.25   | Cosine similarity rescaled from `[MIN_SIMILARITY, 1.0]` → `[0, 1]` |
| Keyword confidence    | 0.15   | Log-scaled keyword score (relative to top keyword result)          |
| Rank confidence       | 0.15   | Position-based decay: rank 1 = 1.0, last = 0.0                     |

**If reranking is active**, the final score is:

```
confidence = (sigmoid(rerank_score) × 0.65) + (retrieval_confidence × 0.35)
```

**Monotonicity enforcement:** Each result's score is clamped to be ≤ the previous result's score. This prevents confusing scenarios where result #3 has a higher confidence than result #2.

---

### 3.9 Query Understanding Service (`services/query_expansion_service.py`)

**What it does:** Translates, expands, and enriches search queries using GPT-4o-mini before they hit the search pipeline.

**✅ IMPLEMENTED** — Replaces the old unused `QueryExpansionService`. Now fully integrated into the search pipeline as Phase 0.

**Key capabilities:**

- **Multilingual translation** — "Trouve tous mes documents avec un neq" → English keyword terms
- **Domain abbreviation expansion** — "NEQ" → "NEQ numéro entreprise Québec business number registration"
- **Semantic gap bridging** — "find my rut number" → "RUT Rol Único Tributario Chilean tax ID identification number"
- **Structured output** — Returns separate `keyword_terms` (for keyword/fuzzy search) and `english_query` (for embedding)
- **Async** — Uses `AsyncOpenAI`, runs in parallel with the embedding call (near-zero added latency)

### 3.10 GPT Vision Fallback (`services/extraction_service.py`)

**What it does:** When Docling OCR produces ≤30 characters from an image, sends the raw image to GPT-4o-mini Vision for text extraction AND classification in a single API call.

**✅ IMPLEMENTED** — Triggered only on the poor-OCR path.

- Extracts all visible text (markdown format)
- Classifies the document (category, tags, title, summary) from visual cues
- Skips the separate classification step in the ingestion pipeline
- Detects number patterns (RUT, NEQ, SSN, etc.) from the actual image

### 3.11 Search Analytics

**✅ IMPLEMENTED** — Fire-and-forget INSERT into `search_analytics` at the end of every search.

Tracked fields: `user_id`, `query`, `result_count`, `latency_ms`, `top_result_id`, `top_result_score`, `category_filter`, `embedding_source`, `created_at`.

---

## 4. The 7-Phase Search Pipeline

Here is exactly what happens when a user submits a search query, in order:

```
Time ─────────────────────────────────────────────────────────────►

Phase 1: ██████████████░░░░░░░░░░░░░░░░░░░░░░░░  Keyword search (starts immediately)
Phase 2: ██████████████████████████░░░░░░░░░░░░░  Get embedding (cache hit: <1ms, miss: 200-500ms)
Phase 3: ░░░░░░░░░░░░░░░░░░░░░░░░░░████████████  Vector search (waits for embedding)
Phase 4: ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░██  Await both results
Phase 5: ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░█  RRF merge (<1ms)
Phase 6: ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░█  Build result payloads
Phase 7: ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░██  Cross-encoder rerank (~30ms)
```

**Key parallelism:** Keyword search and embedding generation overlap. While the OpenAI API call is in flight (200–500 ms), the keyword SQL query is already executing. Once the embedding returns, the vector search fires and its SQL call overlaps with any remaining keyword search time.

---

## 5. Database & Indexing Layer

### Tables

| Table             | Purpose                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `documents`       | One row per uploaded document. Contains metadata, classification, and the `search_vector` tsvector column. |
| `document_chunks` | One row per text chunk. Contains the chunk text, its embedding vector, and the embedding model name.       |

### Indexes

| Index                                | Type                                           | Purpose                                                 |
| ------------------------------------ | ---------------------------------------------- | ------------------------------------------------------- |
| `idx_document_chunks_embedding`      | HNSW (`vector_cosine_ops`)                     | Approximate nearest neighbor search on chunk embeddings |
| `idx_documents_search_vector`        | GIN                                            | Full-text search on the `search_vector` tsvector column |
| `idx_documents_user_status_category` | B-tree composite                               | Covers the WHERE clause of both search queries          |
| `idx_documents_ready`                | B-tree partial (WHERE status='READY')          | Skips non-READY rows entirely (~95%+ of queries)        |
| `idx_chunks_model_doc`               | B-tree composite (WHERE embedding IS NOT NULL) | Covers the vector search JOIN filter                    |

### Connection Pool

- **Library:** `psycopg2` (synchronous) with `ThreadedConnectionPool`
- **Size:** 2–10 connections
- **Thread pool:** 4 workers (`ThreadPoolExecutor`) for DB I/O
- **Lazy-init with warmup:** Pool is created eagerly at app startup via `warmup_pool()` but falls back to lazy creation if warmup fails.

---

## 6. Ingestion Pipeline (How Data Gets Searchable)

Before a document can appear in search results, it goes through this pipeline (in `tasks/ingest.py`):

```
Upload → Extract (Docling) → Classify (GPT-4o-mini) → Embed (OpenAI) → Persist → S3 Reorganize
```

**Search-relevant steps:**

1. **Text extraction** — Docling extracts text and splits it into chunks.
2. **Classification** — GPT-4o-mini generates: `category`, `summary`, `tags`, `document_title`, `document_date`.
3. **Embedding** — Each chunk is embedded via `text-embedding-3-large` (batches of 100). The summary is also embedded as a bonus searchable chunk.
4. **Persist** — Chunks + embeddings are written to `document_chunks`. The document row is updated with classification data, which triggers the `search_vector` update via the PostgreSQL trigger.
5. **Status** — Document status is set to `READY`, making it eligible for search queries.

**Re-indexing** (`tasks/reindex.py`) — When the embedding model changes, all documents are re-chunked and re-embedded. This is resumable via the `reindex_progress` table in Postgres.

---

## 7. Current Strengths

The search system is already well-engineered in several ways:

1. **True hybrid search** — Combining semantic + keyword search covers both "fuzzy meaning" and "exact term" use cases. Neither alone would be sufficient.

2. **Intelligent parallelism** — Keyword search starts immediately without waiting for the embedding. This shaves ~200–500 ms off every cold-embedding query.

3. **Embedding cache** — The LRU+TTL cache with key normalization eliminates the dominant latency source for repeat queries. Smart engineering detail.

4. **Cross-encoder reranking** — Most search systems stop at bi-encoder retrieval. Adding a cross-encoder dramatically improves ranking quality for minimal latency cost (~30 ms).

5. **Confidence scoring** — The multi-signal weighted average (with reranker override and monotonicity enforcement) produces scores that are _interpretable_ by the frontend, not just relative orderings.

6. **Connection resilience** — Automatic retry on connection errors with proper broken-connection cleanup prevents cascading failures.

7. **Startup warmup** — Pre-warming the DB pool, reranker model (background thread at import), and OpenAI TLS connection eliminates cold-start spikes.

8. **Weighted search vector** — Title (A), summary (B), filename (C) weighting ensures the most informative fields rank highest in keyword search.

9. **Good SQL indexing** — The composite and partial indexes in migration 003 eliminate sequential scans on the most common filter patterns.

10. **Comprehensive logging** — Every phase is timed and logged with enough context to diagnose performance issues.

---

## 8. Identified Weaknesses & Gaps

### 8.1 — ~~Query Expansion Is Built But Not Connected~~ ✅ FIXED

Replaced with **Query Understanding Service** — now fully integrated as Phase 0 of the search pipeline. Handles multilingual queries, domain abbreviations, and semantic gap bridging.

---

### 8.2 — ~~Tags Are Not Indexed in search_vector~~ ✅ FIXED

Migration `004_search_tags_trgm_analytics.sql` updated the trigger to include tags as weight C (filename demoted to D). Existing rows backfilled.

---

### 8.3 — ~~No Typo Tolerance / Fuzzy Matching~~ ✅ FIXED

`pg_trgm` extension enabled with GIN trigram indexes on `title` and `tags`. Fuzzy search fallback (`_fuzzy_search()`) triggers automatically when keyword search returns 0 results.

---

### 8.4 — ~~Synchronous DB Driver in an Async Framework~~ ✅ FIXED

Migrated from `psycopg2` + `ThreadPoolExecutor` to `psycopg 3` `AsyncConnectionPool`. True async I/O, pgvector types registered per-connection, no thread pool for DB queries.

---

### 8.5 — No Pagination on Search Results

**Severity: Medium**

The search endpoint returns all results in a single response (up to `limit=50`). There's no cursor or offset-based pagination. For a document organizer with hundreds/thousands of documents, users can't "load more" results.

---

### 8.6 — No Recency Boosting

**Severity: Low-Medium**

A document uploaded yesterday and a document uploaded 3 years ago are ranked purely by relevance. For a personal document organizer, recency is often a strong signal — users frequently search for recent documents. There's no time-decay factor in the scoring.

---

### 8.7 — Snippet Is Not Highlight-Aware

**Severity: Low-Medium**

The snippet is simply the first 300 characters of `chunk_content` (or `summary`):

```python
"snippet": (row.get("chunk_content") or row.get("summary") or "")[:300]
```

This doesn't highlight matching terms or extract the most relevant passage. Users see the beginning of the chunk, not the part that actually matched their query.

---

### 8.8 — Document List Search Uses Simple ILIKE

**Severity: Low-Medium**

The `GET /documents` endpoint (in `routers/documents.py`) has a `search` parameter, but it only does:

```python
query = query.ilike("title", f"%{search}%")
```

This is a basic substring match on title only — no semantic search, no full-text search, no tag matching. It's a completely separate (and much worse) search path from the hybrid `POST /search` endpoint.

---

### 8.9 — ~~No Search Analytics~~ ✅ FIXED

`search_analytics` table created (migration 004). Fire-and-forget INSERT at end of every search via `asyncio.create_task()`. Tracks query, result_count, latency_ms, top_result, embedding_source.

---

### 8.10 — Single-Category Filter Only

**Severity: Low**

The `category` filter accepts a single string. Users can't search across multiple categories simultaneously (e.g., "Financial OR Legal").

---

### 8.11 — Minimal Test Coverage (Partially Fixed)

**Severity: Low**

`test_search_service.py` now has **5 tests** (was 3):

- RRF merge retains keyword scores
- Confidence scores are monotonic and normalized
- Post-rerank confidence scores work correctly
- **✅ NEW:** Fuzzy fallback triggers when keyword returns empty
- **✅ NEW:** Analytics is called with correct data

Still missing: edge cases, connection failure handling, concurrent stress.

---

## 9. Improvement Proposals

### Improvement 1: Integrate Query Expansion

**Priority: 🔴 High | Effort: Small | Impact: High**

Wire the existing `QueryExpansionService` into the search pipeline for short queries (≤3 words).

**What to change:**

- In `SearchService.search()`, call `QueryExpansionService.expand()` on the raw query before passing it to the keyword search.
- Use the _original_ query for the embedding (since OpenAI embeddings handle short queries well) but the _expanded_ query for keyword search.

**Benefit to the app:** Users typing short, vague queries ("tax", "medical", "car") will get dramatically better keyword results. The infrastructure cost is one GPT-4o-mini call (~$0.0001) only for queries ≤3 words, and only on the keyword path. This is the single highest-ROI change because the code is already written.

---

### Improvement 2: Add Tags to search_vector

**Priority: 🔴 High | Effort: Small | Impact: Medium-High**

Update the trigger to include tags:

```sql
search_vector :=
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(array_to_string(tags, ' '), '')), 'C') ||
    setweight(to_tsvector('english', coalesce(filename, '')), 'D');
```

Then backfill existing rows.

**Benefit to the app:** Tags are curated, high-signal metadata. Including them in keyword search means users can find documents by their classification tags (e.g., "W-2", "invoice", "lease") even if those terms don't appear in the title or summary. This closes a real gap in document discoverability.

---

### Improvement 3: Add Typo Tolerance via pg_trgm

**Priority: 🟡 Medium | Effort: Medium | Impact: Medium-High**

Enable the `pg_trgm` extension and add a trigram index:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_documents_title_trgm ON documents USING gin (title gin_trgm_ops);
```

Add a fallback fuzzy search when keyword search returns zero results:

```sql
SELECT * FROM documents
WHERE similarity(title, :query) > 0.3
   OR title % :query
ORDER BY similarity(title, :query) DESC
LIMIT 10;
```

**Benefit to the app:** Users who misspell document titles or search terms still find their documents. This is especially important for a personal document organizer where users may not remember exact document names. Reducing zero-result searches directly improves user satisfaction and trust in the search feature.

---

### Improvement 4: Smart Snippet Extraction with Highlights

**Priority: 🟡 Medium | Effort: Medium | Impact: Medium**

Replace the naive `[:300]` truncation with PostgreSQL's `ts_headline`:

```sql
ts_headline('english', c.content,
    websearch_to_tsquery('english', :query),
    'MaxFragments=1, MaxWords=50, MinWords=20, StartSel=<mark>, StopSel=</mark>'
) AS snippet
```

For vector-only matches (no keyword hit), extract the most relevant 300-char window by finding the chunk region with the highest density of query terms.

**Benefit to the app:** Users immediately see _why_ a document matched their query, not just the beginning of some chunk. Highlighted terms create a visual "scent of relevance" that helps users quickly scan results and click the right one. This directly improves perceived search quality and reduces time-to-find.

---

### Improvement 5: Recency Boosting

**Priority: 🟡 Medium | Effort: Small | Impact: Medium**

Add a time-decay factor to the confidence scoring:

```python
import math
from datetime import datetime, timezone

def _recency_boost(created_at: str | None, half_life_days: float = 180.0) -> float:
    """Returns 1.0 for today, 0.5 at half_life_days ago, decaying exponentially."""
    if not created_at:
        return 0.5  # neutral
    age_days = (datetime.now(timezone.utc) - datetime.fromisoformat(created_at)).days
    return math.exp(-0.693 * age_days / half_life_days)
```

Integrate it as a 5th signal in `_apply_confidence_scores` with weight ~0.10 (redistributing from rank_confidence).

**Benefit to the app:** In a document organizer, users disproportionately search for recent documents (last month's bank statement, this year's tax form). Recency boosting surfaces these naturally without penalizing older documents too harshly. The 180-day half-life means a 6-month-old document gets a 50% boost reduction — meaningful but not dominant.

---

### Improvement 6: Migrate to asyncpg / psycopg3 Async

**Priority: 🟡 Medium | Effort: Medium-Large | Impact: Medium**

Replace `psycopg2` + `ThreadPoolExecutor` with `psycopg` (v3) async or `asyncpg`:

```python
import asyncpg

pool = await asyncpg.create_pool(dsn, min_size=2, max_size=10)

async with pool.acquire() as conn:
    rows = await conn.fetch(VECTOR_SEARCH_SQL, *params)
```

**Benefit to the app:**

- Eliminates thread pool overhead and the 4-worker concurrency bottleneck.
- True async I/O means the event loop is never blocked — other requests (uploads, document listing) aren't delayed by concurrent searches.
- Supports more concurrent searches with fewer system resources (threads are expensive; async coroutines are cheap).
- Estimated latency reduction: 5–15 ms per search from eliminated thread scheduling overhead.

---

### Improvement 7: Search Pagination

**Priority: 🟡 Medium | Effort: Small | Impact: Medium**

Add `offset` to `SearchRequest` and apply it after scoring:

```python
class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    limit: int = Field(20, ge=1, le=50)
    offset: int = Field(0, ge=0)
    category: str | None = None
```

Return `total` as the total number of results (before pagination) so the frontend can show "Showing 1–20 of 47 results".

**Benefit to the app:** Users with large document collections can explore beyond the first page of results. This is essential for broad queries like "financial" that may match dozens of documents.

---

### Improvement 8: Unify Document List Search with Hybrid Search

**Priority: 🟡 Medium | Effort: Medium | Impact: Medium**

Replace the `ILIKE` search in `DocumentService.list_documents()` with a call to the full-text search path, or at minimum use `search_vector @@ websearch_to_tsquery(...)`.

**Benefit to the app:** Currently there are two search experiences — the main search bar (powerful, hybrid) and the document list filter (basic ILIKE on title only). Users expect consistent search behavior. Unifying them means the document list filter also benefits from full-text search with stemming, weighting, and tag matching.

---

### Improvement 9: Search Analytics Table

**Priority: 🟢 Low | Effort: Small | Impact: Medium (long-term)**

Create a `search_analytics` table:

```sql
CREATE TABLE search_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    query TEXT NOT NULL,
    result_count INT NOT NULL,
    latency_ms INT NOT NULL,
    top_result_id UUID,
    top_result_score FLOAT,
    category_filter TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Insert a row at the end of every search. Periodically analyze for:

- Zero-result queries (→ improve coverage)
- Popular queries (→ pre-warm cache)
- Slow queries (→ performance investigation)

**Benefit to the app:** Data-driven search improvement. Without analytics, you're guessing what's broken. With analytics, you can see exactly which queries fail, which are slow, and what users actually search for — enabling targeted improvements that have the highest impact.

---

### Improvement 10: Multi-Category Filter

**Priority: 🟢 Low | Effort: Small | Impact: Low**

Accept `category` as a list instead of a single string:

```python
class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    limit: int = Field(20, ge=1, le=50)
    categories: list[str] | None = None  # replaces category
```

Update SQL: `AND (%(categories)s IS NULL OR d.category = ANY(%(categories)s))`.

**Benefit to the app:** Power users can scope searches to multiple relevant categories (e.g., "Financial + Legal" when looking for tax-related legal documents). Minor but reduces friction for users who organize documents across related categories.

---

## 10. Implementation Status

### ✅ Completed

| #   | Improvement                                           | Status                                                     |
| --- | ----------------------------------------------------- | ---------------------------------------------------------- |
| 1   | Query understanding (multilingual + domain expansion) | ✅ Implemented — replaces old unused QueryExpansionService |
| 2   | Tags in search_vector                                 | ✅ Migration 004                                           |
| 3   | Typo tolerance (pg_trgm + fuzzy fallback)             | ✅ Migration 004 + `_fuzzy_search()`                       |
| 6   | psycopg3 async migration                              | ✅ `AsyncConnectionPool` + `dict_row` + pgvector           |
| 9   | Search analytics                                      | ✅ `search_analytics` table + fire-and-forget INSERT       |
| —   | GPT Vision fallback for poor image OCR                | ✅ Extract + classify in one call                          |
| —   | Enriched classification (number pattern detection)    | ✅ Updated prompt detects RUT, NEQ, SSN, etc.              |
| —   | Expanded test coverage                                | ✅ 5 tests (was 3)                                         |

### 📅 Remaining

| #   | Improvement                    | Effort  |
| --- | ------------------------------ | ------- |
| 4   | Smart snippets with highlights | ~1 day  |
| 5   | Recency boosting               | ~1 hour |
| 7   | Search pagination              | ~1 hour |
| 8   | Unify document list search     | ~1 day  |
| 10  | Multi-category filter          | ~30 min |

---

## Appendix: File Reference

| File                                            | Role                                                       |
| ----------------------------------------------- | ---------------------------------------------------------- |
| `routers/search.py`                             | HTTP endpoint + service wiring                             |
| `services/search_service.py`                    | Core hybrid search orchestrator (psycopg3 async)           |
| `services/embedding_service.py`                 | OpenAI embedding generation (sync + async)                 |
| `services/reranking_service.py`                 | Cross-encoder reranking (ms-marco-MiniLM-L6-v2)            |
| `services/query_expansion_service.py`           | Multilingual query understanding + domain expansion        |
| `services/extraction_service.py`                | Docling extraction + GPT Vision fallback                   |
| `services/classification_service.py`            | GPT-4o-mini classification (with number pattern detection) |
| `services/document_service.py`                  | Document CRUD (has separate ILIKE search)                  |
| `models.py`                                     | Pydantic schemas                                           |
| `migrations/001_ingestion_pipeline.sql`         | Core tables + indexes                                      |
| `migrations/002_search_function.sql`            | Legacy SQL function                                        |
| `migrations/003_search_performance.sql`         | Composite + partial indexes                                |
| `migrations/004_search_tags_trgm_analytics.sql` | Tags in search_vector, pg_trgm, search_analytics           |
| `tasks/ingest.py`                               | Ingestion pipeline (with vision classification skip)       |
| `tasks/reindex.py`                              | Re-embedding pipeline                                      |
| `tests/test_search_service.py`                  | Search tests (5 tests)                                     |
