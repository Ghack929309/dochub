---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: executing
last_updated: "2026-04-09T04:11:58.245Z"
progress:
  total_phases: 9
  completed_phases: 3
  total_plans: 19
  completed_plans: 9
  percent: 28
---

# DocOrganizer — Project State

**Project:** DocOrganizer
**Milestone:** v1
**Created:** 2026-04-03
**Last Updated:** 2026-04-03

---

## Core Value

> Ask for any document in plain natural language and get it back in seconds, regardless of how or when it was added.

---

## Current Position

Phase: 09 (integrations-backend) — EXECUTING
Plan: 1 of 6
**Active Phase:** Phase 2 — Auth (complete)
**Active Plan:** None
**Status:** Executing Phase 09

```
Progress: ██████░░░░░░░░░░░░░░░░ 28% (2/7 phases)

Phase 1 [Foundation & App Shell]    ██ complete ✓
Phase 2 [Auth]                      ██ complete ✓
Phase 3 [Upload & Storage]          ░ not started
Phase 4 [Ingestion Pipeline]        ░ not started
Phase 5 [Document Library & Search] ░ not started
Phase 6 [Cloud Connectors]          ░ not started
Phase 7 [Teams & Multi-tenancy]     ░ not started
```

---

## Phase Summary

| #   | Phase                     | Requirements                    | Status      |
| --- | ------------------------- | ------------------------------- | ----------- |
| 1   | Foundation & App Shell    | PLAT-03                         | Complete ✓  |
| 2   | Auth                      | AUTH-01–05                      | Complete ✓  |
| 3   | Upload & Storage          | ING-01, ING-02, ING-05, PLAT-01 | Not started |
| 4   | Ingestion Pipeline        | UND-01–05                       | Not started |
| 5   | Document Library & Search | ORG-01–03, RET-01–03, PLAT-02   | Not started |
| 6   | Cloud Connectors          | ING-03, ING-04                  | Not started |
| 7   | Teams & Multi-tenancy     | TEAM-01–04                      | Not started |

**Critical path:** 1 → 2 → 3 → 4 → 5

---

## Key Planning Files

| File                                                           | Purpose                                              |
| -------------------------------------------------------------- | ---------------------------------------------------- |
| [PROJECT.md](.planning/PROJECT.md)                             | Core value, constraints, key decisions               |
| [REQUIREMENTS.md](.planning/REQUIREMENTS.md)                   | 28 v1 requirements with traceability                 |
| [ROADMAP.md](.planning/ROADMAP.md)                             | Phase plan with goals, criteria, requirement mapping |
| [research/SUMMARY.md](.planning/research/SUMMARY.md)           | Stack decisions, build order, critical pitfalls      |
| [research/ARCHITECTURE.md](.planning/research/ARCHITECTURE.md) | System component diagram, data flow patterns         |
| [research/FEATURES.md](.planning/research/FEATURES.md)         | Feature landscape, table stakes vs. differentiators  |
| [codebase/CONCERNS.md](.planning/codebase/CONCERNS.md)         | Known bugs, tech debt, security concerns             |

---

## Codebase State

**Frontend** (`/frontend`): React Router 7 SSR + Vite + Tailwind + TypeScript — scaffold-grade, typecheck broken

- Broken: duplicate generated types (`types/+routes.ts` vs `.react-router/types/`) + missing `../welcome/welcome` import
- Must fix in Phase 1 before any feature work

**Backend** (`/backend`): Python + uv — placeholder script only (`hello.py`), no HTTP server, no persistence

- Must establish FastAPI + ARQ skeleton in Phase 1

**Desktop / Mobile**: Empty placeholder directories — out of scope for this milestone

---

## Accumulated Context

### Roadmap Evolution

- Phase 9 added: Integrations Backend — Gmail, Outlook, Dropbox, OneDrive, Google Drive, WhatsApp connector logic

### Critical Pitfalls to Remember

1. **RLS on document_chunks** — Every table needs RLS at creation time; use `(select auth.uid())` wrapper (not bare `auth.uid()`) for performance
2. **Prompt injection** — Always wrap document content in `<document>\n{content}\n</document>` blocks; treat as untrusted input
3. **pgvector + RLS** — Set `hnsw.ef_search = 200` and `SET hnsw.iterative_scan = on` for filtered queries to avoid silent result truncation
4. **AI extraction confidence** — Every extracted field must carry a `confidence` enum; store low-confidence as `unverified`, never as fact
5. **Embedding model consistency** — Store `embedding_model` on every `document_chunks` row from day one; hard-error on model mismatch at query time

### Open Decisions

- Redis hosting: Upstash (serverless) vs. Railway (fixed-cost) — decide before Phase 1 closes
- PyMuPDF AGPL license: Artifex commercial license required for SaaS — legal blocker, resolve before public beta
- Gmail OAuth verification: Start Google app verification process no later than Phase 3

### Roadmap Evolution

- Phase 8 added: Improve search accuracy — hybrid search tuning, reranking, and embedding upgrade

### Architecture Decisions (Locked)

- React Router 7 SSR handles UI + auth flows + lightweight API routes
- Python backend handles all AI calls, embeddings, heavy async jobs
- Tigris presigned PUT — client uploads directly, backend never streams file bytes
- Supabase pgvector HNSW for semantic search; BM25 tsvector hybrid fallback for exact-match
- `text-embedding-3-small` (1536-dim) for v1; upgrade path to `text-embedding-3-large` available
- Hard 32K-token input cap per document; track `tokens_used` from Phase 4 forward
- `workspace_id` on `documents` from Phase 1 schema; `workspace_members` table designed before Phase 7

---

## Performance Metrics

| Metric               | Value |
| -------------------- | ----- |
| Phases total         | 7     |
| Phases complete      | 0     |
| Requirements total   | 28    |
| Requirements shipped | 0     |
| Plans complete       | 0     |

---

## Session Continuity

**Resume from:** Start Phase 1 planning — run `/gsd:plan-phase 1`

**Context needed:**

- Frontend is broken (typecheck fails): fix duplicate types + missing Welcome import
- Backend is a placeholder: needs FastAPI + ARQ + Supabase + Tigris skeleton
- Schema must include: `documents`, `document_chunks`, `ingestion_jobs` tables with RLS + HNSW index
- PLAT-03 (responsive UI) delivered in Phase 1 via the real app shell

---

_State initialized: 2026-04-03_
