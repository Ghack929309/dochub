# DocOrganizer — v1 Roadmap

**Milestone:** v1
**Created:** 2026-04-03
**Granularity:** Standard (5–8 phases)
**Requirements:** 28 v1 requirements / 28 mapped ✓
**Critical path:** Phase 1 → 2 → 3 → 4 → 5 (scaffold → auth → upload → ingest → library+search)

---

## Phases

- [ ] **Phase 1: Foundation & App Shell** — Fix broken frontend scaffold, replace template with real app shell, establish FastAPI + ARQ backend skeleton with Supabase schema and Tigris/Redis provisioning
- [ ] **Phase 2: Auth** — Email + password sign-up/in, Google + Apple OAuth, persistent sessions, password reset, and email verification
- [ ] **Phase 3: Upload & Storage** — Drag-and-drop + file picker upload, camera scan, duplicate detection on ingest, PWA installability
- [ ] **Phase 4: Ingestion Pipeline** — Full AI pipeline: text extraction + OCR, classification, structured field extraction, summaries, auto-tags, and vector embeddings
- [ ] **Phase 5: Document Library & Search** — Auto-organized document library, document detail view with editable metadata, natural language search, faceted filters, and offline document viewing
- [ ] **Phase 6: Cloud Connectors** — Gmail + Outlook email attachment ingestion, Google Drive + Dropbox + OneDrive sync
- [ ] **Phase 7: Teams & Multi-tenancy** — Workspace creation, member invites, owner/member/viewer RBAC, shared document library

---

## Phase Details

### Phase 1: Foundation & App Shell

**Goal**: A clean, deployable web application baseline — frontend typechecks and builds without errors, the home page shows a real product shell, and the backend starts and returns health-check responses.
**Depends on**: Nothing (first phase)
**Requirements**: PLAT-03
**Success Criteria** (what must be TRUE):

1. `npm run typecheck` in `/frontend` exits with zero errors
2. `npm run build` in `/frontend` completes without errors
3. The home page renders a real product shell (not scaffold template copy) at all breakpoints — desktop, tablet, and mobile
4. UI is fully responsive and usable on mobile and tablet screen sizes (Tailwind responsive classes applied to the app shell)
5. `uvicorn` starts the Python backend and `GET /health` returns a 200 response
   **Plans**: 2 plans
   Plans:
   - [x] 01-01-PLAN.md — Install v1 dependencies and create backend package skeleton (routers, config, .env.example)
   - [x] 01-02-PLAN.md — Wire FastAPI app factory (CORS, routers), health endpoint, pytest tests, Makefile dev entrypoint

### Phase 2: Auth

**Goal**: Users can securely create accounts, sign in with multiple providers, and access the app across sessions and devices.
**Depends on**: Phase 1
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05
**Success Criteria** (what must be TRUE):

1. User can create an account with email and password; the account persists after closing the browser
2. User can sign in with Google OAuth and be redirected to the app
3. User can sign in with Apple OAuth and be redirected to the app
4. User session survives browser refresh and remains valid on a second device (cookie-based JWT)
5. User can trigger a password reset — an email arrives with a working reset link
6. New user receives a verification email and clicking the link marks the account verified
   **Plans**: 3 plans
   Plans:
   - [x] 02-01-PLAN.md — Frontend Supabase client singleton, AuthProvider context, auth guard
   - [x] 02-02-PLAN.md — Backend JWT auth middleware (get_current_user), /auth/me endpoint, tests
   - [x] 02-03-PLAN.md — Wire login/signup, OAuth, callback, reset-password, route protection

### Phase 3: Upload & Storage

**Goal**: Users can get documents into DocOrganizer — via file upload, camera scan, or drag-and-drop — and the app is installable as a PWA.
**Depends on**: Phase 2
**Requirements**: ING-01, ING-02, ING-05, PLAT-01
**Success Criteria** (what must be TRUE):

