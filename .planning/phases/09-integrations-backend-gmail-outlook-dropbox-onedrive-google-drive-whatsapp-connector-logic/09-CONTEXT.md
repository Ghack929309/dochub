# Phase 9: Integrations Backend — Context

**Gathered:** 2026-04-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the backend connector layer for six external platforms: Gmail, Outlook, Dropbox, OneDrive, Google Drive, and WhatsApp. Each connector authenticates with its provider, discovers new documents, downloads them to Tigris, and enqueues them into the existing `process_document` ingestion pipeline. This phase is backend-only — no frontend UI for connecting/managing integrations (that belongs in a separate phase).

</domain>

<decisions>
## Implementation Decisions

### Connector Architecture

- **D-01:** Unified abstract base class (`AbstractConnector`) with shared auth/sync/error methods. Each provider implements `fetch_documents()`, `refresh_token()`, `handle_webhook()`, etc. Clean dependency injection, testable per provider.
- **D-02:** Dedicated ARQ task per provider (e.g., `sync_gmail`, `sync_dropbox`, `sync_whatsapp`). Each task instantiates the provider's connector and calls its sync method. Matches the existing `process_document` / `reindex_all_documents` pattern in `worker.py`.
- **D-03:** Connectors deposit files to Tigris via `StorageService`, create a `Document` record, then enqueue `process_document`. 100% reuse of existing ingestion pipeline. Source tracked via `Document.source` field.

### OAuth & Token Management

- **D-04:** Application-level AES-256-GCM encryption for OAuth tokens. Encrypt/decrypt in the Python service layer using the `cryptography` library. Encryption key stored as `OAUTH_ENCRYPTION_KEY` env var. Tokens are plaintext only in memory during API calls.
- **D-05:** Proactive token refresh — check `token_expires_at` before every API call. If expired or within 5-minute buffer, refresh first. Handle 401 as fallback for edge cases.
- **D-06:** Full cleanup on disconnect — call provider's revoke endpoint, set `ConnectedSource.status` to `DISCONNECTED`, clear encrypted tokens from DB, log to `AuditLog`. Previously imported documents remain in the library.

### Sync Strategy

- **D-07:** Webhooks-first, polling fallback. Use Gmail push notifications (Pub/Sub), Microsoft Graph change notifications, and Dropbox webhooks where available. Fall back to scheduled polling for providers without webhook support or when webhooks fail.
- **D-08:** Cursor/delta-based incremental sync. Store a sync cursor per `ConnectedSource` (Gmail `historyId`, Microsoft `deltaLink`, Dropbox cursor, Google Drive `startPageToken`). Only fetch changes since last sync.
- **D-09:** Provider file ID tracking for deduplication. Track provider-specific file IDs (Gmail message ID, Drive file ID, Dropbox file ID) per `ConnectedSource`. If we've seen the ID, skip. Provider-coupled but fast and avoids unnecessary downloads.
- **D-10:** Exponential backoff on sync errors (1m → 5m → 15m → 1h). After 3 consecutive failures, set `ConnectedSource.status` to `ERROR` and create a notification. Manual retry button available. Rate limiting handled with 429-aware backoff.

### WhatsApp Integration Design

- **D-11:** Self-hosted bridge using **Baileys** library (unofficial WhatsApp Web protocol). Requires a Node.js sidecar process or subprocess since the backend is Python — Baileys is a JS/TS library.
- **D-12:** Users connect WhatsApp via QR code scan in settings (like WhatsApp Web). Ingestion is scoped to a **specific contact or group** designated by the user — only media from that source gets processed.
- **D-13:** Ingest documents + images only (PDFs, JPG/PNG, DOC/DOCX sent as document attachments). Skip audio, video, stickers, and contact cards.
- **D-14:** Persistent encrypted session storage — Baileys auth state (creds + keys) encrypted with the same AES-256-GCM scheme (D-04) and stored in the database per user. Sessions reconnect automatically on server restart.

### Agent's Discretion

- Baileys sidecar architecture details (subprocess vs microservice vs in-process bridge)
- Webhook endpoint routing and verification implementation
- Specific retry intervals and backoff ceiling
- Sync cursor storage schema additions to `ConnectedSource`
- Provider-specific file ID tracking table design

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Existing Infrastructure

- `backend/worker.py` — ARQ worker configuration, registered tasks, max_jobs setting
- `backend/tasks/ingest.py` — Full ingestion pipeline (fetch → extract → classify → embed → persist)
- `backend/services/storage_service.py` — Tigris S3 client with presign + retry patterns
- `backend/services/upload_service.py` — Document creation + job enqueue pattern
- `backend/config.py` — Settings with existing OAuth env vars (google_client_id, dropbox_app_key, etc.)
- `backend/auth.py` — Supabase JWT auth pattern (JWKS verification)

### Database Schema

- `frontend/prisma/schema.prisma` — ConnectedSource, SyncHistory, SourceProvider enum, SourceStatus, SyncFrequency, NotificationType, AuditAction models

### Project Specs

- `frontend/PROJECT.md` — Full feature descriptions for Gmail (§1.3), Outlook (§1.4), Dropbox (§1.5), OneDrive (§1.6), Deduplication (§1.7), Processing Queue (§1.8), Connected Sources Management (§9)
- `.planning/REQUIREMENTS.md` — ING-03 (Gmail/Outlook), ING-04 (Drive/Dropbox/OneDrive)

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- `StorageService` — S3-compatible client for depositing fetched files to Tigris
- `process_document()` ARQ task — Provider-agnostic ingestion pipeline
- `JobService` — Job status tracking (QUEUED → PROCESSING → COMPLETED/FAILED)
- `get_current_user()` auth middleware — Supabase JWT validation for new router endpoints
- `Settings` pydantic model — Already has google_client_id, dropbox_app_key, onedrive_client_id

### Established Patterns

- Async services with `@lru_cache` singletons (StorageService, EmbeddingService)
- ARQ task registration in `WorkerSettings.functions` list
- Supabase client for DB operations via `httpx` (no ORM in Python backend)
- Cost tracking per job via `UserUsage` table

### Integration Points

- `backend/worker.py` → register new sync tasks
- `backend/routers/` → new `integrations.py` router for OAuth callbacks, status, disconnect
- `frontend/prisma/schema.prisma` → add WHATSAPP to SourceProvider enum, add sync cursor fields
- `backend/config.py` → add WhatsApp-specific config, OAUTH_ENCRYPTION_KEY

</code_context>

<specifics>
## Specific Ideas

- **Baileys for WhatsApp** — User specifically chose the self-hosted unofficial bridge via Baileys JS library over the official Meta Business API or Twilio
- **Group/contact filter for WhatsApp** — Not monitoring all messages; user designates a specific contact or group as the document ingestion source
- **Provider file IDs over content hashing** — User prefers tracking provider-native IDs for dedup rather than downloading + SHA-256 hashing; faster and avoids unnecessary bandwidth

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

_Phase: 09-integrations-backend-gmail-outlook-dropbox-onedrive-google-drive-whatsapp-connector-logic_
_Context gathered: 2026-04-08_
