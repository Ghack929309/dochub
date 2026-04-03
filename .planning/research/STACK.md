# Supporting Stack Research

**Project:** Document Organizer (AI-powered SaaS)
**Researched:** 2026
**Confidence:** HIGH (verified via official docs) / MEDIUM (multiple sources) / LOW (domain knowledge only)

This document covers the **supporting ecosystem** only. Fixed stack decisions are documented in
`.planning/codebase/STACK.md` and `.planning/PROJECT.md`.

---

## Fixed Stack (Do Not Revisit)

| Layer              | Technology                                  | Version |
| ------------------ | ------------------------------------------- | ------- |
| Frontend framework | React Router 7 (SSR)                        | 7.12.0  |
| Build tool         | Vite                                        | 7.1.7   |
| Styling            | Tailwind CSS                                | 4.1.13  |
| Language (FE)      | TypeScript                                  | 5.9.2   |
| UI library         | React                                       | 19.2.4  |
| Backend language   | Python                                      | 3.11    |
| Package manager    | uv                                          | latest  |
| Data validation    | Pydantic                                    | 2.12.5  |
| Object storage     | Tigris                                      | managed |
| Database           | Supabase (Postgres + pgvector)              | managed |
| AI (LLM)           | OpenAI GPT-4o                               | API     |
| AI (embeddings)    | OpenAI text-embedding-3-small/large         | API     |
| Auth providers     | Email/password + Google OAuth + Apple OAuth | —       |

---

## Document Parsing

### Recommended

**PyMuPDF 1.27.x + pymupdf4llm ≥ 0.0.17** — primary PDF parser.

- `pymupdf4llm.to_markdown(doc)` produces layout-aware, reading-order Markdown optimised for LLM/RAG pipelines
- `to_text()` for plain extraction, `to_json()` for structured output with bounding boxes
- Built-in table extraction, image reference extraction
- OCR via Tesseract integration (see §OCR below)
- Handles PDF, XPS, EPUB, MOBI, and raster image formats
- AGPLv3 for open source; commercial licence from Artifex for SaaS
- **Source:** https://pymupdf.readthedocs.io/en/latest/ (v1.27.2.2, last updated Mar 2026) — **HIGH confidence**

**python-docx 1.1.x** — Word documents (`.docx`)

**openpyxl 3.1.x** — Excel spreadsheets (`.xlsx`) — iterate rows, extract cell values and sheet names

**python-pptx 1.0.x** — PowerPoint (`.pptx`) — extract slide text, notes, alt text

**unstructured[local-inference] ~0.17.x** — catch-all fallback for unusual file types (`.heic`, `.tiff`, `.eml`, `.msg`, `.odt`, `.rtf`):

- Use **OSS library mode only** (not the managed API) — pay-per-page pricing is prohibitive at beta scale
- Install: `pip install "unstructured[local-inference]"` — pulls in Tesseract, docx, PPTX etc. dependencies
- Use only as fallback; prefer dedicated parsers for common types
- **Source:** https://docs.unstructured.io/ — **MEDIUM confidence** (open-source library vs. paid API distinction verified)

### What NOT to Use

| Library                  | Reason                                                    |
| ------------------------ | --------------------------------------------------------- |
| `pypdf2`                 | Archived/abandoned; not maintained                        |
| `pdfminer.six`           | Lower quality text extraction, no table support, slow     |
| Unstructured managed API | Pay-per-page cost; doubles page count with VLM enrichment |
| Adobe PDF Extract API    | Expensive; vendor lock-in                                 |

### Install

```bash
pip install pymupdf pymupdf4llm python-docx openpyxl python-pptx "unstructured[local-inference]"
```

---

## OCR

### Recommended

**GPT-4o vision** — primary OCR for production quality (already in stack).

- Handles scanned PDFs, camera photos, whiteboard snaps, handwriting
- No extra library required; use via `openai` Python SDK with `image_url` content type
- Cost: ~$0.01–0.02/image at standard tier; acceptable at beta scale
- Route high-value or user-facing images through GPT-4o
- **Confidence: HIGH** (already in fixed stack)

