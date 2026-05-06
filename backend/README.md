# DocOrganizer Backend

Python FastAPI backend that powers the DocOrganizer platform. Handles document uploads, AI-powered text extraction and classification, semantic search, and background ingestion via PGMQ workers.

## Tech Stack

| Component              | Technology                    | Purpose                                    |
| ---------------------- | ----------------------------- | ------------------------------------------ |
| Web Framework          | FastAPI + Uvicorn             | Async REST API                             |
| Auth                   | Supabase Auth                 | JWT token validation                       |
| Database               | PostgreSQL (Supabase)         | Document metadata, chunks, jobs            |
| Vector Search          | pgvector + HNSW               | Semantic similarity search                 |
| Fuzzy Search           | pg_trgm                       | Typo-tolerant fallback search              |
| Object Storage         | Tigris (S3-compatible)        | Document file storage                      |
| Job Queue              | PGMQ (Postgres)               | Async background processing                |
| Document Parsing       | LiteParse (`lit` CLI) + tiktoken | Layout-aware text extraction; OCR via bundled Tesseract |
| AI Classification      | OpenAI GPT-4o-mini            | Category, title, summary, tags             |
| AI Query Understanding | OpenAI GPT-4o-mini            | Multilingual query translation + expansion |
| AI Vision Fallback     | OpenAI GPT-4o-mini (vision)   | Image text extraction when OCR fails       |
| AI Embeddings          | OpenAI text-embedding-3-large | 1536-dim vector embeddings                 |
| Cross-encoder Reranker | ms-marco-MiniLM-L6-v2         | Result re-scoring for precision            |
| Async DB Driver        | psycopg 3 + psycopg_pool      | True async PostgreSQL I/O                  |
| Package Manager        | uv                            | Fast Python dependency management          |

## Directory Structure

```
backend/
├── app.py                    # FastAPI application factory & lifespan
├── config.py                 # Pydantic BaseSettings (env vars)
├── models.py                 # Pydantic request/response models
├── auth.py                   # Supabase auth client & get_current_user dependency
├── storage.py                # Legacy S3 helpers
├── worker.py                 # PGMQ worker polling loop
│
├── routers/                  # API endpoint handlers
│   ├── health.py             # GET /health
│   ├── auth.py               # GET /auth/me
│   ├── upload.py             # POST /upload/presign, /check-duplicate, /confirm
│   ├── documents.py          # CRUD /documents
│   ├── search.py             # POST /search
│   ├── jobs.py               # GET /jobs/:id/status, /history
│   └── usage.py              # GET /usage
│
├── services/                 # Business logic layer
│   ├── storage_service.py    # Tigris S3 operations (boto3)
│   ├── upload_service.py     # Presign URLs, duplicate check, confirm upload
│   ├── document_service.py   # Document CRUD in Supabase
│   ├── job_service.py        # Job lifecycle management
│   ├── extraction_service.py # LiteParse PDF/doc extraction (presigned-URL streaming) + chunking + GPT Vision fallback
│   ├── classification_service.py  # GPT-4o-mini document classification (with number pattern detection)
│   ├── embedding_service.py  # OpenAI text-embedding-3-large
│   ├── query_expansion_service.py # Multilingual query understanding + domain expansion
│   ├── reranking_service.py  # Cross-encoder result reranking
│   └── search_service.py     # Hybrid search (vector + keyword + fuzzy + analytics)
│
├── tasks/                    # Background jobs
│   ├── ingest.py             # Full ingestion pipeline (fetch -> extract -> classify -> embed -> persist)
│   └── reindex.py            # Re-embed all documents (after model change)
│
├── migrations/               # SQL schema files (run in Supabase SQL editor)
│   ├── 001_ingestion_pipeline.sql  # Core tables, indexes, tsvector trigger
│   ├── 002_search_function.sql     # match_document_chunks() PL/SQL function
│   ├── 003_search_performance.sql  # Composite + partial indexes for search
│   └── 004_search_tags_trgm_analytics.sql  # Tags in search_vector, pg_trgm, search_analytics
│
├── tests/                    # Pytest test suite
│   ├── test_health.py
│   ├── test_auth.py
│   ├── test_upload.py
│   └── test_search_service.py  # Search pipeline tests (RRF, confidence, fuzzy, analytics)
│
├── pyproject.toml            # Project metadata & dependencies
├── conftest.py               # Pytest configuration
└── .env.example              # Environment variable template
```

