# Phase 3: Upload & Storage - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-03
**Phase:** 03-upload-storage
**Areas discussed:** Camera scan experience, Upload flow & file handling, Duplicate detection behavior, PWA & installability

---

## Camera Scan Experience

### Q1: How should the camera scanner be accessed?

| Option                       | Description                                                | Selected |
| ---------------------------- | ---------------------------------------------------------- | -------- |
| Dedicated `/scan` route      | Full-screen camera view, feels like a focused scanning app | ✓        |
| Modal overlay on upload page | Camera opens over the upload sheet                         |          |
| Tab within upload page       | Upload page gets "File" and "Scan" tabs                    |          |

**User's choice:** Dedicated `/scan` route
**Notes:** None

### Q2: After capture, what should happen?

| Option                    | Description                                                               | Selected |
| ------------------------- | ------------------------------------------------------------------------- | -------- |
| Preview with crop/rotate  | Show captured image with handles to crop edges and rotate. User confirms. | ✓        |
| Auto-enhance then preview | Capture → auto-crop/perspective-correct → show result                     |          |
| Instant upload            | Capture goes straight to upload                                           |          |

**User's choice:** Preview with crop/rotate
**Notes:** None

### Q3: Should the scanner support multi-page scanning?

| Option           | Description                                                                                  | Selected |
| ---------------- | -------------------------------------------------------------------------------------------- | -------- |
| Yes — batch mode | After confirming one page, option to "Scan another page." All pages combine into single PDF. | ✓        |
| Single page only | One capture per scan session                                                                 |          |
| You decide       | Claude picks                                                                                 |          |

**User's choice:** Batch mode
**Notes:** None

### Q4: Crop/perspective correction approach?

| Option                      | Description                                                                    | Selected |
| --------------------------- | ------------------------------------------------------------------------------ | -------- |
| Client-side with JS library | cropperjs or canvas-based for manual crop. Perspective correction client-side. | ✓        |
| Server-side processing      | Upload raw capture, backend applies correction with Python (OpenCV/Pillow)     |          |
| Hybrid                      | Client shows manual crop, perspective auto-correction server-side              |          |

**User's choice:** Client-side with JS library
**Notes:** User wants full UX like iPhone document scanner. Research showed no single OSS web library replicates this end-to-end.

### Q5: How much of the iPhone scanner experience for v1?

| Option          | Description                                                                                             | Selected |
| --------------- | ------------------------------------------------------------------------------------------------------- | -------- |
| Full experience | Edge detection overlay, auto-capture, 4-corner crop, perspective correction, filters, multi-page PDF    |          |
| Core only       | Manual shutter, 4-corner crop, perspective correction, multi-page PDF. Skip edge detection and filters. |          |
| MVP             | Manual shutter, basic rectangular crop (cropperjs), multi-page PDF (jspdf). No perspective correction.  | ✓        |

**User's choice:** MVP
**Notes:** Can upgrade in future phase. iPhone Notes scanner is aspirational reference.

---

## Upload Flow & File Handling

### Q1: Multi-file or single-file upload?

| Option                | Description                                                                                              | Selected |
| --------------------- | -------------------------------------------------------------------------------------------------------- | -------- |
| Multi-file upload     | Drop zone accepts multiple files. Each in a list with individual progress bars. One "Upload All" button. | ✓        |
| Single file at a time | Current design. Upload one, "Add another file" for next.                                                 |          |
| You decide            | Claude picks                                                                                             |          |

**User's choice:** Multi-file upload
**Notes:** None

### Q2: How should files get to Tigris storage?

| Option                 | Description                                                                                                 | Selected |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- | -------- |
| Presigned URL per file | Frontend requests presigned PUT URL from backend, uploads directly to Tigris. Backend only stores metadata. | ✓        |
| Backend proxy          | Frontend sends files to backend endpoint, backend streams to Tigris.                                        |          |

**User's choice:** Presigned URL per file
**Notes:** Consistent with architecture decision in PROJECT.md.

### Q3: Max file size limit?

| Option          | Description           | Selected |
| --------------- | --------------------- | -------- |
| 25 MB per file  | Covers most documents |          |
| 50 MB per file  | More generous         |          |
| 100 MB per file | Very permissive       | ✓        |

**User's choice:** 100 MB per file
**Notes:** None

---

## Duplicate Detection Behavior

### Q1: When should duplicates be checked?

| Option                                           | Description                                                                   | Selected |
| ------------------------------------------------ | ----------------------------------------------------------------------------- | -------- |
| On file select (before upload)                   | Compute SHA-256 client-side, send hash to backend pre-check. Saves bandwidth. | ✓        |
| After upload completes                           | Upload first, then backend checks hash. Simpler client.                       |          |
| Both — quick client check, confirmed server-side | Client pre-check, server re-verifies after upload.                            |          |

**User's choice:** On file select (before upload)
**Notes:** None

### Q2: How to present the duplicate choice?

| Option                  | Description                                                                | Selected |
| ----------------------- | -------------------------------------------------------------------------- | -------- |
| Inline warning per file | Yellow warning badge in file list. "Upload anyway" / "Skip" buttons.       | ✓        |
| Modal dialog            | Popup showing existing doc side-by-side. "Replace" / "Keep both" / "Skip". |          |
| You decide              | Claude picks                                                               |          |

**User's choice:** Inline warning per file
**Notes:** Stays in flow, no modal interruption.

---

## PWA & Installability

### Q1: What should be available offline in v1?

| Option                                  | Description                                                                | Selected |
| --------------------------------------- | -------------------------------------------------------------------------- | -------- |
| App shell only                          | UI loads offline, documents require connectivity. Simplest service worker. | ✓        |
| App shell + previously viewed documents | Cache metadata and previews for opened docs.                               |          |
| You decide                              | Claude picks                                                               |          |

**User's choice:** App shell only
**Notes:** PLAT-02 (offline document viewing) deferred to Phase 5.

### Q2: When should the install prompt appear?

| Option                          | Description                                | Selected |
| ------------------------------- | ------------------------------------------ | -------- |
| After first successful upload   | Contextual moment                          |          |
| On second visit                 | Browser native "Add to Home Screen" banner | ✓        |
| Never prompt — just pass checks | Let browser handle natively                |          |

**User's choice:** On second visit
**Notes:** No custom install prompt UI needed.

---

## Claude's Discretion

- Service worker implementation approach (Workbox vs custom)
- PWA manifest icon sizes and splash screen config
- Upload progress indicator style
- File list UI layout for multi-file upload
- Upload failure handling (retry button, auto-retry, etc.)
- Supabase document table schema
- "Processing" status badge on newly uploaded documents

## Deferred Ideas

- Edge detection overlay on camera viewfinder
- Auto-capture when document edges stabilize
- Perspective correction / 4-corner warp
- Camera filters (Color, Grayscale, B&W, Photo)
- Offline document viewing (PLAT-02)
- Custom PWA install prompt UI
