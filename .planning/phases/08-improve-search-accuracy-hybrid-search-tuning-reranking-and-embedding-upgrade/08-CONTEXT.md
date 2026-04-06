# Phase 8: Improve Search Accuracy — Context

## Phase Goal

Eliminate false positives and ensure the correct document ranks #1 (not #5) for natural language queries, while keeping latency under 1 second.

## Decisions

- **D-01: Upgrade embedding model to text-embedding-3-large (dimensions=1536)**
  Same vector size as current setup (no schema/index migration). All existing document chunks must be re-embedded via background job. Delivers MTEB 64.6 (up from 62.3) and MIRACL 54.9 (up from 44.0).

- **D-02: Add local cross-encoder reranking with sentence-transformers**
  Install `sentence-transformers`, load `cross-encoder/ms-marco-MiniLM-L6-v2` on first request. Rerank top 20 candidates after hybrid retrieval. Adds ~30ms latency, ~100–200MB model footprint. Runs on CPU.

- **D-03: Increase chunk size to 512 tokens and re-process all existing documents**
  Change `HybridChunker` `max_tokens` from 256 → 512. Existing documents must be re-chunked and re-embedded (combined with D-01 re-embedding). Preserves more context per chunk for better embedding relevance.

- **D-04: Add query expansion for short queries (≤3 words)**
  Use GPT-4o-mini to expand vague queries into richer search terms before embedding. Adds ~200–300ms for short queries only. Uses existing OpenAI setup — no new dependency.

## No-Discussion Fixes (bugs/misconfigurations)

- **F-01:** Change `LEFT JOIN keyword` → `FULL OUTER JOIN` in `SEARCH_SQL` so keyword-only matches are no longer invisible
- **F-02:** Add minimum similarity threshold (~0.3) to filter irrelevant low-similarity results
- **F-03:** Set `hnsw.ef_search = 100` and `SET hnsw.iterative_scan = on` per existing STATE.md pitfall guidance
- **F-04:** Equalize RRF weights — remove the 0.75 keyword penalty multiplier
- **F-05:** Handle `COALESCE` for semantic rank when document only has keyword match (FULL OUTER JOIN path)

## Deferred Ideas

- (none — all proposed improvements accepted)

## Claude's Discretion

- Exact similarity threshold value (0.3 suggested, tune based on data distribution)
- RRF k constant (currently 50, may adjust)
- Cross-encoder model warm-up strategy (lazy on first request vs. startup preload)
- Re-embedding batch size and concurrency for existing documents
- Query expansion prompt design and word-count trigger threshold

## Relevant Code

| File                                            | Role                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------- |
| `backend/services/search_service.py`            | Core hybrid search SQL + SearchService class                        |
| `backend/services/embedding_service.py`         | OpenAI embedding wrapper (model name from config)                   |
| `backend/services/extraction_service.py`        | Docling DocumentConverter + HybridChunker (max_tokens=256)          |
| `backend/config.py`                             | `openai_embedding_model` setting (currently text-embedding-3-small) |
| `backend/routers/search.py`                     | FastAPI search endpoint                                             |
| `backend/models.py`                             | SearchRequest, SearchResultItem, SearchResponse                     |
| `backend/tasks/ingest.py`                       | Full ingestion pipeline (extract → classify → embed → persist)      |
| `backend/migrations/001_ingestion_pipeline.sql` | document_chunks table, HNSW index, tsvector                         |

## Constraints

- Latency budget: <1s total (embedding ~50ms + DB ~50ms + rerank ~30ms + expansion ~300ms worst case = ~430ms — within budget)
- Embedding dimension stays at 1536 (no schema migration needed)
- Re-embedding job must be idempotent and resumable
- Must store `embedding_model` on chunks per STATE.md architecture decision
