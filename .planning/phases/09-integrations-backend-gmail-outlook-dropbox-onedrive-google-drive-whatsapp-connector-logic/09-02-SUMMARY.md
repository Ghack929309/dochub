# Plan 09-02 Summary — Gmail & Google Drive Connectors

## What Was Done
Created Gmail and Google Drive connectors implementing the AbstractConnector interface, registered via `@register_connector` decorators.

### Files Created
- `backend/services/connectors/gmail.py` — GmailConnector
- `backend/services/connectors/google_drive.py` — GoogleDriveConnector
- `backend/services/connectors/__init__.py` — Package init triggering registrations

### Files Modified
- `backend/pyproject.toml` — Added `google-api-python-client>=2.100` and `google-auth-oauthlib>=1.0`

## Key Implementation Details

### GmailConnector (`@register_connector("GMAIL")`)
- **authenticate**: Builds `google.oauth2.credentials.Credentials`, proactive refresh if <5min to expiry
- **fetch_documents**: Incremental via `users.history.list(startHistoryId=cursor)`, initial via `messages.list(q="has:attachment")`. Max 50 results per page.
- **_process_message**: Iterates MIME parts, filters by _SUPPORTED_MIMES (pdf,docx,xlsx,jpeg,png,webp), dedup via synced_file_ids, downloads base64 attachment, uploads to Tigris via `storage._client.put_object()`, creates Document + IngestionJob rows
- **revoke**: POST to `https://oauth2.googleapis.com/revoke`
- **Rate limiting**: `_retry_on_rate_limit()` with exponential backoff on 429

### GoogleDriveConnector (`@register_connector("GOOGLE_DRIVE")`)
- **authenticate**: Same Google creds pattern, proactive refresh
- **fetch_documents**: Incremental via `changes().list(pageToken=cursor)`, initial via `files().list(q="'{folder}' in parents")`. Handles pagination. Cursor = `startPageToken` from `getStartPageToken()`.
- **Google-native doc export**: Docs/Sheets in `_EXPORTABLE_MIMES` are exported as PDF via `export_media()`
- **File download**: Standard files via `get_media()` + `MediaIoBaseDownload`
- **revoke**: Same Google OAuth revoke endpoint
- **50MB size limit** on non-exportable files

### Shared Patterns
- `_build_google_creds(source)` helper in both modules
- `_refresh_if_needed(creds)` proactive token refresh
- Dedup via `synced_file_ids` table with `provider_file_id` format: `gmail:{msg_id}:{att_id}` / `gdrive:{file_id}`
- Tigris upload via `storage._client.put_object(Bucket=storage._bucket, Key=key, Body=data, ContentType=mime)`
- Document rows with `source="Integration"`, IngestionJob QUEUED

## Decisions Applied
- D-05: Proactive token refresh (5-min buffer)
- D-08: historyId cursor (Gmail), startPageToken cursor (Drive)
- D-09: synced_file_ids dedup
- D-10: Exponential backoff on 429
- D-13: Supported MIME filter (PDF, DOCX, XLSX, JPEG, PNG, WEBP)
