# DocSavvy

An AI-powered personal document management platform that automatically reads, understands, and organizes your documents. Upload or scan any document — the system extracts text, classifies it, generates summaries and tags, and makes everything searchable via natural language.

> **Core value:** Ask for any document in plain natural language and get it back in seconds, regardless of how or when it was added.

## Architecture Overview

```
┌─ Browser / PWA ─────────────────────────────────────────┐
│  React Router 7 SSR (Vite + Tailwind + TypeScript)      │
│  Upload UI, Search, Document Library, Scanner            │
└──────────────────┬──────────────────────────────────────┘
                   │ HTTP (proxied /api)
                   ▼
┌─ Frontend Server (React Router Node) ───────────────────┐
│  SSR rendering, session management, auth flows           │
│  Prisma ORM for direct DB reads in loaders               │
└──────────────────┬──────────────────────────────────────┘
                   │ HTTP + Bearer JWT
                   ▼
┌─ Backend (Python FastAPI + ARQ) ────────────────────────┐
│  REST API: uploads, documents, search, jobs, usage       │
│  ARQ Worker: async ingestion pipeline                    │
└───┬──────────┬──────────────┬───────────────────────────┘
    │          │              │
    ▼          ▼              ▼
  Tigris    Supabase       OpenAI API
 (S3)    (Postgres +     (GPT-4o-mini,
          pgvector,    text-embedding-3-small)
           Auth)
```

## Tech Stack

| Layer               | Technology                                                |
| ------------------- | --------------------------------------------------------- |
| Frontend            | React Router 7 (SSR) + Vite + Tailwind CSS 4 + TypeScript |
| Backend             | Python 3.11+ + FastAPI + Uvicorn                          |
| Database            | PostgreSQL (Supabase) + pgvector + Prisma ORM             |
| Auth                | Supabase Auth (email, Google OAuth, Apple OAuth)          |
| Storage             | Tigris (S3-compatible object storage)                     |
| Job Queue           | ARQ + Redis                                               |
| AI - Classification | OpenAI GPT-4o-mini                                        |
| AI - Embeddings     | OpenAI text-embedding-3-small (1536 dimensions)           |
| Document Parsing    | Docling (PDF, DOCX, XLSX with layout preservation)        |
| Document Scanning   | Scanbot Web SDK (camera capture, edge detection)          |
| Package Managers    | `uv` (backend), `npm` (frontend)                          |

## Features

- **Multi-format Upload** — Drag-and-drop or file picker for PDF, DOCX, XLSX, images, TXT, CSV
- **Document Scanning** — Camera-based scanning with Scanbot SDK (edge detection, multi-page, PDF export)
- **AI Text Extraction** — Layout-aware parsing via Docling with plain-text fallback
- **Auto-Classification** — GPT-4o-mini categorizes documents (Tax, Banking, Legal, Medical, Employment, Government, Receipts, etc.)
- **Smart Summaries** — AI-generated titles, summaries, tags, and date extraction
- **Semantic Search** — Natural language search using pgvector cosine similarity on chunked embeddings
- **Duplicate Detection** — SHA-256 content hashing to prevent duplicate uploads
- **Real-time Job Tracking** — Monitor ingestion pipeline progress (fetch, extract, classify, embed)
- **Usage & Cost Tracking** — Per-user token consumption and estimated cost in USD
- **OAuth Authentication** — Email/password, Google, and Apple sign-in via Supabase
- **Dark Theme UI** — Mobile-first responsive design with bottom tab navigation
- **PWA Support** — Service worker for installability

## Project Structure