1. User can drag files or use the file picker to upload PDF, DOCX, XLSX, and image files; upload progress is visible
2. User can activate the device camera in-browser, capture a document with live crop feedback, and submit it for processing
3. When a duplicate document is detected on ingest, the user is presented with a merge-or-dismiss prompt before it is stored
4. The web app passes PWA installability checks and can be added to the home screen from a mobile or desktop browser
5. Uploaded documents appear in the library with a "processing" status indicator and are traceable via a job ID
   **Plans**: 4 plans
   Plans:
   - [x] 03-01-PLAN.md — Backend upload router: presigned URLs, duplicate check, document metadata
   - [x] 03-02-PLAN.md — PWA manifest, service worker, app shell caching
   - [x] 03-03-PLAN.md — Wire multi-file upload UI with progress bars and duplicate detection
   - [x] 03-04-PLAN.md — Camera scan route: capture, crop, batch, PDF assembly and upload
   **UI hint**: yes

### Phase 4: Ingestion Pipeline

**Goal**: Every document uploaded to DocOrganizer is automatically read, classified, enriched with structured data, summarized, tagged, and made searchable — without any user action.
**Depends on**: Phase 3
**Requirements**: UND-01, UND-02, UND-03, UND-04, UND-05
**Success Criteria** (what must be TRUE):

1. Uploaded PDF, DOCX, XLSX, and scanned image files have their text extracted; scans without digital text are processed via OCR
2. Every document is automatically assigned a type from the taxonomy (invoice, contract, receipt, medical, ID, bank statement, tax, lease, other)
3. Key structured fields are surfaced for every document where present: dates, monetary amounts, counterparty names, expiry dates, and reference numbers — each with a confidence indicator
4. Every document has a 2–3 sentence plain-language summary generated automatically
5. Every document has searchable auto-tags applied; no manual tagging is required at any point
   **Plans**: TBD (est. 3)

### Phase 5: Document Library & Search

**Goal**: Users can browse their entire document archive organized by AI, open any document for full detail, correct AI metadata, and find any document in seconds via natural language search — even when offline.
**Depends on**: Phase 4 (for search); Phase 3 (for library UI)
**Requirements**: ORG-01, ORG-02, ORG-03, RET-01, RET-02, RET-03, PLAT-02
**Success Criteria** (what must be TRUE):

1. The document library auto-organizes by AI-inferred category; no manual folders or tags are required
2. Opening any document shows its preview, plain-language summary, extracted structured fields, auto-tags, and source metadata on a single detail page
3. User can rename a document or correct any AI-generated field or tag directly from the detail page
4. User can type a plain natural-language query and receive ranked, relevant results with a snippet and relevance score per result
5. User can filter search results by document type, date range, source (upload / email / cloud), and auto-tag
6. Documents the user has previously accessed are viewable while offline
   **Plans**: TBD (est. 5)
   **UI hint**: yes

### Phase 6: Cloud Connectors

**Goal**: Users' existing documents from email and cloud storage automatically appear in DocOrganizer without manual export or upload.
**Depends on**: Phase 4
**Requirements**: ING-03, ING-04
**Success Criteria** (what must be TRUE):

1. User can connect a Gmail account and see email attachments ingested automatically into the document library
2. User can connect an Outlook account and see email attachments ingested automatically
3. User can connect Google Drive, Dropbox, or OneDrive and see existing documents synced into the library
4. Re-syncing or re-uploading the same document does not create duplicates — existing records are matched and skipped
   **Plans**: TBD (est. 3)

### Phase 7: Teams & Multi-tenancy

**Goal**: Small teams can share a workspace, invite members, and collaborate on a shared document library with role-based access controls.
**Depends on**: Phase 2
**Requirements**: TEAM-01, TEAM-02, TEAM-03, TEAM-04
**Success Criteria** (what must be TRUE):

1. User can create a named workspace from within the app
2. Workspace owner can invite a team member by email; invitee receives an invite link and joins the workspace on acceptance
3. Members have distinct roles (owner, member, viewer) that are enforced — viewers cannot modify documents, members cannot change workspace settings
4. All workspace members with access can browse the shared document library within the bounds of their assigned role
   **Plans**: TBD (est. 3)

---

## Progress Table

| Phase                        | Plans Complete | Status      | Completed |
| ---------------------------- | -------------- | ----------- | --------- |
| 1. Foundation & App Shell    | 2/2            | Complete    | 2026-04-03 |
| 2. Auth                      | 3/3            | Complete    | 2026-04-03 |
| 3. Upload & Storage          | 0/4            | Planned     | —         |
| 4. Ingestion Pipeline        | 0/4            | Not started | —         |
| 5. Document Library & Search | 0/5            | Not started | —         |
| 6. Cloud Connectors          | 0/3            | Not started | —         |
| 7. Teams & Multi-tenancy     | 0/3            | Not started | —         |
| 8. Search Accuracy           | 0/4            | Planned     | —         |
| 9. Integrations Backend      | 0/6            | Planned     | —         |

