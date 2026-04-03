# DocOrganizer

## What This Is

DocOrganizer is an AI-powered personal document management SaaS for overwhelmed professionals. Users upload documents from any source; AI automatically reads, categorizes, and indexes them. Users retrieve any document by asking for it in plain natural language — no manual filing, renaming, or tagging required.

## Core Value

Ask for any document in plain language and get it back in seconds — regardless of how or when it was added.

## Requirements

### Validated

- ✓ React Router v7 + Vite + Tailwind CSS chosen as frontend stack — existing scaffold
- ✓ Python 3.11 + Pydantic chosen as backend stack — existing scaffold
- ✓ Multi-surface repo layout (frontend / backend / mobile / desktop) — established

### Active

**Authentication**
- [ ] User can sign up with email and password
- [ ] User can log in and stay logged in across sessions
- [ ] User can log out from any device
- [ ] User can reset password via email link

**Document Ingest**
- [ ] User can upload documents via file picker (PDF, images, Word, plain text)
- [ ] Upload progress is shown in real-time
- [ ] Uploaded document is processed automatically by the AI pipeline after ingestion
- [ ] User sees a processing status indicator while AI is analyzing the document

**AI Understanding**
- [ ] AI extracts key metadata from every document: type, date, parties, amounts, summary
- [ ] AI assigns a document category (Legal, Finance, Medical, Government, etc.)
- [ ] Extracted metadata is stored and searchable

**Organization**
- [ ] Documents are displayed in auto-generated category folders
- [ ] User can browse documents within a category
- [ ] Each document card shows title, category, date, and AI-generated summary
- [ ] User can click a document to preview its contents and full extracted metadata

**Retrieval**
- [ ] User can type a natural language query and receive ranked document results
- [ ] Search results show why each document matched (relevant excerpt or metadata)
- [ ] Search works across all document content and extracted metadata

**SaaS / Billing**
- [ ] Free tier enforces a document count limit (e.g., 25 documents)
- [ ] User can see their current usage and tier status
- [ ] User can upgrade to paid plan for unlimited documents and storage

### Out of Scope

- Camera scan — deferred to mobile surface (/mobile)
- Email attachment ingestion — v2, requires OAuth email scope and background polling
- Cloud storage sync (Google Drive, Dropbox) — v2, higher complexity
- Social/OAuth login — v2, email/password sufficient for v1
- Desktop app (/desktop) — Electron surface, separate workstream
- Mobile app (/mobile) — React Native surface, separate workstream
- Real-time collaboration — not a personal-use product
- Document editing — read/organize/retrieve only, not a doc editor
- Manual tagging or folder creation — anti-feature by design

## Context

**Product:** DocOrganizer is built on the belief that professionals should never touch a file-system to find a document again. The entire UX premise is zero-effort organization — the AI does the work, the user asks questions.

**Repo structure:** Monorepo with four surfaces. Current focus is `/frontend` (React Router v7 fullstack SSR, targets web + PWA). `/backend` (Python) handles heavy jobs: AI processing pipeline, embedding queue, OCR, document parsing. Mobile (/mobile) and Desktop (/desktop) are future workstreams.

**Frontend is fullstack:** React Router v7 with SSR handles auth, UI, storage API proxying, and search queries against the backend. The server layer in the frontend provides the API boundary to the Python backend.

**AI pipeline (backend):** Documents flow from upload → OCR/parsing → LLM extraction → embedding → vector index. Search queries are embedded and matched against the vector index. Frontend is a consumer of these capabilities via API.

**Storage:** Platform-hosted on S3/R2. Users don't manage their own cloud storage in v1.

**Deployment:** Frontend containerized via `frontend/Dockerfile`. Backend separately deployed.

## Constraints

- **Tech Stack**: React Router v7 + Vite + Tailwind for frontend — already scaffolded, locked in
- **Tech Stack**: Python 3.11 + Pydantic for backend — locked in
- **AI Pipeline**: Heavy AI jobs (embedding, OCR, LLM extraction) go in `/backend`, not frontend server
- **v1 Surface**: Only `/frontend` (web/PWA) is in scope for current milestone
- **Storage**: Platform-hosted S3/R2, no bring-your-own-storage in v1
- **Auth**: Email/password + JWT, no social login in v1
- **Ingest**: Direct upload only in v1

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| React Router v7 + SSR for frontend | Full-stack routing in one repo, enables server-side auth and API proxying | — Pending |
| Python backend for AI pipeline | Mature AI/ML ecosystem (LangChain, OpenAI, Unstructured, etc.) | — Pending |
| AI auto-categorization, no manual folders | Core product premise — zero-effort organization | — Pending |
| Natural language search as primary retrieval | Enables "ask for anything" promise without structured query learning | — Pending |
| Platform-hosted S3/R2 storage | Simpler v1, full control over document processing pipeline | — Pending |
| Freemium model | Low friction acquisition, converts on storage/volume pressure | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-04-03 after initialization*