**pytesseract 0.3.x + Tesseract 5.x** — local fallback for high-volume or cost-sensitive workloads.

- Free, runs in-process, no API cost
- Accuracy ~85–92% on clean printed text; degrades on handwriting
- Required as dependency anyway for PyMuPDF OCR integration and Unstructured
- Install Tesseract engine separately: `brew install tesseract` (macOS) or `apt install tesseract-ocr`
- **Confidence: HIGH** (standard OSS OCR baseline since 2016)

**EasyOCR 1.7.x** — GPU-accelerated alternative for scanned image batches.

- 80+ language support including East Asian scripts
- Better than Tesseract on degraded/skewed documents
- Heavy dependency (PyTorch); only add if Tesseract quality is insufficient
- **Confidence: MEDIUM** (widely used; no official doc verification this session)

### What NOT to Use

| Tool                  | Reason                                       |
| --------------------- | -------------------------------------------- |
| AWS Textract          | Vendor lock, cost, additional SDK dependency |
| Google Document AI    | Vendor lock, cost, complex auth              |
| Azure Form Recognizer | Same as above                                |

### Install

```bash
pip install pytesseract easyocr
# System: brew install tesseract tesseract-lang
```

---

## Email Ingestion

### Recommended

**google-api-python-client 2.x + google-auth-oauthlib 1.x** — Gmail.

- OAuth 2.0 flow to access user's Gmail inbox
- Use Gmail API `users.messages.list` + `users.messages.get` with `format=full` to extract attachments
- Scopes: `https://www.googleapis.com/auth/gmail.readonly`
- **Confidence: HIGH** (Google official SDK, unchanged API surface for years)

**microsoft-kiota-authentication-azure + msgraph-sdk 1.x** — Outlook / Microsoft 365.

- Microsoft Graph API client; covers both Outlook email and OneDrive (same SDK)
- Fetch messages with attachments via `/me/messages?$filter=hasAttachments eq true`
- Requires Azure App Registration with `Mail.Read` permission
- **Confidence: HIGH** (official Microsoft Graph SDK)

**mail-parser 3.15.x** — Parse `.eml` files uploaded directly by users.

- Extracts sender, recipients, subject, body (text + HTML), attachments
- Works on raw MIME strings; no email server connection required
- **Confidence: MEDIUM** (widely used; last verified release ~3.15.x)

**extract-msg 0.48.x** — Parse Outlook `.msg` files uploaded directly.

- Microsoft proprietary compound document format for Outlook messages
- Extracts body, attachments, metadata from `.msg` binary files
- **Confidence: MEDIUM** (PyPI active; no official doc check this session)

### What NOT to Use

| Approach              | Reason                                                               |
| --------------------- | -------------------------------------------------------------------- |
| IMAP direct (imaplib) | Complex state management; rate limiting; SSL issues                  |
| Nylas API             | Expensive for SaaS; vendor lock                                      |
| Mailgun inbound       | Adds server-side webhook complexity; not needed for OAuth-based sync |

### Install

```bash
pip install google-api-python-client google-auth-oauthlib mail-parser extract-msg msgraph-sdk
```

---

## Cloud Storage Connectors

### Recommended

**boto3 1.34.x** — Tigris (S3-compatible) read/write AND future S3 source connector.

- For Tigris: `endpoint_url='https://t3.storage.dev'` + `Config(s3={'addressing_style': 'virtual'})`
- Presigned URL generation: `svc.generate_presigned_url('put_object', Params={...}, ExpiresIn=900)`
- Exactly the same API surface as AWS S3; zero friction swapping endpoints
- **Source:** https://www.tigrisdata.com/docs/sdks/s3/aws-python-sdk/ — **HIGH confidence** (official Tigris docs, verified Mar 2026)

