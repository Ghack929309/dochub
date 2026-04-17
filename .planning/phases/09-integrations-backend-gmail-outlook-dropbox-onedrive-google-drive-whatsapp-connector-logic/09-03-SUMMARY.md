# Plan 09-03 Summary — Outlook & OneDrive Connectors

## What Was Done
Created Outlook and OneDrive connectors using MS Graph API with shared MSAL token management.

### Files Created
- `backend/services/connectors/outlook.py` — OutlookConnector
- `backend/services/connectors/onedrive.py` — OneDriveConnector

### Files Modified
- `backend/services/connectors/__init__.py` — Added imports for outlook, onedrive
- `backend/pyproject.toml` — Added `msal>=1.28`

## Key Implementation Details

### Shared MS Graph Utilities (in outlook.py, imported by onedrive.py)
- `_build_msal_app()` — ConfidentialClientApplication with onedrive_client_id/secret
- `_refresh_ms_token(source, scopes)` — MSAL refresh with rotation (new refresh_token saved)
- `_graph_get(client, url, token)` — GET with retry on 429/503 (reads Retry-After header)

### OutlookConnector (`@register_connector("OUTLOOK")`)
- **fetch_documents**: deltaLink cursor for incremental sync, initial via `?$filter=hasAttachments eq true`. Processes each message's attachments — skips inline, filters by MIME type, dedup via synced_file_ids (`outlook:{msg_id}:{att_id}`).
- **revoke**: MS has no programmatic revoke — logs info, returns True

### OneDriveConnector (`@register_connector("ONEDRIVE")`)
- **fetch_documents**: `drive/root/delta` or `drive/items/{folder_id}/delta` with deltaLink cursor. Skips folders and deleted items (`@removed`). 50MB file limit. Dedup via `onedrive:{item_id}`.
- Downloads via `/items/{id}/content` with `follow_redirects=True`
- **revoke**: Same as Outlook — no programmatic revoke

## Decisions Applied
- D-05: Proactive token refresh (5-min buffer) via MSAL
- D-08: deltaLink cursor for incremental sync
- D-09: synced_file_ids dedup
- D-10: Retry on 429/503 with Retry-After header
- D-13: Supported MIME filter
- MS refresh token rotation handled (new refresh_token always saved)
