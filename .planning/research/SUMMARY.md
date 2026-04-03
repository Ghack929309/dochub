# DocOrganizer — Research Summary

**Project:** DocOrganizer (AI-powered document management SaaS)
**Domain:** Personal / SMB document ingestion, understanding, and retrieval
**Researched:** 2026-04-03
**Confidence:** HIGH (core stack + architecture verified against official docs; MEDIUM on ecosystem libraries)

---

## Recommended Stack

The stack is largely fixed. These are the definitive choices — do not re-evaluate during roadmap creation.

| Layer              | Choice                                         | Notes                                                                                                       |
| ------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Frontend framework | React Router 7.12 (SSR)                        | Fixed. Server actions/loaders handle auth + API proxying                                                    |
| Frontend language  | TypeScript 5.9 + React 19                      | Fixed                                                                                                       |
| Build / styling    | Vite 7.1 + Tailwind 4.1                        | Fixed                                                                                                       |
| Backend language   | Python 3.11, uv                                | Fixed                                                                                                       |
| HTTP server        | FastAPI 0.115 + uvicorn                        | Pydantic-native, asyncio, auto-OpenAPI docs                                                                 |
| Async job queue    | ARQ 0.27 + Redis                               | Asyncio-native, pessimistic exec, job uniqueness via `_job_id`                                              |
| Auth               | Supabase Auth + `@supabase/ssr`                | Cookie-based JWT for SSR; RLS enforced at DB layer                                                          |
| Database           | Supabase Postgres + pgvector                   | metadata + embeddings, 1536-dim HNSW index                                                                  |
| Object storage     | Tigris (S3-compatible)                         | Presigned PUT — client uploads directly, backend never streams file bytes                                   |
| AI (LLM)           | OpenAI GPT-4o                                  | Classification, extraction, summarization, vision OCR                                                       |
| AI (embeddings)    | OpenAI text-embedding-3-small                  | 1536-dim, batch API, 5× cheaper than large; upgrade path available                                          |
| PDF parsing        | PyMuPDF 1.27 + pymupdf4llm                     | `to_markdown()` for layout-aware LLM-ready extraction. **AGPL — needs Artifex commercial license for SaaS** |
| Office docs        | python-docx 1.1, openpyxl 3.1, python-pptx 1.0 | One library per format                                                                                      |
| Fallback parsing   | unstructured[local-inference] 0.17             | OSS library mode only — managed API pay-per-page is cost-prohibitive                                        |
| OCR (primary)      | GPT-4o vision                                  | Handles scans, handwriting, camera photos — no extra lib                                                    |
| OCR (fallback)     | pytesseract + Tesseract 5                      | Free, in-process, required by PyMuPDF anyway                                                                |
| Email ingestion    | google-api-python-client 2, msgraph-sdk 1      | Gmail readonly + Outlook/Graph; OAuth 2.0 flows                                                             |
| Cloud storage      | boto3 (Drive/S3), dropbox 12, msgraph-sdk      | Drive reuses Gmail SDK; OneDrive reuses Outlook SDK                                                         |
| Upload UI          | @uppy/core + @uppy/aws-s3-multipart            | Drag-and-drop, progress, resumable multipart, camera plugin                                                 |
| Client state       | TanStack Query 5                               | Document lists, search results, background refetch                                                          |
| PWA                | vite-pwa 0.21 + Workbox                        | `CacheFirst` for assets, `NetworkFirst` for API, `StaleWhileRevalidate` for shell                           |
| Data validation    | Pydantic 2.12                                  | Fixed                                                                                                       |

**One open infrastructure choice:** Redis hosting (required by ARQ). Use Upstash or Railway managed Redis — no self-hosted Redis in roadmap scope.

---

## Table Stakes Features

These must ship in v1. Their absence disqualifies the product.

**Ingest**

- Multi-format file upload (drag-and-drop + file picker) — users trained by Dropbox/Drive
- Batch upload with visible progress tracking — silent hang on 200-doc imports kills beta
- Camera scan within PWA (MediaDevices API) — expected on every modern doc product
- Duplicate detection on ingest (content-hash SHA-256) — cloud sync + upload create silent duplicates without it

**Understand**

