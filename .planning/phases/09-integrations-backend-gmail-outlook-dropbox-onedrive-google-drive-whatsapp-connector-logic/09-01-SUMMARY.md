---
phase: 09-integrations-backend
plan: 01
status: complete
started: 2026-04-09
completed: 2026-04-09
---

## Summary

Built the shared foundation layer for all 6 provider connectors: abstract connector interface with registry pattern, AES-256-GCM token encryption service, connector orchestration service managing the full sync lifecycle, integrations REST router with 5 endpoints, and extended Prisma schema with WHATSAPP enum, sync_cursor, provider_metadata, and synced_file_ids table.

## Key Files

### Created
- `backend/services/connector_base.py` — AbstractConnector ABC with `authenticate`, `fetch_documents`, `revoke`, `get_provider_name` abstract methods + `@register_connector` decorator + `get_connector()` registry lookup
- `backend/services/token_encryption_service.py` — AES-256-GCM encrypt/decrypt using `cryptography` lib, key from `OAUTH_ENCRYPTION_KEY` env var (base64-encoded 32 bytes)
- `backend/services/connector_service.py` — ConnectorService with `connect_provider`, `disconnect_provider`, `sync_provider`, `get_sources` methods. Handles token encrypt/decrypt, auth refresh, fetch orchestration, synced_file_ids tracking, ARQ job enqueue, audit logging
- `backend/routers/integrations.py` — REST router: POST /connect (201), POST /{provider}/disconnect, GET /sources, POST /{provider}/sync (enqueues ARQ), GET /{source_id}/history. All auth-protected via `get_current_user`
- `frontend/prisma/migrations/20260408000000_integrations_schema/migration.sql` — SQL migration for WHATSAPP enum value, sync_cursor column, provider_metadata column, synced_file_ids table with unique constraint and indexes

### Modified
- `backend/config.py` — Added `oauth_encryption_key`, `whatsapp_sidecar_url`, `webhook_base_url` settings
- `backend/app.py` — Wired `integrations.router` into FastAPI app
- `backend/pyproject.toml` — Added `cryptography>=44.0` and `httpx>=0.27` to dependencies
- `frontend/prisma/schema.prisma` — Added WHATSAPP to SourceProvider enum, syncCursor + providerMetadata fields to ConnectedSource, SyncedFileId model with relations

## Decisions
- Connector registry uses a simple dict with `@register_connector` decorator — no plugin system overhead
- ConnectorService manages token encryption internally — connectors never see encrypted tokens
- Manual sync endpoint enqueues ARQ job (non-blocking) rather than calling ConnectorService directly
- `source["_new_sync_cursor"]` convention used for connectors to signal cursor updates back to the service

## Self-Check: PASSED
- [x] AbstractConnector importable with 4 abstract methods
- [x] TokenEncryptionService importable
- [x] ConnectorService importable with sync lifecycle methods
- [x] Integrations router wired into FastAPI app
- [x] Schema extended with WHATSAPP, sync_cursor, provider_metadata, SyncedFileId
