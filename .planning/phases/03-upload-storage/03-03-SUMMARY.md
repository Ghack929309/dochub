# Plan 03-03 Summary: Upload UI Wiring

**Status:** Complete (pending human verification)
**Completed:** 2026-04-04

## What Was Built

- Created `frontend/app/types/upload.ts` — TypeScript types:
  - `UploadStatus`: "pending" | "hashing" | "checking" | "uploading" | "confirming" | "done" | "error" | "skipped"
  - `DuplicateInfo`: { document_id, filename }
  - `UploadFile`: { id, file, status, progress, sha256Hash, objectKey, error, duplicate }
- Created `frontend/app/services/upload.ts` — upload service module:
  - `getAuthHeaders()` — gets Supabase session token
  - `computeSHA256(file)` — SHA-256 via Web Crypto API
  - `checkDuplicates(hashes)` — POST /upload/check-duplicate
  - `requestPresignedUrl(...)` — POST /upload/presign
  - `uploadFileToTigris(url, file, onProgress)` — XMLHttpRequest PUT with progress events
  - `confirmUpload(...)` — POST /upload/confirm
- Rewrote `frontend/app/routes/platform/upload.tsx`:
  - Multi-file drag-and-drop zone with drag highlight state
  - Hidden `<input type="file" multiple>` for file picker
  - File list with per-file status indicators (hashing, checking, uploading with progress bar, done, error, skipped)
  - Duplicate detection with yellow warning bar: "Upload anyway" / "Skip" buttons
  - "Upload All" button processes files sequentially
  - "Scan Document" link to /scan
  - Remove file (X) and retry (refresh-cw) buttons
  - Preserves existing bottom-sheet visual structure

## Key Decisions Implemented

- **D-05:** Multi-file support via drag-and-drop and file picker
- **D-06:** 100 MB max enforced by backend (Pydantic), frontend accepts same types
- **D-07:** SHA-256 computed client-side via Web Crypto, checked against backend for duplicates
- **D-08:** Drop zone with "Drag & drop files here" and accepted format list
- **D-09:** Individual progress bars per file during upload
- **D-10:** Sequential file upload (not parallel) to avoid overwhelming browser

## Verification Results

```
npx tsc --noEmit → 0 errors
```

## Files Created/Modified

| File                                      | Action                            |
| ----------------------------------------- | --------------------------------- |
| `frontend/app/types/upload.ts`            | Created — upload type definitions |
| `frontend/app/services/upload.ts`         | Created — upload service module   |
| `frontend/app/routes/platform/upload.tsx` | Rewritten — multi-file upload UI  |

## Commits

- `46aa3fb` feat(03-03): wire multi-file upload with progress, duplicate detection, and presigned PUT

## Deviations from Plan

None.
