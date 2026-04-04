# Plan 03-04 Summary: Camera Scan Route

**Status:** Complete (pending human verification)
**Completed:** 2026-04-04

## What Was Built

- Installed `cropperjs@2` and `jspdf@4` in frontend
- Created `frontend/app/services/scanner.ts`:
  - `startCamera(videoEl, facingMode)` — getUserMedia with rear camera at 1080p ideal
  - `stopCamera(stream)` — stops all tracks
  - `captureFrame(videoEl)` — draws video frame to canvas, returns JPEG data URL
  - `assemblePagesToPdf(pages)` — creates jsPDF document, scales images to fit pages, returns File
- Created `frontend/app/routes/platform/scan.tsx` — three-phase flow:
  - **Camera phase:** Full-screen dark viewfinder, video element fills viewport, circular white shutter button, back button to /upload, page count badge
  - **Crop phase:** Captured image with cropperjs v2 overlay, Retake / Rotate / Confirm buttons
  - **Review phase:** 2-column thumbnail grid of scanned pages, delete per page, "Scan Another Page" button, "Done — Create PDF" with upload progress
- Registered route in `frontend/app/routes.ts` as `/scan` inside auth-guarded layout
- Upload flow reuses `requestPresignedUrl`, `uploadFileToTigris`, `confirmUpload` from upload service

## Key Decisions Implemented

- **D-01:** Manual shutter button (no auto-capture), full-screen viewfinder
- **D-02:** No edge detection or perspective correction (deferred)
- **D-03:** Multi-page batch mode — "Scan Another Page" returns to camera
- **D-04:** jsPDF for PDF assembly from scanned pages

## Verification Results

```
npx tsc --noEmit → 0 errors
grep confirms route("scan") in routes.ts
```

## Files Created/Modified

| File                                    | Action                                |
| --------------------------------------- | ------------------------------------- |
| `frontend/package.json`                 | Modified — added cropperjs, jspdf     |
| `frontend/package-lock.json`            | Modified — dependency lock            |
| `frontend/app/services/scanner.ts`      | Created — camera/PDF helpers          |
| `frontend/app/routes/platform/scan.tsx` | Created — camera → crop → review flow |
| `frontend/app/routes.ts`                | Modified — registered /scan route     |

## Commits

- `1f24b95` feat(03-04): add camera scan route with crop, multi-page batch, and PDF upload

## Deviations from Plan

- Used cropperjs v2 Web Components API (`getCropperImage().$rotate("90deg")`, `getCropperSelection().$toCanvas()`) instead of v1-style API assumed in the plan. No CSS import needed (v2 uses Shadow DOM).
