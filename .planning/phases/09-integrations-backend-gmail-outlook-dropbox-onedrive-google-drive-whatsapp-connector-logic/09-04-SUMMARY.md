# Plan 09-04 Summary — Dropbox Connector

## What Was Done
Created Dropbox connector using the official `dropbox` Python SDK with cursor-based incremental sync.

### Files Created
- `backend/services/connectors/dropbox_connector.py` — DropboxConnector (named to avoid shadowing `dropbox` package)

### Files Modified
- `backend/services/connectors/__init__.py` — Added dropbox_connector import
- `backend/pyproject.toml` — Added `dropbox>=12.0`

## Key Implementation Details

### DropboxConnector (`@register_connector("DROPBOX")`)
- **authenticate**: Uses `dbx.check_and_refresh_access_token()` for auto-refresh via SDK
- **fetch_documents**: `files_list_folder` for initial sync, `files_list_folder_continue(cursor)` for incremental. Handles cursor expiry (ListFolderError) with full-scan fallback. Filters by extension (not MIME — Dropbox uses file extensions).
- **_process_entry**: Extension-based filtering, 50MB size limit, dedup via `dropbox:{entry.id}`
- **revoke**: `dbx.auth_token_revoke()` for server-side revocation
- **_retry_call**: Exponential backoff on RateLimitError with `e.backoff`

## Decisions Applied
- D-05: Auto-refresh via Dropbox SDK
- D-08: `list_folder/continue` cursor, cursor expiry fallback
- D-09: synced_file_ids dedup
- D-10: RateLimitError retry with backoff
- D-13: Extension-based MIME filtering