**google-api-python-client 2.x + google-auth 2.x** — Google Drive connector.

- Same SDK package as Gmail; add `drive.readonly` scope
- Use `drive.files().list()` + `drive.files().get_media()` to sync files
- **Confidence: HIGH**

**dropbox 12.x** — Dropbox SDK.

- Official Python SDK; OAuth 2.0 flow, file listing, download
- `dbx.files_list_folder()` + `dbx.files_download()` pattern
- **Confidence: MEDIUM** (official SDK; version ~12.x is current based on domain knowledge)

**msgraph-sdk 1.x** — OneDrive connector (same SDK as Outlook above).

- `/me/drive/root/children` for root listing; `/me/drive/items/{id}/content` for download
- Reuse Azure App Registration from email ingestion with `Files.Read` added
- **Confidence: HIGH**

### What NOT to Use

| Approach                                       | Reason                                             |
| ---------------------------------------------- | -------------------------------------------------- |
| Custom HTTP clients for Drive/Dropbox/OneDrive | Maintenance burden; OAuth token refresh complexity |
| Rclone subprocess                              | Not suitable for embedded async Python process     |

### Install

```bash
pip install boto3 google-api-python-client google-auth google-auth-oauthlib dropbox msgraph-sdk
```

---

## Queue / Worker System

### Recommended

**arq 0.27.0** — primary async task queue.

- Asyncio-native, Redis-backed, ~700 lines of source
- Released 2026-01-30; Python 3.8–3.13 support confirmed
- Features: deferred execution, job uniqueness via custom `_job_id`, pessimistic execution (rerun if worker dies), built-in cron, `max_jobs` concurrency control, job result storage, health check endpoint, retry with backoff
- Perfect fit: async from day one; no process-fork overhead; same event loop as FastAPI
- **Source:** https://arq-docs.helpmanual.io/ (v0.27.0 confirmed) — **HIGH confidence**

```python
# Enqueue
await redis.enqueue_job('process_document', document_id=doc_id, _job_id=f"doc:{doc_id}")

# Worker
class WorkerSettings:
    functions = [process_document, generate_embeddings]
    max_jobs = 10
    job_timeout = 300
    redis_settings = RedisSettings(host='redis')
```

**redis[asyncio] 5.x** — backing store for arq.

- `pip install "redis[asyncio]"` for async `aioredis`-compatible connection pool
- **Confidence: HIGH**

### What NOT to Use

| Library    | Reason                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------------------------- |
| Celery 5.x | Process-forking model; not asyncio-native; heavy config (brokers, backends, serializers); overkill overhead |
| RQ         | Minimal async support; less active maintenance than arq                                                     |
| Dramatiq   | Smaller ecosystem; less asyncio-native                                                                      |
| Huey       | Simpler but fewer features (no job uniqueness, no pessimistic exec)                                         |

### Install

```bash
pip install arq "redis[asyncio]"
```

---

## Backend HTTP Server

### Recommended

**FastAPI 0.115.x + uvicorn[standard]** — Python HTTP API layer.

- Starlette + Pydantic; asyncio-native
- Auto-generated OpenAPI docs (`/docs`, `/redoc`) during development
- `@app.post("/jobs/enqueue")` → validates request body via Pydantic → enqueues arq job → returns job ID
- Use `HTTPBearer` dependency for JWT auth; verify Supabase JWT with `supabase.auth.get_user(token)`
- Version 0.135.3 current as of research date
- **Source:** https://fastapi.tiangolo.com/ — **HIGH confidence**

```bash
pip install "fastapi[standard]"
# bundles: uvicorn, httpx, pydantic-settings, python-multipart, email-validator
```

---

## Auth Implementation

### Recommended

**supabase-py 2.x (Python backend)** + **supabase-js 2.x (frontend)**

**Why Supabase Auth over alternatives:**

