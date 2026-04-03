# Architecture Patterns: AI Document Management SaaS

**Domain:** AI document management — split frontend/backend monorepo
**Researched:** 2026-04-03
**Overall Confidence:** HIGH (patterns verified against React Router 7 docs, FastAPI/pgvector ecosystem, OpenAI embedding docs)

---

## System Component Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│  Browser / PWA                                                      │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │  React Client (hydrated SSR, progressive enhancement)        │  │
│  │  - Document upload UI (presigned PUT, progress tracking)     │  │
│  │  - Search input + results rendering                          │  │
│  │  - Document library grid / detail view                       │  │
│  └──────────────────────────────────────────────────────────────┘  │
└──────────────────────────┬──────────────────────────────────────────┘
                           │  HTTP (SSR requests + form actions)
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│  /frontend  — React Router 7 SSR Node Server                       │
│                                                                     │
│  Responsibilities:                                                  │
│  - Server-side rendering of all pages                              │
│  - Session management (httpOnly cookies, Supabase Auth JWT)        │
│  - Route loaders: fetch document list/detail from Python backend   │
│  - Route actions: proxy mutations (presign, confirm, delete)       │
│  - Auth routes: login, signup, OAuth callback, logout              │
│  - Lightweight API routes: /api/presign, /api/health               │
│                                                                     │
│  Does NOT:                                                          │
│  - Call OpenAI directly                                            │
│  - Write to Supabase directly (except auth session table)          │
│  - Touch Tigris directly (passes presigned URLs from backend)      │
└──────────────────────────┬──────────────────────────────────────────┘
                           │  Internal HTTP (REST/JSON)
                           │  Authorization: Bearer {JWT}
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│  /backend  — Python FastAPI + ARQ Worker                           │
│                                                                     │
│  FastAPI (HTTP server — sync request/response layer):              │
│  - POST /uploads/presign     → signed Tigris PUT URL               │
│  - POST /uploads/confirm     → enqueue ingestion job               │
│  - GET  /documents           → list with status + metadata         │
│  - GET  /documents/{id}      → document detail + extracted fields  │
│  - DELETE /documents/{id}    → delete from Tigris + Supabase       │
│  - POST /search              → semantic search w/ metadata filters │
│  - GET  /jobs/{id}           → ingestion job status (for polling)  │
│  - GET  /health              → liveness/readiness                  │
│                                                                     │
│  ARQ Worker (async job processor — separate process):              │
│  - ingest_document(job_id)   → full pipeline execution             │
│  - retry_failed(job_id)      → requeue on transient failure        │
│                                                                     │
│  Shared:                                                           │
│  - Supabase client (document metadata, embeddings)                 │
│  - Tigris/boto3 client (raw document objects)                      │
│  - OpenAI client (AI calls, embedding calls)                       │
└───────┬────────────────────┬──────────────────────────────────────┘
        │                    │
        ▼                    ▼
┌───────────────┐   ┌────────────────────────────────────────────────┐
│  Tigris       │   │  Supabase (Postgres + pgvector)                │
│  (Object      │   │                                                │
│  Storage)     │   │  Tables:                                       │
│               │   │  - users (id, email, workspace_id, created_at) │
│  Objects:     │   │  - workspaces (id, name, owner_id)             │
│  {uid}/{docid}│   │  - documents (id, user_id, workspace_id,       │
│  /original.*  │   │              filename, type, status, storage_  │
│               │   │              key, mime_type, size, created_at, │
│  Presigned    │   │              summary, extracted_fields JSONB,  │
│  PUT for      │   │              tags text[])                      │
│  client       │   │  - document_chunks (id, document_id, chunk_i,  │
│  direct       │   │              content text, embedding vector,   │
│  upload       │   │              token_count)                      │
│               │   │  - ingestion_jobs (id, document_id, status,    │
└───────────────┘   │              stage, error, attempt, created_at,│
                    │              updated_at)                        │
                    │                                                │
                    │  Indexes:                                       │
                    │  - document_chunks: HNSW on embedding          │
                    │  - documents: btree on (user_id, status, type) │
                    │  - ingestion_jobs: btree on (document_id,      │
                    │    status)                                     │
                    │                                                │
                    │  RLS: all tables scoped to auth.uid()          │
                    └────────────────────────────────────────────────┘
