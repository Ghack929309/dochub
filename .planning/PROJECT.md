# DocOrganizer

## What This Is

DocOrganizer is an AI-powered personal document management SaaS for individuals and small teams. It ingests documents from multiple sources — direct uploads, camera scans, email attachments, and cloud storage — and automatically reads, understands, and organizes them using AI. Users never rename a file, create a folder, or tag a document manually; instead they get a searchable, structured, intelligent archive of every document in their life, accessible from any device.

## Core Value

Ask for any document in plain natural language and get it back in seconds, regardless of how or when it was added.

## Requirements

### Validated

(None yet — ship to validate)

### Active

**Ingest**

- [ ] User can upload documents via drag-and-drop or file picker
- [ ] User can scan a document using device camera (web/PWA)
- [ ] User can connect Gmail or Outlook to ingest email attachments automatically
- [ ] User can connect Google Drive, Dropbox, or OneDrive to sync existing documents

**Understand**

- [ ] AI automatically classifies every ingested document (invoice, contract, medical, receipt, etc.)
- [ ] AI extracts structured data from documents (dates, amounts, parties, expiry dates)
- [ ] AI generates a plain-language summary for each document
- [ ] AI auto-tags documents with searchable labels — no manual tagging required

**Retrieve**

- [ ] User can search across all documents using plain natural language
- [ ] Search returns ranked results with a snippet and confidence score
- [ ] User can filter results by document type, date range, or source

**Organize**

- [ ] Document library auto-organizes by AI-inferred category, no manual folder creation
- [ ] User can view document details: summary, extracted fields, tags, and source metadata

**Auth**

- [ ] User can sign up and log in with email + password
- [ ] User can sign up and log in with Google or Apple OAuth
- [ ] User session persists across browser refresh and devices

**Teams**

- [ ] User can create a workspace and invite team members
- [ ] Team workspace has shared document library with per-member access controls

**Platform**

- [ ] Web app is installable as a PWA with offline document viewing

### Out of Scope

- Chat / Q&A over documents — deferred to v2 (significant LLM context cost)
- Reminders and deadline alerts — deferred to v2 (notification infrastructure)
- `/mobile` React Native app — separate milestone, surface scaffolded but not built
- `/desktop` Electron app — separate milestone, surface scaffolded but not built
- Payments and subscriptions — free beta first; Stripe integration deferred to post-beta
- Real-time collaboration (live co-editing) — not a document organizer primitive

## Context

**Codebase state:** Multi-surface monorepo. `/frontend` is a React Router 7 SSR app (Vite + Tailwind + TypeScript) currently at scaffold-grade — one route, no product features. `/backend` is a Python package skeleton (Pydantic, uv lockfile, no HTTP server). `/desktop` and `/mobile` are empty placeholder directories.

**Architecture decision:** The React Router frontend is the fullstack web/PWA layer — it handles UI, auth flows, API routes, and lightweight server actions. The Python `/backend` handles heavy async jobs: document ingestion queues, AI processing pipelines, embedding generation and upsert, and cloud storage sync.

**Storage:** Documents (PDFs, images, originals) stored in Tigris (S3-compatible object storage). Embeddings and metadata stored in Supabase (Postgres + pgvector).

**AI:** OpenAI GPT-4o for classification, extraction, summarization. OpenAI text-embedding-3-small/large for vector search. All AI calls go through the Python backend to isolate API key handling and enable batching/queuing.

**Current issues to address:** Frontend typecheck fails due to duplicate generated React Router type artifacts and a missing `../welcome/welcome` import in the home route. These must be cleaned up before first product feature.

## Constraints

- **Tech Stack**: React Router 7 + Vite + Tailwind + TypeScript (frontend); Python + uv (backend) — established by scaffold
- **AI Provider**: OpenAI (GPT-4o + text-embedding-3-\*) — key design assumption
- **Storage**: Tigris for document objects, Supabase/pgvector for embeddings + metadata
- **Milestone scope**: `/frontend` web app (PWA) is the delivery surface for this milestone
- **Beta**: No billing/payments until post-beta

## Key Decisions

| Decision                           | Rationale                                                                                                                                             | Outcome   |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| React Router 7 SSR for frontend    | Enables server actions, loaders, and SSR without a separate API server for most operations                                                            | — Pending |
| Python backend for heavy jobs      | Decouples AI processing/queuing from the web layer; Python has richer ML/AI ecosystem                                                                 | — Pending |
| Tigris for document storage        | S3-compatible, simple presigned URL flow, cost-effective for large binary objects                                                                     | — Pending |
| Supabase + pgvector for embeddings | Managed Postgres with native vector search; avoids a separate vector DB service                                                                       | — Pending |
| OpenAI as sole AI provider         | Simplifies integration for v1; GPT-4o vision handles PDFs and scanned images natively                                                                 | — Pending |
| Free beta model                    | Validates core value before monetization; avoids billing complexity in v1 roadmap                                                                     | — Pending |
| No manual organization             | Core differentiator — any manual tagging/naming erodes the AI-native promise                                                                          | ✓ Good    |
| Docling for document extraction    | IBM's open-source layout-aware document parser; handles complex multi-column PDFs, tables, and figures better than PyMuPDF; no AGPL licensing concern | — Pending |

---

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

_Last updated: 2026-04-03 after initialization_