- Auto-OCR pipeline (GPT-4o vision primary, Tesseract fallback) — without OCR, scans are unsearchable; this is infrastructure
- Auto-classification by document type — invoice, contract, receipt, medical, etc.; baseline for any "AI" product in 2026
- Structured data extraction (dates, amounts, parties, expiry dates) — users expect fields surfaced, not just a label
- Plain-language summary per document — now the minimum bar; all major competitors have this
- Auto-tagging (no manual tagging required) — manual-first inverts the value proposition
- Manual override of AI classification / tags — without correction, wrong classifications are permanent

**Retrieve**

- Natural language search with BM25 hybrid fallback — vector-only fails on invoice numbers, exact names, codes
- Ranked results with snippet + confidence score — flat filename list is 2010 behavior
- Faceted filtering (type, date range, source, tags) — standard complement to free-text search
- Recent document activity feed — users need to see what arrived and what processed

**Organize**

- Auto-organized library by AI-inferred category — no folder creation; this IS the product
- Document detail view (summary, extracted fields, tags, source, metadata)
- Bulk operations (delete, re-tag, re-classify) — users importing 500 receipts can't click 500 times
- Trash / soft delete with 30-day restore — permanent delete destroys trust

**Auth & Platform**

- Email + password authentication
- Google + Apple OAuth
- Persistent session across devices
- Shareable view-only link per document
- Download original document
- PWA installable + responsive mobile layout
- Ingestion status polling (progress feedback during async pipeline)

---

## Differentiating Features

Worth building in v1 because they define the product's identity and drive retention. Competitors mostly don't have these.

| Feature                                                | Why It Differentiates                                                                                                                                      | When to Build                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Email attachment ingestion (Gmail + Outlook)           | Surfaces documents users didn't know needed managing — invoices, tickets, confirmations. Most competitors don't connect to email.                          | After core upload + pipeline                   |
| Cloud storage sync (Drive, Dropbox, OneDrive)          | Users have existing document homes; product must go fetch. Shared OAuth + queue infrastructure reuses email ingestion work.                                | Parallel workstream after pipeline             |
| Webhook / API ingest endpoint                          | Unlocks Zapier/n8n power users with minimal UI work. Low complexity, high reach.                                                                           | After upload flow stabilizes                   |
| Confidence / uncertainty flagging on AI fields         | When AI is low-confidence, surface it (`uncertain: might be receipt or order confirmation`). Prevents silent misclassification. Rare in consumer products. | Built into extraction pipeline from day one    |
| Expiry / deadline extraction (display only, no alerts) | Insurance, contracts, IDs all have expiry dates. Proactively surfacing "expires 2026-08-15" is valuable and rare. Alerts are v2.                           | In extraction schema; displayed in detail view |
| Saved searches / smart folders                         | Persistent "all invoices from Q4 2025" views. Feels like dynamic folders without being folders.                                                            | After search is stable                         |
| OCR text view (raw extracted text)                     | Power users (accountants, legal) want to see and copy the extracted text. Differentiates from consumer-grade.                                              | Low effort; add to document detail view        |
| Team workspace + per-member RBAC                       | For SMB buyers this becomes table stakes; for personal-first it's a retention driver. Simple 3-role model (viewer/editor/admin).                           | Late phase — needs multi-tenancy schema        |
| Email digest (weekly summary of ingested documents)    | Weekly "3 invoices, 1 contract, 5 receipts" drives retention. Rare on consumer document products.                                                          | Post-core features                             |
| 2FA (TOTP + backup codes)                              | Rapidly becoming expected for products holding sensitive documents.                                                                                        | Auth phase or shortly after                    |

---

## Build Order

Hard dependency order from architecture research. Phases at the same level can run in parallel.