```

---

## Data Flow: Upload → Searchable

### Phase 1 — Upload Initiation (Frontend → Backend → Tigris)

```
1. User selects file(s)  →  client JS submits to React Router action
2. Action (server side):
     POST /uploads/presign  { filename, mime_type, size, workspace_id }
     ← { presigned_put_url, storage_key, document_id }
3. Backend creates documents row with status = "pending_upload"
4. Client uploads file directly to Tigris presigned URL (PUT, no backend hop)
5. Client notifies action: upload complete
     POST /uploads/confirm  { document_id }
     ← { job_id }
6. Backend updates status = "queued", enqueues ARQ job
7. Action returns job_id to route; UI begins polling /jobs/{job_id}
```

**Why client-direct upload to Tigris?** Avoids streaming MB of binary through the Node SSR server and Python backend. Standard S3 presigned PUT pattern. Backend never touches file bytes in the hot path.

### Phase 2 — Ingestion Pipeline (Python ARQ Worker)

```
Job: ingest_document(job_id, document_id, storage_key)

Stage 1: FETCH
  - Download document bytes from Tigris to worker memory/tmp
  - Failure: Tigris unavailable → retry (3x, exponential backoff)
  - Record stage = "fetching" in ingestion_jobs

Stage 2: EXTRACT
  - PDF text:   PyMuPDF (fitz) for digital PDFs
  - Scanned PDF / images:  GPT-4o vision (send page images, get text back)
  - Word / plain text:  direct extraction
  - Failure: extraction returns empty → fallback to GPT-4o vision
  - Hard failure: mark status = "failed_extraction", stop pipeline
  - Record stage = "extracting"

Stage 3: CHUNK
  - Split extracted text into chunks of ~512 tokens with 64-token overlap
  - Skip chunk if < 20 tokens (noise)
  - Assign chunk_index to each piece
  - Record stage = "chunking"

Stage 4: AI PROCESSING  (parallelized — three concurrent OpenAI calls)
  - classify(text[:4000])  →  document_type (invoice, contract, medical, etc.)
  - extract_fields(text[:4000])  →  JSONB { date, amount, parties, expiry, … }
  - summarize(text[:4000])  →  2-3 sentence plain-language summary
  - Failure: OpenAI 429 or 5xx → retry up to 5x with exponential backoff + jitter
  - Hard failure after retries: mark status = "failed_ai", partial data saved
  - Record stage = "processing"

Stage 5: EMBED
  - Call text-embedding-3-small for each chunk (batch API calls, up to 100/request)
  - Returns 1536-dim float32 vectors
  - Failure: retry 3x → hard failure marks status = "failed_embedding"
  - Record stage = "embedding"

Stage 6: INDEX
  - Upsert document_chunks rows: (document_id, chunk_index, content, embedding)
  - Update documents row: status="ready", type, summary, extracted_fields, tags
  - Failure: Supabase connectivity → retry 3x → hard failure
  - Record stage = "indexing"

Stage 7: COMPLETE
  - Update ingestion_jobs: status="complete", updated_at
  - Update documents: indexed_at timestamp
```

**Total pipeline latency estimate (1-page document):**

- Fetch: ~200ms
- Extract: ~100ms (PyMuPDF) or ~2s (GPT-4o vision)
- AI processing (parallel): ~1.5–3s
- Embedding (1-3 chunks): ~200ms
- Index: ~100ms
- **Total: ~2–5s digital PDF, ~4–8s scanned image**

### Phase 3 — Retrieval (Semantic Search)

```
1. User types query  →  React Router loader calls backend
     POST /search  {
       query: "my lease agreement from 2023",
       workspace_id,
       filters: { type?, date_from?, date_to?, source? },
       limit: 20
     }

2. Backend:
   a. Embed query: text-embedding-3-small(query) → 1536-dim vector
   b. pgvector ANN search:
        SELECT d.*, dc.content as snippet,
               (dc.embedding <=> $query_vec) as distance
        FROM document_chunks dc
        JOIN documents d ON d.id = dc.document_id
        WHERE d.workspace_id = $workspace_id
          AND d.status = 'ready'
          AND (d.type = $type_filter OR $type_filter IS NULL)
          AND (d.created_at >= $date_from OR $date_from IS NULL)
        ORDER BY dc.embedding <=> $query_vec
        LIMIT 20
   c. Deduplicate: one result per document (keep highest-scoring chunk)
   d. Rank: 1 - distance = confidence score
   e. Return: documents with snippet, score, type, summary

