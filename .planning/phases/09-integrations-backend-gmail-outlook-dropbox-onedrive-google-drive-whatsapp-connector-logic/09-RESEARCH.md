# Phase 9: Integrations Backend — Research

**Created:** 2026-04-08

## Standard Stack

### Python Libraries (Backend Connectors)

| Provider         | Library                                             | Version         | Notes                                                                                      |
| ---------------- | --------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------ |
| Gmail            | `google-api-python-client` + `google-auth-oauthlib` | 2.194.0 / 1.3.1 | Official Google SDK. Maintenance mode but stable. Gmail API v1 for messages/attachments.   |
| Google Drive     | `google-api-python-client`                          | 2.194.0         | Same SDK, different service. `drive.files.list()` + `drive.files.get_media()`.             |
| Outlook          | `msgraph-sdk`                                       | 1.55.0          | Official Microsoft Graph SDK. Async-first. `Mail.Read` scope for attachments.              |
| OneDrive         | `msgraph-sdk`                                       | 1.55.0          | Same SDK. `Files.Read` scope. Delta queries via `/drive/root/delta`.                       |
| Dropbox          | `dropbox`                                           | 12.0.2          | Official Dropbox SDK. `files_list_folder` + `files_download`. Has built-in cursor support. |
| WhatsApp         | `baileys` (Node.js sidecar)                         | 7.0.0-rc.9      | WhiskeySockets/Baileys. Unofficial WhatsApp Web protocol. Requires Node.js subprocess.     |
| Token Encryption | `cryptography`                                      | latest          | `Fernet` or `AESGCM` from `cryptography.hazmat.primitives.ciphers.aead`.                   |

### Shared OAuth Dependencies

- `google-auth` — Google credential management
- `google-auth-oauthlib` — OAuth 2.0 flow for Google (Gmail + Drive)
- `azure-identity` — Azure credential provider for Microsoft Graph (Outlook + OneDrive)
- `httpx` — Async HTTP client (already in project) for token refresh/revoke calls

## Architecture Patterns

### Abstract Connector Base Class

```python
from abc import ABC, abstractmethod

class AbstractConnector(ABC):
    """Base class for all provider connectors."""

    @abstractmethod
    async def authenticate(self, connected_source: dict) -> dict:
        """Validate/refresh credentials. Returns updated token dict."""

    @abstractmethod
    async def fetch_documents(self, connected_source: dict) -> list[dict]:
        """Discover and download new documents since last sync cursor."""

    @abstractmethod
    async def revoke(self, connected_source: dict) -> bool:
        """Revoke OAuth tokens at provider."""

    @abstractmethod
    def get_provider_name(self) -> str:
        """Return SourceProvider enum value."""
```

### Connector → Ingestion Pipeline Bridge

Each connector's `fetch_documents()`:

1. Lists new files via provider API (using stored cursor)
2. Downloads file bytes
3. Uploads to Tigris via `StorageService.upload_bytes(object_key, data, content_type)`
4. Creates `Document` row in Supabase with `source` = provider name
5. Creates `IngestionJob` + enqueues `process_document` ARQ task
6. Updates `ConnectedSource.last_sync_at`, sync cursor, `SyncHistory`

### Token Encryption Service

```python
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import os, base64

class TokenEncryptionService:
    def __init__(self, key_b64: str):  # OAUTH_ENCRYPTION_KEY env var
        self._key = base64.b64decode(key_b64)
        self._gcm = AESGCM(self._key)

    def encrypt(self, plaintext: str) -> str:
        nonce = os.urandom(12)
        ct = self._gcm.encrypt(nonce, plaintext.encode(), None)
        return base64.b64encode(nonce + ct).decode()

    def decrypt(self, ciphertext_b64: str) -> str:
        raw = base64.b64decode(ciphertext_b64)
        nonce, ct = raw[:12], raw[12:]
        return self._gcm.decrypt(nonce, ct, None).decode()
```

### Webhook vs Polling Per Provider

| Provider     | Discovery Method              | Mechanism                                           | Cursor/Delta      |
| ------------ | ----------------------------- | --------------------------------------------------- | ----------------- |
| Gmail        | Webhook (push)                | Google Pub/Sub → POST webhook                       | `historyId`       |
| Outlook      | Webhook (change notification) | MS Graph subscriptions → POST webhook               | `deltaLink`       |
| Google Drive | Webhook (push)                | Changes.watch → POST webhook                        | `startPageToken`  |
| Dropbox      | Webhook                       | Dropbox webhook → POST, then `list_folder/continue` | `cursor`          |
| OneDrive     | Webhook (change notification) | MS Graph subscriptions → POST webhook               | `deltaLink`       |
| WhatsApp     | Real-time events              | Baileys socket `messages.upsert` event              | Message timestamp |

### Baileys Sidecar Architecture

Since Baileys is a Node.js library and the backend is Python:

**Recommended: HTTP microservice sidecar**

- Small Express/Fastify server wrapping Baileys
- Exposes: `POST /connect` (QR generation), `GET /qr/:userId` (QR stream), `POST /disconnect`
- Pushes incoming documents to Python backend via HTTP callback
- Auth state stored in DB via Python backend API calls
- Runs as separate process alongside the ARQ worker

**Alternative: subprocess bridge** — Python spawns Node.js process, communicates via stdin/stdout JSON lines. Simpler but harder to scale.

## Schema Additions Required

### ConnectedSource Extensions

- Add `WHATSAPP` to `SourceProvider` enum
- Add `sync_cursor` text field (stores provider-specific cursor: historyId, deltaLink, etc.)
- Add `provider_metadata` JSON field (stores WhatsApp group/contact JID, watched folder path, etc.)

### New Table: `synced_file_ids`

```sql
CREATE TABLE synced_file_ids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connected_source_id UUID NOT NULL REFERENCES connected_sources(id) ON DELETE CASCADE,
  provider_file_id TEXT NOT NULL,
  document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  synced_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(connected_source_id, provider_file_id)
);
CREATE INDEX idx_synced_file_ids_source ON synced_file_ids(connected_source_id);
```

## Common Pitfalls

1. **Gmail historyId gaps** — If historyId is too old (>7 days), Google returns 404. Must handle by falling back to full message list.
2. **Microsoft Graph token refresh** — `azure-identity` handles refresh automatically if you use `ClientSecretCredential`, but for user-delegated tokens you need manual refresh via `/oauth2/v2.0/token`.
3. **Dropbox cursor expiry** — Cursors can expire. `list_folder/continue` returns error, fall back to `list_folder` from root.
4. **Baileys session disconnect** — WhatsApp can terminate sessions at any time ("logged out from another device"). Need reconnect logic and user notification.
5. **Rate limits** — Gmail: 250 quota units/user/sec. Graph: 10k requests/10min. Dropbox: 200 calls/min. Must implement per-provider rate limiting.
6. **Large attachments** — Gmail attachments >5MB require separate `messages.attachments.get()` call. Must stream, not buffer in memory.

## Don't Hand-Roll

- OAuth flow — use provider SDKs, don't build raw HTTP token exchange
- Token refresh — use SDK credential objects that auto-refresh
- Webhook verification — use provider-specific verification (Google: Bearer token, MS Graph: validation token response, Dropbox: challenge response)
- File type detection — use `content_type` from provider metadata, don't guess

---

_Research for Phase 09_
_Created: 2026-04-08_