```
Phase 1 — Infrastructure & Scaffold Cleanup  [blocks everything]
  - Fix frontend typecheck (duplicate generated types, missing welcome import)
  - Replace scaffold home route with real app shell
  - Add backend deps (FastAPI, ARQ, Redis, Pydantic-settings, supabase-py, boto3, openai, pymupdf)
  - Apply Supabase schema (documents, document_chunks, ingestion_jobs + RLS + HNSW index)
  - Provision Tigris bucket (CORS rules, IAM credentials)
  - Set up Redis (Upstash or Railway)

Phase 2 — Auth Foundation  [blocks all document features]
  - Frontend: session management (requireSession, httpOnly cookie store, @supabase/ssr)
  - Frontend: /login, /signup, /oauth/callback, /logout routes
  - Backend: JWT validation middleware (stateless Supabase JWT verify, extract user_id)
  - Frontend: backendClient in *.server.ts (base URL, auth header injection)
  - 2FA (TOTP) can be added here with low effort

Phase 3 — Upload + Storage Integration  [blocks ingestion]
  - Backend: Tigris/boto3 presign endpoint (15-min PUT URL, user-namespaced key)
  - Backend: Supabase documents CRUD (insert pending_upload, status updates)
  - Frontend: upload route with presign → client-direct Tigris PUT → confirm flow
  - Frontend: Uppy drag-and-drop UI with progress tracking
  - Frontend: PWA manifest + service worker (vite-pwa) — installability depends only on shell

Phase 4 — Ingestion Pipeline  [blocks search; parallel with Phase 5]
  - Backend: ARQ worker + Redis queue setup
  - Backend: fetch + text extraction stage (PyMuPDF digital PDFs; GPT-4o vision for scans)
  - Backend: AI processing stage — classify + extract_fields + summarize (3 parallel OpenAI calls)
  - Backend: embedding stage (text-embedding-3-small batched, store embedding_model column)
  - Backend: index stage (pgvector upsert, status → "ready")
  - Confidence fields on every extracted value; store low-confidence as "unverified"
  - Token cap: hard 32K-token input limit per document; track tokens_used from day one

Phase 5 — Document Library UI  [parallel with Phase 4, depends on Phase 3]
  - Frontend: /documents loader → library grid with status (pending / processing / ready / failed)
  - Frontend: document detail route (summary, extracted fields, tags, source, raw OCR text)
  - Frontend: ingestion status polling (/jobs/{id})
  - Frontend: bulk operations, trash / soft delete

Phase 6 — Search  [depends on Phase 4]
  - Backend: /search endpoint (embed query → pgvector HNSW → dedup → rank)
  - Backend: hybrid BM25 fallback (tsvector + RRF merge) — required for exact-match queries
  - Frontend: /search route (loader-driven, URL params for bookmarkability)
  - Frontend: faceted filter sidebar (type, date range, source, tags)

Phase 7 — Sharing, Export & Activity Feed  [depends on Phase 5]
  - Shareable view-only link (short-lived presigned GET URL per document)
  - Download original
  - In-app activity / notification feed
  - Export metadata (JSON/CSV)
  - Saved searches

Phase 8 — Cloud Connectors  [parallel workstream after Phase 4]
  - Backend: Gmail OAuth + attachment ingestion + dedup check
  - Backend: Google Drive sync worker (OAuth + delta polling + webhook as fast path)
  - Backend: Dropbox + OneDrive sync (same queue architecture)
  - Webhook / API ingest endpoint (POST-to-queue with API key auth)

Phase 9 — Teams & Multi-tenancy  [depends on Phase 2]
  - Supabase schema: workspace_members junction table + workspace RBAC
  - RLS policies updated to workspace-scoped (do NOT use app_metadata JWT claims for this)
  - Frontend: workspace creation, invite flow, member management
  - Frontend: per-member role enforcement (viewer / editor / admin)
```

**Critical path:** Phase 1 → 2 → 3 → 4 → 6 (scaffold → auth → upload → ingest → search)

Phases 5, 7, 8, 9 are off the critical path and can run as parallel workstreams once their dependencies are met.

---

## Critical Pitfalls

Top 5 by combined severity and likelihood. Must be addressed in the phases that introduce the risk.

**1. RLS not applied to embeddings / chunks tables → data breach** _(Phase 1, 4)_
Every table created during Phase 1 schema setup must have RLS enabled at creation time with a policy. The `document_chunks` table containing chunk text must be scoped with: `USING (document_id IN (SELECT id FROM documents WHERE user_id = (select auth.uid())))`. The `(select auth.uid())` wrapper (not bare `auth.uid()`) is required to cache the result per statement — bare `auth.uid()` is called once per row and kills performance at scale (Pitfall H-7). Never use service_role key for user document reads/writes. Test adversarially: authenticate as user A, attempt to query user B's chunks via anon key.