3. Frontend loader returns results → route renders ranked list
```

**Hybrid search (later phase):** Combine vector similarity with Postgres full-text search (`ts_rank`) using RRF (Reciprocal Rank Fusion) for better precision on exact-match queries.

---

## React Router 7 Server Actions / Loaders Pattern

React Router 7 route modules export `loader` (GET) and `action` (POST/PUT/DELETE). All server-side code runs in the Node SSR process. The pattern for document operations:

### Route: `/documents` (document library)

```typescript
// app/routes/documents.tsx

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await requireSession(request);           // throws redirect if unauthed
  const res = await backendClient.get("/documents", {
    headers: { Authorization: `Bearer ${session.token}` },
    params: { workspace_id: session.workspaceId, page, status: "ready" }
  });
  return data({ documents: res.data });
}

export default function DocumentsPage() {
  const { documents } = useLoaderData<typeof loader>();
  return <DocumentLibrary documents={documents} />;
}
```

### Route: `/documents/upload` (upload + presign action)

```typescript
// app/routes/documents.upload.tsx

export async function action({ request }: ActionFunctionArgs) {
  const session = await requireSession(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "presign") {
    const res = await backendClient.post(
      "/uploads/presign",
      {
        filename: formData.get("filename"),
        mime_type: formData.get("mime_type"),
        size: Number(formData.get("size")),
        workspace_id: session.workspaceId,
      },
      { headers: authHeader(session) },
    );
    return data({ presign: res.data }); // presigned_put_url, document_id, job_id
  }

  if (intent === "confirm") {
    const res = await backendClient.post(
      "/uploads/confirm",
      {
        document_id: formData.get("document_id"),
      },
      { headers: authHeader(session) },
    );
    return data({ job: res.data });
  }
}
```

**Key patterns:**

- `requireSession(request)` — validates session cookie, redirects to `/login` if missing. Lives in `app/lib/auth.server.ts`.
- `backendClient` — pre-configured Axios/fetch instance with base URL from `process.env.BACKEND_URL`. Lives in `app/lib/backend.server.ts`. Only imported in `.server.ts` files.
- `intent` field — single action handler that dispatches by intent value (standard React Router multi-intent pattern).
- Server-only files suffix: `*.server.ts` — excluded from client bundle by Vite.

### Route: `/search` (semantic search)

```typescript
// app/routes/search.tsx

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await requireSession(request);
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";
  if (!q.trim()) return data({ results: [] });

  const res = await backendClient.post(
    "/search",
    {
      query: q,
      workspace_id: session.workspaceId,
      filters: extractFilters(url.searchParams),
      limit: 20,
    },
    { headers: authHeader(session) },
  );

  return data({ results: res.data.results, query: q });
}
```

**Search is a loader, not an action** — results are bookmarkable via URL query params (`/search?q=lease+2023`). This enables browser history, sharing, and SSR pre-rendering.

---

## API Surface: Frontend → Python Backend

All endpoints scoped to authenticated user. Backend validates JWT from `Authorization: Bearer <token>` header on every request. Token is the Supabase Auth JWT; backend validates against Supabase JWT secret.

| Method | Path               | Request                                           | Response                                           | Notes                                 |
| ------ | ------------------ | ------------------------------------------------- | -------------------------------------------------- | ------------------------------------- |
| POST   | `/uploads/presign` | `{filename, mime_type, size, workspace_id}`       | `{presigned_put_url, storage_key, document_id}`    | URL expires in 15min                  |
| POST   | `/uploads/confirm` | `{document_id}`                                   | `{job_id, status: "queued"}`                       | Triggers async job                    |
| GET    | `/documents`       | params: `workspace_id, page, limit, status, type` | `{documents: [], total, page}`                     | Paginated                             |
| GET    | `/documents/{id}`  | —                                                 | `{document, extracted_fields, tags, chunks_count}` |                                       |
| DELETE | `/documents/{id}`  | —                                                 | `{deleted: true}`                                  | Deletes Tigris object + Supabase rows |
| POST   | `/search`          | `{query, workspace_id, filters, limit}`           | `{results: [{document, snippet, score}]}`          |                                       |
| GET    | `/jobs/{id}`       | —                                                 | `{job_id, status, stage, error, progress_pct}`     | For upload polling                    |
| GET    | `/health`          | —                                                 | `{status: "ok", version}`                          |                                       |

**Auth flow:** Supabase Auth handles user identity on the frontend (login/signup). After auth, frontend stores JWT in session cookie (httpOnly). Every backend call from React Router server includes the JWT in `Authorization` header. Backend verifies JWT signature without calling Supabase on each request (stateless verification using Supabase JWT secret).

---

## Ingestion Pipeline Failure Modes

| Stage                         | Failure Mode            | Severity  | Behavior                                                                                    |
| ----------------------------- | ----------------------- | --------- | ------------------------------------------------------------------------------------------- |
| Fetch from Tigris             | Object not found        | Hard      | `failed` — storage key mismatch, reject                                                     |
| Fetch from Tigris             | Network timeout         | Transient | Retry 3x, 2s/4s/8s backoff                                                                  |
| Text extraction (PyMuPDF)     | Corrupt PDF             | Soft      | Fallback to GPT-4o vision                                                                   |
| Text extraction (GPT-4o)      | API error               | Transient | Retry 5x with jitter                                                                        |
| Text extraction               | Empty result            | Hard      | `failed_extraction` — no content to embed                                                   |
| AI classify/extract/summarize | Rate limit 429          | Transient | Retry 5x, exponential + jitter                                                              |
| AI calls                      | Context length exceeded | Soft      | Truncate input to 8k tokens, retry                                                          |
| AI calls                      | Model unavailable       | Transient | Retry 3x, fail after                                                                        |
| Embedding                     | API error               | Transient | Retry 3x                                                                                    |
| Embedding                     | Dimension mismatch      | Hard      | Schema validation catches before upsert                                                     |
| Supabase upsert               | Connection lost         | Transient | Retry 3x                                                                                    |
| Supabase upsert               | RLS violation           | Hard      | Bug — user_id missing in query                                                              |
| Worker crash mid-job          | Any                     | Recovery  | Job status stays "in_progress"; supervision re-queues stale jobs (> 10min in "in_progress") |

**Dead letter handling:** After max retries, job status = `failed`, error message stored. UI shows failed status with retry affordance. Manual retry resets attempt counter.

---

## Supabase Schema (Reference)

```sql
-- Core document record
CREATE TABLE documents (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id  uuid NOT NULL,
  filename      text NOT NULL,
  storage_key   text NOT NULL UNIQUE,
  mime_type     text NOT NULL,
  size_bytes    bigint,
  status        text NOT NULL DEFAULT 'pending_upload',
  document_type text,                      -- AI-inferred: invoice, contract, etc.
  summary       text,
  extracted_fields jsonb DEFAULT '{}',
  tags          text[] DEFAULT '{}',
  source        text DEFAULT 'upload',     -- upload | gmail | drive | dropbox
  created_at    timestamptz DEFAULT now(),
  indexed_at    timestamptz
);