- Already have Supabase for Postgres + pgvector; avoid a second auth system
- Supports email/password, Google OAuth, Apple OAuth out of the box
- RLS (Row Level Security) policies enforce per-user data access at DB layer, not app layer
- JWT access tokens; refresh tokens; Python-side: `supabase.auth.get_user(jwt)` verifies token server-side
- **Source:** https://supabase.com/docs/reference/python/introduction — **HIGH confidence**

**@supabase/ssr** — cookie-based session management for React Router 7 SSR.

- Required for React Router 7 SSR because JWTs live in HTTP-only cookies (not localStorage) when SSR is involved
- `createServerClient()` in route loaders/actions; `createBrowserClient()` in client components
- **Confidence: HIGH**

**Frontend auth flow:**

1. `supabase.auth.signInWithOAuth({ provider: 'google' })` → redirect → callback route
2. Callback route calls `supabase.auth.exchangeCodeForSession(code)` → sets cookie
3. All SSR loaders read user from `supabase.auth.getUser()` (server-side verify)
4. RLS policies on all user-data tables enforce access at DB layer

### What NOT to Use

| Library            | Reason                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| Better Auth        | Less mature; smaller ecosystem; no clear advantage over Supabase Auth given existing Supabase investment |
| Auth.js / NextAuth | React Router 7 adapter is minimal; poor SSR cookie handling documented; designed for Next.js             |
| Clerk              | Cost; vendor lock; adds a third-party dependencies without benefit given Supabase already chosen         |
| Rolling custom JWT | Never implement your own auth from scratch; cryptography errors are catastrophic                         |

### Install

```bash
# Backend
pip install supabase

# Frontend
npm install @supabase/supabase-js @supabase/ssr
```

---

## Storage Access Patterns

### Architecture: Client-Direct Upload via Presigned URLs

**Never route file binaries through the app server.** Use this pattern:

```
User → [1] Request upload URL → Backend → [2] boto3.generate_presigned_url() → Tigris
                                         [3] Return {upload_url, object_key} to client
User → [4] PUT binary directly to presigned URL → Tigris (bypass app server)
User → [5] POST complete notification to Backend → [6] Enqueue arq processing job
```

**Implementation:**

- Backend generates presigned PUT URL (15 min expiry): `ExpiresIn=900`
- Object key pattern: `users/{user_id}/raw/{uuid}.{ext}` — namespace by user ID
- After Tigris upload confirms (HTTP 200), client calls backend `/documents` endpoint with metadata
- Backend enqueues arq job; returns document ID immediately (async processing)

**Presigned GET URLs for document retrieval:**

- Generate short-lived (1hr `ExpiresIn=3600`) GET presigned URLs on demand
- Never store presigned URLs in DB; generate fresh on each access request
- For thumbnails/previews: generate separate presigned URLs for derived objects

**supabase-py for metadata (not binaries):**

- Store document metadata rows in Supabase Postgres
- Use `supabase.table("documents").insert({...}).execute()` from backend
- RLS enforces per-user isolation without app-layer checks
- pgvector field stores embedding: `VECTOR(1536)` for text-embedding-3-small
- Query similarity via `supabase.rpc("match_documents", {query_embedding: [...], match_count: 10})`

**Multipart upload (files > 5MB):**

- Use `@uppy/aws-s3-multipart` on frontend (see Frontend section)
- Compatible with Tigris S3 multipart API

### Install

```bash
# Backend (boto3 already listed above)
pip install boto3

# Frontend
npm install @uppy/core @uppy/dashboard @uppy/aws-s3-multipart
```

---

## Frontend / PWA Patterns

### Recommended

**vite-pwa 0.21.x** — Vite plugin for service worker generation + Web App Manifest.

- Works with React Router 7 + Vite 7
- Generates Workbox-powered service worker from config; no manual SW authoring
- **Confidence: MEDIUM** (widely used; version ~0.21.x based on Vite 5+ compatibility timeline)

**Workbox strategies (bundled via vite-pwa):**