## Setup

### Prerequisites

- Python 3.11+
- [uv](https://docs.astral.sh/uv/) package manager
- Supabase project with pgvector and pgmq extensions enabled
- Tigris storage bucket
- OpenAI API key

### Install Dependencies

```bash
cd backend
uv sync --all-extras
```

### Configure Environment

```bash
cp .env.example .env
# Edit .env with your credentials
```

#### Required Environment Variables

| Variable                    | Description                               | Example                          |
| --------------------------- | ----------------------------------------- | -------------------------------- |
| `APP_ENV`                   | Environment mode                          | `development`                    |
| `APP_DEBUG`                 | Debug mode                                | `true`                           |
| `APP_VERSION`               | API version                               | `0.1.0`                          |
| `CORS_ORIGINS`              | Allowed CORS origins (comma-separated)    | `http://localhost:5173`          |
| `SUPABASE_URL`              | Supabase project URL                      | `https://xxx.supabase.co`        |
| `SUPABASE_PUBLISHABLE_KEY`  | Supabase anon key                         | `eyJ...`                         |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key                 | `eyJ...`                         |
| `TIGRIS_ACCESS_KEY_ID`      | Tigris S3 access key                      | `tid_...`                        |
| `TIGRIS_SECRET_ACCESS_KEY`  | Tigris S3 secret key                      | `tsec_...`                       |
| `TIGRIS_ENDPOINT_URL`       | Tigris S3 endpoint                        | `https://fly.storage.tigris.dev` |
| `TIGRIS_BUCKET_NAME`        | Tigris bucket name                        | `docorganizer-docs`              |
| `OPENAI_API_KEY`            | OpenAI API key                            | `sk-...`                         |
| `OPENAI_CHAT_MODEL`         | Classification model                      | `gpt-4o-mini`                    |
| `OPENAI_EMBEDDING_MODEL`    | Embedding model                           | `text-embedding-3-small`         |
| `DATABASE_URL`              | PostgreSQL connection (for vector search) | `postgresql://...`               |

### Run Database Migrations

Apply the SQL migrations to your Supabase database (via Supabase SQL Editor or `psql`):

```bash
# 1. Core tables (documents, ingestion_jobs, document_chunks, user_usage)
psql $DATABASE_URL -f migrations/001_ingestion_pipeline.sql

# 2. Vector search function
psql $DATABASE_URL -f migrations/002_search_function.sql

# 3. Search performance indexes
psql $DATABASE_URL -f migrations/003_search_performance.sql

# 4. Tags in search_vector, pg_trgm fuzzy search, search analytics
psql $DATABASE_URL -f migrations/004_search_tags_trgm_analytics.sql
```

### Run the Server

```bash
# From project root
make dev-backend    # Starts on http://localhost:8000

# Or directly
uv run uvicorn backend.app:app --reload --port 8000 --app-dir ..
```

### Run the Worker

```bash
# From project root
make dev-worker

# Or directly
PYTHONPATH=$(pwd) uv run python -m backend.worker
```

### Run Tests

```bash
# From project root
make test-backend

# Or directly
cd backend && uv run pytest tests/ -v
```

## API Reference

### Authentication

All endpoints except `/health` require a valid JWT in the `Authorization` header:

```
Authorization: Bearer <supabase_access_token>
```

### Endpoints

#### Health

| Method | Path      | Description                    | Auth |
| ------ | --------- | ------------------------------ | ---- |
| `GET`  | `/health` | Health check (status, version) | No   |

#### Auth

| Method | Path       | Description                                      |
| ------ | ---------- | ------------------------------------------------ |
| `GET`  | `/auth/me` | Get current user (id, email, email_confirmed_at) |

#### Upload

| Method | Path                      | Description                                               |
| ------ | ------------------------- | --------------------------------------------------------- |
| `POST` | `/upload/presign`         | Get presigned URL for direct S3 upload                    |
| `POST` | `/upload/check-duplicate` | Check SHA-256 hashes for duplicates                       |
| `POST` | `/upload/confirm`         | Confirm upload, create document record, enqueue ingestion |

**Presign Request:**

```json
{
  "filename": "invoice.pdf",
  "content_type": "application/pdf",
  "file_size": 245760,
  "sha256_hash": "abc123..."
}
```

**Confirm Request:**

```json
{
  "object_key": "user123/uuid/invoice.pdf",
  "filename": "invoice.pdf",
  "content_type": "application/pdf",
  "file_size": 245760,
  "sha256_hash": "abc123...",
  "title": "Invoice",
  "source": "Upload"
}
```

#### Documents

| Method   | Path                 | Description                                                                      |
| -------- | -------------------- | -------------------------------------------------------------------------------- |
| `GET`    | `/documents`         | List documents (query params: `limit`, `offset`, `status`, `category`, `search`) |
| `GET`    | `/documents/:id`     | Get single document                                                              |
| `PATCH`  | `/documents/:id`     | Update title, category, or tags                                                  |
| `DELETE` | `/documents/:id`     | Delete document (removes S3 file)                                                |
| `GET`    | `/documents/:id/url` | Get presigned download URL                                                       |

#### Jobs

| Method | Path                        | Description                 |
| ------ | --------------------------- | --------------------------- |
| `GET`  | `/jobs/:documentId/status`  | Latest ingestion job status |
| `GET`  | `/jobs/:documentId/history` | All jobs for a document     |

**Job status values:** `QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`

**Job stage values:** `FETCH`, `EXTRACT`, `CLASSIFY`, `EMBED`

#### Search

| Method | Path      | Description                                                        |
| ------ | --------- | ------------------------------------------------------------------ |
| `POST` | `/search` | Hybrid search (semantic + keyword + fuzzy) across user's documents |

**Request:**

```json
{
  "query": "tax return from last year",
  "limit": 10,
  "category": "Financial"
}
```

Queries can be in **any language** — the Query Understanding Service translates and expands them automatically (e.g., "Trouve mes documents fiscaux" → English keyword terms).

**Response:**

```json
{
  "query": "tax return from last year",
  "total": 3,
  "results": [
    {
      "document_id": "uuid",
      "title": "2025 Federal Tax Return",
      "filename": "tax_return_2025.pdf",
      "category": "Financial",
      "summary": "Federal tax return for 2025...",
      "tags": ["tax", "T4", "2025"],
      "snippet": "...matching text excerpt...",
      "score": 0.87
    }
  ]
}
```

**Search pipeline:** Query Understanding → Keyword Search (+ fuzzy fallback) + Vector Search → RRF Merge → Cross-encoder Rerank → Confidence Scoring → Analytics

#### Usage

| Method | Path     | Description                                              |
| ------ | -------- | -------------------------------------------------------- |
| `GET`  | `/usage` | User's resource usage (storage, documents, tokens, cost) |

## Ingestion Pipeline

The document processing pipeline runs asynchronously via PGMQ workers:

### Stages

1. **FETCH** -- Retrieve document record from database, verify existence
2. **EXTRACT** -- Generate a short-lived presigned GET URL and stream the file body straight into `lit parse - --format json` (LiteParse). No temp file, no full in-memory buffer. Token-aware chunking (tiktoken `cl100k_base`, 512 tokens / 64 overlap) preserves per-chunk page + bounding-box metadata. For images: if OCR produces ≤500 chars, falls back to **GPT-4o-mini Vision** which extracts text AND classifies in one call (the presigned URL is passed to OpenAI directly).
3. **CLASSIFY** -- Send first 500 words + filename to GPT-4o-mini for categorization (skipped if Vision fallback already classified):
   - Category (Financial, Legal, Medical, Technical, Educational, Personal, Business, Government, Other)
   - Document title, summary, tags, date, language
4. **EMBED** -- Generate 1536-dim vectors for each chunk using text-embedding-3-small (batches of 100)
5. **PERSIST** -- Store chunks + embeddings in `document_chunks` table (batches of 50 rows)
6. **REORGANIZE** -- Move S3 file to `user_id/category/document_id.ext` structure
7. **FINALIZE** -- Update document status to READY, store classification results, update usage stats

### Worker Configuration

```python
max_jobs = 3          # Concurrent document processing
job_timeout = 600     # 10 minutes per document
```

### Supported File Types

| MIME Type                                                                 | Extension  | Extraction Method                              |
| ------------------------------------------------------------------------- | ---------- | ---------------------------------------------- |
| `application/pdf`                                                         | .pdf       | LiteParse (text-layer first, OCR fallback)     |
| `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | .docx      | LiteParse (LibreOffice)                        |
| `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`       | .xlsx      | LiteParse (LibreOffice)                        |
| `image/png`                                                               | .png       | LiteParse OCR → GPT Vision fallback if ≤500 chars |
| `image/jpeg`                                                              | .jpg/.jpeg | LiteParse OCR → GPT Vision fallback if ≤500 chars |
| `image/heic`                                                              | .heic      | LiteParse OCR (Tesseract)                      |
| `text/plain`                                                              | .txt       | Plain-text fallback (1000-char chunks)         |
| `text/csv`                                                                | .csv       | Plain-text fallback                            |

**Max file size:** 100 MB

### Cost Tracking

Token usage is tracked per document and aggregated per user:

| Model                  | Rate              |
| ---------------------- | ----------------- |
| GPT-4o-mini (input)    | $0.15 / 1M tokens |
| GPT-4o-mini (output)   | $0.60 / 1M tokens |
| text-embedding-3-large | $0.13 / 1M tokens |

## Database Schema

### Tables

#### `documents`

Primary document metadata table with full-text search via `tsvector`.

Key columns: `id`, `user_id`, `title`, `filename`, `content_type`, `file_size`, `sha256_hash`, `object_key`, `status`, `category`, `summary`, `tags`, `document_date`, `language`, `tokens_used`, `estimated_cost`, `page_count`, `chunk_count`, `search_vector`

Indexes:

- `idx_documents_user_hash` — (user_id, sha256_hash) for deduplication
- `idx_documents_user_id` — user document listing
- `idx_documents_search_vector` — GIN index for full-text search
- `idx_documents_user_status_category` — composite index for search WHERE clause
- `idx_documents_ready` — partial index (status='READY') for search
- `idx_documents_title_trgm` — GIN trigram index for fuzzy title matching
- `idx_documents_tags_trgm` — GIN trigram index for fuzzy tag matching

#### `document_chunks`

Text chunks with vector embeddings for semantic search.

Key columns: `id`, `document_id`, `chunk_index`, `content`, `token_count`, `embedding` (vector(1536)), `embedding_model`, `meta` (JSONB)

Indexes:

- `idx_document_chunks_document_id` — chunk lookup by document
- `idx_document_chunks_embedding` — HNSW index for cosine similarity search

#### `ingestion_jobs`

Background job tracking with stage-level granularity.

Key columns: `id`, `document_id`, `status`, `stage`, `error_message`, `attempt`, `tokens_used`, `estimated_cost`, `started_at`, `completed_at`

Indexes:

- `idx_ingestion_jobs_document_id`
- `idx_ingestion_jobs_status`

#### `user_usage`

Per-user aggregate usage statistics.

Key columns: `user_id`, `storage_used`, `document_count`, `total_tokens_used`, `total_cost`

### Functions

- **`match_document_chunks(query_embedding, match_threshold, match_count, p_user_id)`** -- PL/SQL function for vector similarity search (legacy — superseded by inline SQL in search_service)

### Tables (Search Infrastructure)

#### `search_analytics`

Fire-and-forget search telemetry for data-driven improvements.

Key columns: `id`, `user_id`, `query`, `result_count`, `latency_ms`, `top_result_id`, `top_result_score`, `category_filter`, `embedding_source`, `created_at`

### Triggers

- **`trg_documents_search_vector`** -- Auto-updates `search_vector` tsvector column on document insert/update (weighted: title=A, summary=B, tags=C, filename=D)

## Error Handling

- All endpoints return standard HTTP status codes (200, 201, 204, 400, 401, 404, 500)
- Failed ingestion jobs store error messages and update document status to `FAILED`
- Workers increment `attempt` counters on retries
- Auth failures return 401 with descriptive messages

## OpenAPI Documentation

Interactive API docs available at `http://localhost:8000/api/docs` when running in development mode.
