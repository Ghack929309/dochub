# Plan 09-05 Summary — WhatsApp Baileys Sidecar + Connector

## What Was Done
Created WhatsApp integration using a Baileys Node.js sidecar service (HTTP bridge) and a Python connector.

### Files Created
- `backend/whatsapp_sidecar/package.json` — Node.js dependencies (Baileys, Express, pino)
- `backend/whatsapp_sidecar/index.js` — Express HTTP server wrapping Baileys WebSocket
- `backend/whatsapp_sidecar/Dockerfile` — Container for sidecar deployment
- `backend/services/connectors/whatsapp.py` — WhatsAppConnector calling sidecar

### Files Modified
- `backend/services/connectors/__init__.py` — Added whatsapp import

## Key Implementation Details

### Baileys Sidecar (`index.js`)
- **POST /connect**: Start Baileys session, return QR data or connected status
- **GET /status**: Check session connection state
- **GET /qr/:userId**: Get current QR code data for frontend rendering
- **POST /messages**: Fetch buffered media messages filtered by contacts/groups
- **POST /disconnect**: Logout, delete session files
- Session persistence via `useMultiFileAuthState()` in `./auth_sessions/{userId}/`
- Auto-reconnect on connectionClosed/connectionLost with backoff
- Real-time message buffering via `messages.upsert` event with `downloadMediaMessage`

### WhatsAppConnector (`@register_connector("WHATSAPP")`)
- **authenticate**: Checks sidecar /status, initiates /connect if needed, returns QR data in _provider_metadata
- **fetch_documents**: POST /messages with since/contacts/groups filter, processes base64 media
- **revoke**: POST /disconnect to sidecar
- Sidecar URL from `settings.whatsapp_sidecar_url` (default localhost:3001)
- Timeout: 30s for /messages, 10s for other endpoints
- Handles ConnectError gracefully with descriptive error

## Decisions Applied
- D-11: Baileys Node.js sidecar bridged via HTTP
- D-12: Contact/group filtering via provider_metadata
- D-13: MIME type filtering for documents and images
- D-14: Session persistence via useMultiFileAuthState