```
document-organizer/
├── frontend/               # React Router 7 full-stack app
│   ├── app/
│   │   ├── components/     # Reusable UI (TabBar, DocumentCard, FAB, etc.)
│   │   ├── routes/         # File-based routing
│   │   │   ├── site/       # Public pages (home)
│   │   │   ├── auth/       # Login, callback, logout, reset-password
│   │   │   ├── layouts/    # Auth guard wrapper
│   │   │   └── platform/   # Protected pages (dashboard, documents, search, upload, scan, etc.)
│   │   ├── services/       # API client, Supabase, Prisma, upload, scanner
│   │   ├── schemas/        # Zod validation schemas
│   │   ├── types/          # TypeScript type definitions
│   │   └── utils/          # Environment helpers
│   ├── prisma/             # Database schema & migrations
│   └── public/             # Static assets (service worker, Scanbot WASM)
│
├── backend/                # Python FastAPI API server
│   ├── routers/            # API endpoint handlers
│   ├── services/           # Business logic (storage, extraction, classification, embedding, search)
│   ├── tasks/              # ARQ background jobs (ingestion pipeline)
│   ├── migrations/         # SQL schema migrations
│   └── tests/              # Pytest test suite
│
├── .planning/              # Project planning docs (roadmap, phases, research)
├── Makefile                # Development orchestration
└── .gitignore
```

## Prerequisites

