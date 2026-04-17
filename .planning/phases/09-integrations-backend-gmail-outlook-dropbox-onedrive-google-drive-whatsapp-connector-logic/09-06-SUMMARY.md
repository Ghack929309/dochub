# Plan 09-06 Summary — Sync Task + Webhooks

## What Was Done
Wired sync pipeline: ARQ task, webhook receivers, and worker registration to make all connectors operational.

### Files Created
- `backend/tasks/sync.py` — `sync_provider` ARQ task function

### Files Modified
- `backend/worker.py` — Registered `sync_provider` in WorkerSettings.functions (600s timeout)
- `backend/routers/integrations.py` — Added Gmail and Dropbox webhook endpoints

## Key Implementation Details

### ARQ Task (`sync_provider`)
- Follows same pattern as `process_document`: creates Supabase client, uses cached StorageService/TokenEncryptionService
- Gets Redis from ARQ ctx for job enqueueing
- Calls `ConnectorService.sync_provider(connected_source_id)`
- 600s (10min) timeout to handle large initial syncs

### Gmail Webhook (`POST /integrations/webhooks/gmail`)
- Decodes Pub/Sub base64 `message.data` → extracts `emailAddress`
- Looks up ConnectedSource by GMAIL provider where `provider_metadata.email` matches
- Enqueues `sync_provider` ARQ job
- No auth required (Google sends push notifications) — returns 200 immediately

### Dropbox Webhook
- **GET /integrations/webhooks/dropbox** — Challenge verification (returns `challenge` param as PlainText)
- **POST /integrations/webhooks/dropbox** — Validates `X-Dropbox-Signature` (HMAC-SHA256 of body with app_secret), matches `account_id` in provider_metadata, enqueues sync

### Manual Sync
- `POST /integrations/{provider}/sync` (from Plan 01) already enqueues `sync_provider` via ARQ — no changes needed

## Worker Functions Registered
1. `process_document` — Document ingestion pipeline
2. `reindex_all_documents` — Full reindex (7200s timeout)
3. `sync_provider` — Provider sync (600s timeout)