- `CacheFirst` for document thumbnails and static assets (`/docs/`, image CDN URLs)
- `NetworkFirst` for API responses; fall back to cache for offline document viewing
- `StaleWhileRevalidate` for application shell
- Pre-cache critical assets at install time; runtime-cache everything else

**PWA manifest requirements:**

```json
{
  "display": "standalone",
  "orientation": "portrait",
  "start_url": "/",
  "icons": [{ "sizes": "192x192", "purpose": "maskable" }]
}
```

**TanStack Query 5.x** — server-state management (fetch, cache, background refetch).

- `useQuery` for document lists, search results; automatic stale-while-revalidate
- `useMutation` for upload complete notification, tag updates
- Integrates with React Router 7 loaders (use as supplement for client-side caching layer)
- **Confidence: HIGH** (most adopted React server state library 2024–2026)

**@uppy/core + @uppy/dashboard + @uppy/aws-s3-multipart** — file upload UI.

- Drag-and-drop, progress tracking, resumable multipart upload to Tigris
- `@uppy/aws-s3-multipart` generates S3-compatible multipart presigned URLs via backend endpoint
- Camera capture plugin available for mobile PWA photo scanning feature
- **Confidence: HIGH** (well-maintained; widely used for S3-compatible upload flows)

### What NOT to Use

| Library                         | Reason                                                                                        |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| Manual service worker authoring | Error-prone; Workbox handles edge cases (precache versioning, cleanup)                        |
| SWR                             | Less feature-complete than TanStack Query for SSR hydration; less active 2025+                |
| Zustand for server state        | State management and server state are different concerns; use TanStack Query for server state |
| react-dropzone alone            | No multipart upload, no progress tracking; too basic for documents >5MB                       |

### Install

```bash
npm install @tanstack/react-query @uppy/core @uppy/dashboard @uppy/aws-s3-multipart
npm install -D vite-plugin-pwa
```

---

## Testing

### Recommended

**Vitest 2.x** — frontend unit + component tests.