-- Vector chunks (one per semantic chunk, not per document)
CREATE TABLE document_chunks (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id   uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index   int NOT NULL,
  content       text NOT NULL,
  token_count   int,
  embedding     vector(1536),             -- text-embedding-3-small dimensions
  created_at    timestamptz DEFAULT now()
);

-- Job tracking
CREATE TABLE ingestion_jobs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id   uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  status        text NOT NULL DEFAULT 'queued',  -- queued|in_progress|complete|failed|*
  stage         text,                             -- fetch|extract|chunk|process|embed|index
  attempt       int DEFAULT 0,
  error         text,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

-- Indexes
CREATE INDEX ON documents (user_id, status, document_type);
CREATE INDEX ON documents (workspace_id, created_at DESC);
CREATE INDEX ON document_chunks (document_id, chunk_index);
CREATE INDEX ON document_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
CREATE INDEX ON ingestion_jobs (document_id, status);

-- RLS
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_owns_documents" ON documents
  USING (user_id = auth.uid());
CREATE POLICY "chunks_via_documents" ON document_chunks
  USING (document_id IN (SELECT id FROM documents WHERE user_id = auth.uid()));
CREATE POLICY "jobs_via_documents" ON ingestion_jobs
  USING (document_id IN (SELECT id FROM documents WHERE user_id = auth.uid()));
```

---

## Build Order Implications

Phases must respect these hard dependencies. Items at the same level can be built in parallel.

```
Level 0 — External services (pre-requisite, not built but configured):
  ├── Supabase project: schema applied, Auth enabled, JWT secret noted
  ├── Tigris bucket: created, CORS rules set, IAM credentials provisioned
  └── OpenAI: API key, org limits set

