# Plan 03-01 Summary: Backend Upload Subsystem

**Status:** Complete
**Completed:** 2026-04-04

## What Was Built

- Installed `boto3` in backend via `uv add boto3` (v1.42.82)
- Rewrote `backend/models.py` — replaced 2-line placeholder with full Pydantic models:
  - `PresignRequest` (filename, content_type, file_size with max 100MB, sha256_hash with regex validation)
  - `PresignResponse` (upload_url, object_key)
  - `DuplicateCheckRequest` (sha256_hashes list, min 1, max 20)
  - `DuplicateMatch`, `DuplicateCheckResponse`
  - `ConfirmUploadRequest`, `DocumentRecord`
  - `ACCEPTED_CONTENT_TYPES` set (PDF, DOCX, XLSX, PNG, JPEG, HEIC, TXT, CSV)
  - `MAX_FILE_SIZE = 100 * 1024 * 1024`
  - SQL schema comment for `documents` table
- Created `backend/storage.py` — `get_s3_client()` using Tigris config, `generate_presigned_put_url()` for presigned PUT URLs
- Created `backend/routers/upload.py` — 3 endpoints, all `Depends(get_current_user)`:
  - `POST /upload/presign` — validates content_type, generates object_key as `{user_id}/{uuid}/{filename}`, returns presigned URL
  - `POST /upload/check-duplicate` — queries Supabase `documents` table for matching SHA-256 hashes
  - `POST /upload/confirm` — inserts document metadata row with `status="uploaded"`
- Updated `backend/app.py` — imported and mounted `upload.router`
- Created `backend/tests/test_upload.py` — 6 tests using FastAPI `dependency_overrides` for auth mocking:
  - `test_presign_requires_auth` (401)
  - `test_presign_rejects_invalid_content_type` (400)
  - `test_presign_rejects_oversized_file` (422)
  - `test_presign_rejects_invalid_hash` (422)
  - `test_check_duplicate_requires_auth` (401)
  - `test_confirm_requires_auth` (401)

## Key Decisions Implemented

- **D-03:** Tigris S3-compatible storage via boto3 presigned PUT URLs
- **D-06:** 100 MB max file size enforced via Pydantic model validation
- **D-07:** SHA-256 hash-based duplicate detection against Supabase `documents` table

## Verification Results

```
uv run python -m pytest tests/ -v → 14 passed (8 existing + 6 new)
```

## Files Created/Modified

| File                           | Action                            |
| ------------------------------ | --------------------------------- |
| `backend/pyproject.toml`       | Modified — added boto3 dependency |
| `backend/uv.lock`              | Modified — dependency lock        |
| `backend/models.py`            | Rewritten — full Pydantic models  |
| `backend/storage.py`           | Created — Tigris S3 integration   |
| `backend/routers/upload.py`    | Created — 3 upload endpoints      |
| `backend/app.py`               | Modified — mounted upload router  |
| `backend/tests/test_upload.py` | Created — 6 upload tests          |

## Commits

- `6505b1b` feat(03-01): create upload subsystem — presign, dup-check, confirm endpoints
- `283c4ee` test(03-01): add upload endpoint tests

## Deviations from Plan

- Used FastAPI `dependency_overrides` for auth mocking in tests instead of `@patch` on the dependency function — `@patch` doesn't work with FastAPI's DI resolution.