- **Node.js** 20+
- **Python** 3.11+
- **uv** (Python package manager) — [install](https://docs.astral.sh/uv/)
- **Docker** (for Redis)
- **Supabase** account with project configured
- **Tigris** storage bucket
- **OpenAI** API key

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/Ghack929309/dochub.git document-organizer
cd document-organizer

# Install all dependencies
make install-backend
make install-frontend
```

### 2. Configure Environment

**Backend** — copy and fill in `backend/.env`:

```bash
cp backend/.env.example backend/.env
```

Required variables:

| Variable                    | Description                                                 |
| --------------------------- | ----------------------------------------------------------- |
| `SUPABASE_URL`              | Supabase project URL                                        |
| `SUPABASE_PUBLISHABLE_KEY`  | Supabase anon/public key                                    |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side)                     |
| `REDIS_URL`                 | Redis connection string (default: `redis://localhost:6379`) |
| `TIGRIS_ACCESS_KEY_ID`      | Tigris S3 access key                                        |
| `TIGRIS_SECRET_ACCESS_KEY`  | Tigris S3 secret key                                        |
| `TIGRIS_ENDPOINT_URL`       | Tigris endpoint (default: `https://fly.storage.tigris.dev`) |
| `TIGRIS_BUCKET_NAME`        | Tigris bucket name                                          |
| `OPENAI_API_KEY`            | OpenAI API key                                              |
| `DATABASE_URL`              | PostgreSQL connection string (for vector search)            |

**Frontend** — create `frontend/.env`:

| Variable                   | Description                                           |
| -------------------------- | ----------------------------------------------------- |
| `SUPABASE_URL`             | Supabase project URL                                  |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase anon/public key                              |
| `SUPABASE_SECRET_KEY`      | Supabase service role key                             |
| `DATABASE_URL`             | PostgreSQL connection string (pooled)                 |
| `DIRECT_URL`               | PostgreSQL connection string (direct, for migrations) |
| `APP_URL`                  | Frontend URL (default: `http://localhost:5173`)       |
| `API_URL`                  | Backend URL (default: `http://localhost:8000`)        |
| `VITE_SCANBOT_LICENSE_KEY` | Scanbot SDK license key (optional)                    |

### 3. Run Database Migrations

```bash
# Prisma migrations (frontend ORM)
cd frontend && npx prisma migrate deploy

# SQL migrations (backend — run manually against Supabase)
# Apply backend/migrations/001_ingestion_pipeline.sql
# Apply backend/migrations/002_search_function.sql
```

### 4. Start Development

```bash
# Start all services (Redis, backend, worker, frontend)
make dev
```

This runs in parallel:

- **Redis** — Docker container on port 6379
- **Backend** — FastAPI on `http://localhost:8000` (hot reload)
- **Worker** — ARQ ingestion pipeline worker
- **Frontend** — React Router on `http://localhost:5173` (HMR)

You can also start services individually:

```bash
make dev-redis      # Redis only
make dev-backend    # Backend API only
make dev-worker     # ARQ worker only
make dev-frontend   # Frontend only
```

### 5. Run Tests

```bash
make test-backend
```

## Document Ingestion Pipeline

When a document is uploaded, the following async pipeline runs via ARQ:

```
Upload → Confirm → Enqueue Job
                      │
                      ▼
              ┌── FETCH ──────────┐
              │ Download from S3  │
              └───────┬───────────┘
                      ▼
              ┌── EXTRACT ────────┐
              │ Docling parsing   │
              │ Layout-aware      │
              │ HybridChunker     │
              │ (256 tokens/chunk)│
              └───────┬───────────┘
                      ▼
              ┌── CLASSIFY ───────┐
              │ GPT-4o-mini       │
              │ Category, title,  │
              │ summary, tags,    │
              │ date, language    │
              └───────┬───────────┘
                      ▼
              ┌── EMBED ──────────┐
              │ text-embedding-   │
              │ 3-small (1536d)   │
              │ Batch 100 chunks  │
              └───────┬───────────┘
                      ▼
              ┌── PERSIST ────────┐
              │ Store chunks +    │
              │ embeddings in     │
              │ document_chunks   │
              └───────┬───────────┘
                      ▼
              ┌── REORGANIZE ─────┐
              │ Move S3 file to   │
              │ user/category/    │
              │ structure         │
              └───────┬───────────┘
                      ▼
              ┌── FINALIZE ───────┐
              │ Update document   │
              │ status → READY    │
              │ Track tokens/cost │
              └───────────────────┘
```

**Supported file types:** PDF, DOCX, XLSX, PNG, JPEG, HEIC, TXT, CSV

**Max file size:** 100 MB

## API Endpoints

| Method   | Path                        | Description                        |
| -------- | --------------------------- | ---------------------------------- |
| `GET`    | `/health`                   | Health check                       |
| `GET`    | `/auth/me`                  | Current user info                  |
| `POST`   | `/upload/presign`           | Get presigned upload URL           |
| `POST`   | `/upload/check-duplicate`   | Check for duplicate files          |
| `POST`   | `/upload/confirm`           | Confirm upload & start ingestion   |
| `GET`    | `/documents`                | List user documents (with filters) |
| `GET`    | `/documents/:id`            | Get document details               |
| `PATCH`  | `/documents/:id`            | Update document metadata           |
| `DELETE` | `/documents/:id`            | Delete document                    |
| `GET`    | `/documents/:id/url`        | Get presigned download URL         |
| `GET`    | `/jobs/:documentId/status`  | Ingestion job status               |
| `GET`    | `/jobs/:documentId/history` | Job history                        |
| `POST`   | `/search`                   | Semantic search                    |
| `GET`    | `/usage`                    | User usage statistics              |

All endpoints except `/health` require a valid `Authorization: Bearer <token>` header.

## Database Schema

### Core Tables

- **`documents`** — Document metadata (title, category, summary, tags, status, file info, AI results)
- **`document_chunks`** — Text chunks with 1536-dim vector embeddings (pgvector HNSW index)
- **`ingestion_jobs`** — Background job tracking (status, stage, errors, token/cost metrics)
- **`user_usage`** — Per-user aggregate stats (storage, document count, tokens, cost)

### Prisma Models (Frontend)

The frontend Prisma schema also defines models for future phases:

- **`Workspace`** / **`WorkspaceMember`** — Team collaboration
- **`SyncHistory`** — Cloud source sync tracking
- **`AuditLog`** — Compliance/audit trail

## Roadmap (v1)

| Phase | Name                                     | Status   |
| ----- | ---------------------------------------- | -------- |
| 1     | Foundation & App Shell                   | Complete |
| 2     | Auth (Email + OAuth)                     | Complete |
| 3     | Upload & Storage                         | Complete |
| 4     | Ingestion Pipeline                       | Complete |
| 5     | Document Library & Search                | Complete |
| 6     | Cloud Connectors (Gmail, Drive, Dropbox) | Planned  |
| 7     | Teams & Multi-tenancy                    | Planned  |

## License

Private repository. All rights reserved.