**2. Prompt injection via document content → potential data exfiltration** _(Phase 4)_
Never concatenate document text directly into prompts. Always pass document content as a clearly-bounded `<document>\n{content}\n</document>` block in the user turn, with system prompt explicitly instructing the model to treat it as untrusted input. Validate that AI output matches the expected JSON schema — free-form text in a structured field is a signal of injection. Log all prompts and outputs for audit.

**3. pgvector filtered queries silently returning fewer results than expected** _(Phase 6)_
HNSW ANN index + RLS WHERE clause causes the index to return top-K candidates before filtering, leaving too few results after RLS policy applies. Use HNSW (not IVFFlat), set `hnsw.ef_search = 200` for filtered queries, and enable `SET hnsw.iterative_scan = on`. Test recall with RLS enabled and realistic row counts (10K+), not toy data. Never test search on empty or single-user tables.

**4. AI hallucination stored as ground truth → user data corruption** _(Phase 4)_
Use OpenAI structured output (JSON mode + Pydantic validation) for all extractions. Every extracted field must carry a `confidence` enum (`high`/`medium`/`low`/`not_found`). Do not store `low`-confidence extractions as facts — store them as `unverified` with a UI flag. Instruct the model explicitly to return `null` rather than guess when a field is absent. Reject extractions from documents where OCR confidence < 60% (Tesseract confidence score).

**5. Embedding model inconsistency between index time and query time → silent search degradation** _(Phase 4, 6)_
Store `embedding_model` (e.g., `"text-embedding-3-small"`) as a column on every `document_chunks` row from day one. Block queries if query embedding model ≠ stored model (hard error, not silent bad results). Never switch embedding models in code without a corresponding migration + backfill job. If upgrading to `text-embedding-3-large`, version the table (`document_chunks_v2`) and backfill before cutting over queries.

**Honorable mentions (High severity, address in respective phases):**

- **H-6 OpenAI cost spiral** (Phase 4): Hard 32K-token input cap per document; track `tokens_used` per document from day one even before billing exists
- **H-8 Stale JWT breaks team access revocation** (Phase 9): Use `workspace_members` DB table for RLS (not `app_metadata` JWT claims); force-invalidate sessions via Supabase Admin API on removal
- **H-3 OAuth token expiry silently breaking email sync** (Phase 8): `401/invalid_grant` → immediately mark connection `requires_reauth`, stop ingestion for that source, surface UI banner; track `last_successful_sync_at`

---

## Open Questions

These require phase-specific research before implementation — do not assume answers during roadmap planning.

1. **Redis hosting choice** — ARQ requires Redis but no Redis service is provisioned. Upstash (serverless, per-command pricing) vs. Railway (fixed-cost container) affects latency and cost at beta scale. Decide before Phase 1 completes.

2. **PyMuPDF commercial license** — PyMuPDF / pymupdf4llm is AGPL-3. SaaS distribution requires an Artifex commercial license. Must be resolved before any public beta — this is a legal blocker, not a technical one.

3. **Gmail OAuth app verification** — Unverified Google apps receive automatic OAuth token revocation. Gmail integration (Phase 8) is blocked until Google verifies the app. Start the verification process no later than Phase 3.

4. **PDF-to-image rendering for GPT-4o vision** — The ingestion pipeline needs to render PDF pages to images when PyMuPDF returns sparse text (scanned PDFs). Neither `pymupdf.get_pixmap()` nor `pdf2image` is explicitly confirmed in the stack. Verify approach and add to backend deps in Phase 4 planning.

5. **HNSW index tuning under load** — Default parameters (`m=16, ef_construction=64`) are untested against production-scale data with active RLS. Phase 6 needs a search recall benchmark plan with realistic document counts and workspace filtering before the search phase is considered complete.

6. **Workspace schema timing** — All current schema uses `user_id` scoping. Team features (Phase 9) require `workspace_members` junction table and workspace-scoped RLS. The `workspace_id` column exists on `documents` but the `workspaces` and `workspace_members` tables need to be designed before Phase 9 planning begins — their schema affects the RLS policy design across all tables.

7. **Token budget and cost model** — The 32K-token cap for free beta is a reasonable starting point but needs validation: what is the P95 document length in target user documents (tax returns, contracts, medical records)? Map token distribution before Phase 4 to avoid retrospective breaking changes to the extraction schema.