---

## Requirement Coverage

| Requirement | Phase   |
| ----------- | ------- |
| PLAT-03     | Phase 1 |
| AUTH-01     | Phase 2 |
| AUTH-02     | Phase 2 |
| AUTH-03     | Phase 2 |
| AUTH-04     | Phase 2 |
| AUTH-05     | Phase 2 |
| ING-01      | Phase 3 |
| ING-02      | Phase 3 |
| ING-05      | Phase 3 |
| PLAT-01     | Phase 3 |
| UND-01      | Phase 4 |
| UND-02      | Phase 4 |
| UND-03      | Phase 4 |
| UND-04      | Phase 4 |
| UND-05      | Phase 4 |
| ORG-01      | Phase 5 |
| ORG-02      | Phase 5 |
| ORG-03      | Phase 5 |
| RET-01      | Phase 5 |
| RET-02      | Phase 5 |
| RET-03      | Phase 5 |
| PLAT-02     | Phase 5 |
| ING-03      | Phase 6 |
| ING-04      | Phase 6 |
| TEAM-01     | Phase 7 |
| TEAM-02     | Phase 7 |
| TEAM-03     | Phase 7 |
| TEAM-04     | Phase 7 |

**Mapped: 28/28 ✓**

---

## Open Questions (surfaced by research)

1. **Redis hosting** — Upstash vs. Railway managed Redis (decide before Phase 1 completes)
2. **PyMuPDF AGPL license** — Requires Artifex commercial license for SaaS; resolve before public beta (legal blocker)
3. **Gmail OAuth app verification** — Google auto-revokes unverified apps; start verification no later than Phase 3
4. **PDF-to-image rendering for GPT-4o vision** — Confirm `pymupdf.get_pixmap()` or `pdf2image` approach during Phase 4 planning
5. **HNSW tuning under RLS** — Benchmark search recall with realistic row counts during Phase 5 planning
6. **Workspace schema timing** — `workspace_members` junction table design affects RLS across all tables; design before Phase 7 planning begins

### Phase 8: Improve search accuracy — hybrid search tuning, reranking, and embedding upgrade

**Goal:** Eliminate false positives and ensure the correct document ranks #1 for natural language queries, with latency under 1 second.
**Depends on:** Phase 5
**Plans:** 4 plans

Plans:
- [ ] 08-01-PLAN.md — Fix hybrid search SQL (FULL OUTER JOIN, equalized RRF, similarity threshold, HNSW tuning)
- [ ] 08-02-PLAN.md — Upgrade embedding model to text-embedding-3-large and increase chunk size to 512
- [ ] 08-03-PLAN.md — Add cross-encoder reranking and query expansion services
- [ ] 08-04-PLAN.md — Create re-ingestion background job for existing documents

### Phase 9: Integrations Backend — Gmail, Outlook, Dropbox, OneDrive, Google Drive, WhatsApp connector logic

**Goal:** All 6 provider connectors (Gmail, Google Drive, Outlook, OneDrive, Dropbox, WhatsApp) fully operational — each fetching documents into Tigris and feeding the existing ingestion pipeline via ARQ, with encrypted token storage, incremental sync cursors, and webhook-triggered updates.
**Requirements**: ING-03, ING-04
**Depends on:** Phase 8
**Plans:** 6 plans

Plans:
- [ ] 09-01-PLAN.md — Foundation: abstract connector, token encryption, schema migration, integrations router
- [ ] 09-02-PLAN.md — Gmail + Google Drive connectors (shared Google OAuth)
- [ ] 09-03-PLAN.md — Outlook + OneDrive connectors (shared MS Graph)
- [ ] 09-04-PLAN.md — Dropbox connector
- [ ] 09-05-PLAN.md — WhatsApp Baileys sidecar + connector
- [ ] 09-06-PLAN.md — Sync ARQ task, webhook receivers, worker registration

---

_Roadmap created: 2026-04-03_