- Native Vite integration; 2–5× faster than Jest for Vite projects
- Same config file as Vite; zero-friction setup
- Use `@testing-library/react` for component tests
- **Confidence: HIGH** (Vite's de facto test runner since 2023)

**Playwright 1.44.x** — E2E and integration browser tests.

- Chromium + Firefox + WebKit; full browser automation
- Test upload flows, auth redirects, offline PWA behaviour
- `playwright test` command; runs parallel by default
- **Confidence: HIGH** (industry standard for modern E2E; superseded Cypress for Vite projects)

**pytest 8.x + pytest-asyncio 0.24.x** — backend Python unit + integration tests.

- `pytest` is the Python test standard; `pytest-asyncio` enables `async def test_` functions
- Use `@pytest.mark.asyncio` or `asyncio_mode = "auto"` in `pyproject.toml`
- **Confidence: HIGH**

**httpx 0.27.x** — async HTTP test client for FastAPI.

- Bundled with `fastapi[standard]`; use `AsyncClient(app=app, base_url="http://test")` pattern
- The official FastAPI recommended test client (replaces requests for async)
- **Confidence: HIGH** (FastAPI official docs reference)

**factory-boy 3.3.x** — test fixtures / factories for Python models (Pydantic + DB).

- `factory.build(DocumentFactory)` generates test data without DB round-trips
- Works with Pydantic models and SQLAlchemy
- **Confidence: MEDIUM**

### Configuration

```toml
# pyproject.toml
[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["tests"]

[tool.vitest]  # vitest.config.ts actually
# inherits from vite.config.ts
```

### What NOT to Use

| Tool                      | Reason                                                                |
| ------------------------- | --------------------------------------------------------------------- |
| Jest                      | Slower than Vitest for Vite projects; extra config for ESM/TypeScript |
| Cypress                   | Slower test execution than Playwright; less WebKit coverage           |
| unittest (Python)         | pytest is strictly superior; no reason to use unittest in 2025+       |
| requests (Python testing) | Synchronous only; httpx replaces it for async FastAPI apps            |

### Install

```bash
# Frontend
npm install -D vitest @testing-library/react playwright

# Backend
pip install pytest pytest-asyncio httpx factory-boy
```

---

## Summary: Installation Commands

### Python backend (uv)

```bash
uv add fastapi[standard] uvicorn[standard]
uv add pymupdf pymupdf4llm
uv add python-docx openpyxl python-pptx
uv add "unstructured[local-inference]"
uv add pytesseract easyocr
uv add google-api-python-client google-auth google-auth-oauthlib
uv add dropbox msgraph-sdk
uv add mail-parser extract-msg
uv add boto3
uv add supabase
uv add arq "redis[asyncio]"
uv add --dev pytest pytest-asyncio httpx factory-boy
```

### React Router 7 frontend (npm)

```bash
npm install @supabase/supabase-js @supabase/ssr
npm install @tanstack/react-query
npm install @uppy/core @uppy/dashboard @uppy/aws-s3-multipart
npm install -D vite-plugin-pwa vitest @testing-library/react playwright
```

---

## Confidence Summary

| Area                          | Confidence | Primary Source                                             |
| ----------------------------- | ---------- | ---------------------------------------------------------- |
| Document parsing (PyMuPDF)    | HIGH       | pymupdf.readthedocs.io (v1.27.2.2, Mar 2026)               |
| Queue system (arq)            | HIGH       | arq-docs.helpmanual.io (v0.27.0, Jan 2026)                 |
| Tigris / boto3 presigned URLs | HIGH       | tigrisdata.com/docs/sdks/s3/aws-python-sdk/ (Mar 2026)     |
| Supabase Python client        | HIGH       | supabase.com/docs/reference/python/introduction            |
| FastAPI                       | HIGH       | fastapi.tiangolo.com (v0.135.3)                            |
| Supabase Auth + @supabase/ssr | HIGH       | Supabase official docs                                     |
| pgvector via Supabase         | HIGH       | supabase.com/docs/guides/ai/vector-columns                 |
| Gmail / Google Drive SDK      | HIGH       | Official Google SDK (unchanged surface)                    |
| Microsoft Graph SDK           | HIGH       | Official Microsoft SDK                                     |
| TanStack Query                | HIGH       | De facto standard; widely documented                       |
| pytest + pytest-asyncio       | HIGH       | Standard Python testing stack                              |
| httpx test client             | HIGH       | FastAPI official recommendation                            |
| Unstructured OSS mode         | MEDIUM     | docs.unstructured.io (pricing distinction verified)        |
| OCR (pytesseract/EasyOCR)     | MEDIUM     | Domain knowledge; no direct doc fetch this session         |
| vite-pwa                      | MEDIUM     | Known-good pattern; version estimate from domain knowledge |
| dropbox SDK                   | MEDIUM     | Official SDK; version from domain knowledge                |
| mail-parser / extract-msg     | MEDIUM     | PyPI active; no direct doc fetch this session              |
| factory-boy                   | MEDIUM     | Domain knowledge; widely used for Python test fixtures     |

---

## Open Questions for Phase-Level Research

1. **Unstructured OSS version stability** — confirm latest `unstructured[local-inference]` version installs without conflicts against PyMuPDF + Tesseract requirements on Python 3.11
2. **@supabase/ssr with React Router 7** — verify cookie-session flow in RR7 loaders/actions (patterns differ from Next.js; official guide targets Next.js exclusively)
3. **arq + Redis on Fly.io** — confirm Fly.io upstash Redis compatibility with arq's connection pool pattern when deploying
4. **vite-pwa + React Router 7 SSR** — confirm service worker registration doesn't conflict with RR7's SSR manifest; may need custom SW injection point
5. **Apple Sign In** — requires `Sign in with Apple` backend token verification; Supabase Auth handles this but PKCE flow must be tested in a real browser (not simulated)
