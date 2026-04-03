# Phase 3: Upload & Storage - Context

**Gathered:** 2026-04-03
**Status:** Ready for planning

<domain>
## Phase Boundary

Get documents into DocOrganizer — via multi-file drag-and-drop/file picker upload, camera scan with crop, and duplicate detection before upload. Make the web app installable as a PWA. Files go directly to Tigris via presigned PUT URLs; backend stores metadata in Supabase.

**What is already done (do NOT rebuild):**

- Frontend `routes/platform/upload.tsx` — static bottom-sheet UI with drop zone, single file preview card, upload button, "Add another file" link (all unwired)
- Backend `config.py` — already has `tigris_access_key_id`, `tigris_secret_access_key`, `tigris_endpoint_url`, `tigris_bucket_name` settings
- Backend `routers/` — established router pattern for adding new endpoints
- Auth is wired — upload routes are behind AuthGuard layout (Phase 2)
- Icon component has `camera`, `upload`, `file-text`, `plus`, `x` icons

**What this phase delivers:**

- Multi-file upload via drag-and-drop and file picker with individual progress bars
- Presigned PUT URL flow — frontend requests URL from backend, uploads directly to Tigris
- Camera scan via dedicated `/scan` route with getUserMedia, cropperjs crop, multi-page PDF assembly via jspdf
- Pre-upload duplicate detection via client-side SHA-256 hash check against backend
- PWA manifest + service worker (app shell caching only)
- Document metadata records in Supabase after successful upload

</domain>

<decisions>
## Implementation Decisions

### Camera Scan Experience

- **D-01:** Dedicated `/scan` route — full-screen camera view, feels like a focused scanning app. User navigates from upload page or FAB.
- **D-02:** After capture, show preview with crop/rotate using cropperjs. User confirms before proceeding.
- **D-03:** Multi-page batch mode — after confirming one page, option to "Scan another page." All pages combine into a single multi-page PDF via jspdf.
- **D-04:** MVP scanner for v1 — manual shutter button, cropperjs for rectangular crop, jspdf for PDF assembly. No perspective correction, no edge detection overlay, no filters. Can upgrade in a future phase.

### Upload Flow & File Handling

- **D-05:** Multi-file upload — drop zone accepts multiple files at once. Each appears in a scrollable list with individual progress bars. Single "Upload All" button.
- **D-06:** Presigned URL per file — frontend requests a presigned PUT URL from backend for each file, then uploads directly to Tigris from the browser. Backend only stores metadata in Supabase after upload completes. Consistent with architecture decision (backend never streams file bytes).
- **D-07:** Max file size: 100 MB per file. Generous for large scanned documents and high-res images.
- **D-08:** Accepted file types: PDF, DOCX, XLSX, images (PNG, JPG, HEIC), TXT, CSV — per ING-01 requirements.

### Duplicate Detection

- **D-09:** Pre-upload hash check — compute SHA-256 client-side when user selects files. Send hash to backend to check against existing document records. User sees duplicate warning before any bytes are uploaded. Saves bandwidth.
- **D-10:** Inline warning per duplicate file — yellow warning badge in the file list showing "Duplicate of [existing doc name]" with "Upload anyway" and "Skip" buttons. No modal interruption.

### PWA & Installability

- **D-11:** App shell caching only for v1 — UI loads offline (navigation, empty states), but documents require connectivity. Simplest service worker approach. Offline document viewing (PLAT-02) deferred to Phase 5 when document library exists.
- **D-12:** Install prompt on second visit — let the browser show the native "Add to Home Screen" banner. No custom install prompt UI.

### Claude's Discretion

- Service worker implementation approach (Workbox vs custom)
- PWA manifest icon sizes and splash screen config
- Upload progress indicator style (bar vs percentage vs both)
- File list UI layout for multi-file upload (how to present the list in the bottom sheet)
- How to handle upload failures (retry button, auto-retry, etc.)
- Supabase document table schema (columns for metadata, hash, file path, status)
- Whether to add a "processing" status badge on newly uploaded documents

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

No external specs — requirements fully captured in decisions above and REQUIREMENTS.md (ING-01, ING-02, ING-05, PLAT-01).

### Key source files

- `frontend/app/routes/platform/upload.tsx` — existing static upload UI to wire
- `backend/config.py` — Tigris and Supabase settings already declared
- `backend/routers/` — router pattern for new endpoints

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- `Icon` component: has `camera`, `upload`, `file-text`, `plus`, `x`, `check-circle`, `alert-triangle` icons — covers upload flow UI needs
- `AuthGuard` layout: all platform routes already protected
- Supabase client singleton (`frontend/app/services/supabase.ts`): available for metadata writes
- Backend auth middleware (`backend/auth.py`): `get_current_user` dependency for protected endpoints

### Established Patterns

- React Router 7 route modules with `meta()` exports
- Tailwind CSS with custom theme tokens (`bg-bg`, `bg-surface`, `text-text-primary`, `bg-accent`, etc.)
- Backend FastAPI routers in `backend/routers/` package
- Pydantic settings for config (`backend/config.py`)

### Integration Points

- `frontend/app/routes.ts` — needs `/scan` route added, upload route already registered
- `backend/app.py` — needs new upload/presign router mounted
- Tigris (S3-compatible) — presigned PUT via boto3/aioboto3

</code_context>

<specifics>
## Specific Ideas

- The existing `upload.tsx` bottom-sheet design should be preserved and enhanced — add multi-file list, progress bars, duplicate warnings
- Camera scan should feel like a dedicated app experience at `/scan`, not a modal
- The iPhone Notes scanner is the aspirational reference — v1 ships MVP (manual shutter + cropperjs + jspdf), future phases can add edge detection & perspective correction
- Scanned multi-page PDFs should feel like first-class documents — same as any uploaded PDF

</specifics>

<deferred>
## Deferred Ideas

- Edge detection overlay on camera viewfinder (future scanner upgrade)
- Auto-capture when document edges stabilize (future scanner upgrade)
- Perspective correction / 4-corner warp (future scanner upgrade)
- Camera filters (Color, Grayscale, B&W, Photo) (future scanner upgrade)
- Offline document viewing (PLAT-02 — Phase 5)
- Custom PWA install prompt UI

</deferred>

---

_Phase: 03-upload-storage_
_Context gathered: 2026-04-03_