Level 1 — Scaffold cleanup (blocks everything):
  ├── Frontend: fix typecheck (duplicate generated types, missing welcome import)
  ├── Frontend: replace scaffold home route with real shell
  └── Backend: remove hello.py, add real pyproject.toml deps (FastAPI, ARQ, Redis, pydantic-settings, supabase-py, boto3, openai, pymupdf)

Level 2 — Auth foundation (blocks document features):
  ├── Frontend: Session management (requireSession, cookie store, Supabase Auth client)
  ├── Frontend: Auth routes (/login, /signup, /oauth/callback, /logout)
  ├── Backend: JWT validation middleware (verify Supabase JWT, extract user_id)
  └── Backend: backendClient in frontend (base URL, auth header injection)

Level 3 — Storage integration (blocks upload + ingestion):
  ├── Backend: Tigris/boto3 client + presign endpoint
  ├── Backend: Supabase client + documents CRUD
  └── Frontend: Upload route with presign → direct upload → confirm flow

Level 4 — Ingestion pipeline (blocks search):
  ├── Backend: ARQ worker + Redis queue setup
  ├── Backend: Fetch + text extraction stage (PyMuPDF + GPT-4o vision fallback)
  ├── Backend: AI processing stage (classify + extract + summarize)
  ├── Backend: Embedding stage (text-embedding-3-small batch calls)
  └── Backend: Index stage (pgvector upsert, document status update)

Level 5 — Document library UI (parallel with Level 4, depends on Level 3):
  ├── Frontend: /documents loader → document list with status
  ├── Frontend: Document detail route
  └── Frontend: Ingestion status polling (job progress)

Level 6 — Search (depends on Level 4):
  ├── Backend: /search endpoint (embed query, pgvector ANN, dedup, rank)
  └── Frontend: /search route (loader-driven, URL params for bookmarkability)

Level 7 — Cloud sync connectors (parallel workstream, depends on Level 4):
  ├── Backend: Gmail OAuth + attachment ingestion
  └── Backend: Google Drive / Dropbox / OneDrive sync workers
```

**Critical path:** Levels 0 → 1 → 2 → 3 → 4 → 6 (auth → upload → ingest → search).

Levels 5 and 7 are off the critical path — the library UI can show placeholder states while ingestion is being built, and cloud sync is an independent workstream that reuses the ingestion pipeline.

---

## Anti-Patterns to Avoid

### Streaming document bytes through the backend API server

**What goes wrong:** Client → React Router action → Python FastAPI → Tigris is a 2-hop transfer for every uploaded file. At 10MB PDFs this saturates the backend on concurrent uploads.
**Instead:** Presigned PUT from client directly to Tigris. Backend only handles metadata.

### Synchronous AI processing in the request handler

**What goes wrong:** POST /uploads/confirm triggers AI pipeline synchronously and holds the HTTP connection open for 5–10s. One stalled OpenAI call starves the thread pool.
**Instead:** Confirm endpoint returns immediately with job_id; all AI work happens in the ARQ worker process. Frontend polls /jobs/{id}.

### One embedding per document

**What goes wrong:** A 40-page contract stored as a single 6000-token embedding loses intra-document resolution. Query "what is the penalty clause?" returns the whole document at mediocre relevance.
**Instead:** Chunk documents into 512-token segments with overlap, embed each chunk, return the most relevant chunk's surrounding text as the result snippet.

### Calling OpenAI from the React Router SSR server

**What goes wrong:** API key exposed in Node process env accessible via SSR debug endpoints. Rate limits hit by web request concurrency rather than controlled by a queue.
**Instead:** All OpenAI calls routed through Python backend only. Frontend never holds the OpenAI API key.

### RLS bypassed by backend using service_role key for all queries

**What goes wrong:** Service role bypasses RLS. A bug in user_id scoping exposes all users' documents.
**Instead:** Backend uses the **anon key + user JWT** for document reads/writes (RLS enforces tenant isolation). Service role only for administrative operations (migrations, background cleanup).

---

## Sources

- React Router 7 documentation — loaders, actions, server-only modules pattern (HIGH confidence)
- pgvector HNSW indexing parameters — official extension docs (HIGH confidence)
- OpenAI text-embedding-3 dimensions and batch API — OpenAI API reference (HIGH confidence)
- FastAPI + ARQ async background tasks pattern — FastAPI docs + ARQ README (MEDIUM confidence — ARQ version compatibility needs verification at implementation time)
- Tigris S3-compatible presigned URL pattern — S3 SDK documentation (HIGH confidence)
- Supabase RLS + Auth JWT validation pattern — Supabase docs (HIGH confidence)
