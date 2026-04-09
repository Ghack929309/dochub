# Phase 9: Integrations Backend — Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-08
**Phase:** 09-integrations-backend-gmail-outlook-dropbox-onedrive-google-drive-whatsapp-connector-logic
**Areas discussed:** Connector Architecture, OAuth & Token Management, Sync Strategy, WhatsApp Integration Design

---

## Connector Architecture

### Q1: How should the connector layer be structured?

| Option                            | Description                                                                                                                                                               | Selected |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Unified abstract base class       | One AbstractConnector with shared auth/sync/error methods. Each provider implements fetch_documents(), refresh_token(), etc. Clean DI, testable, but more upfront design. | ✓        |
| Independent per-provider services | Each provider is a standalone service module. Shared utilities imported as needed. Faster to build, but patterns may drift.                                               |          |
| Strategy pattern with registry    | Single ConnectorService with provider-specific strategy objects injected. Middle ground.                                                                                  |          |

**User's choice:** Unified abstract base class
**Notes:** None

### Q2: How should connector sync jobs register with the ARQ worker?

| Option                                 | Description                                                                                                                           | Selected |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Dedicated ARQ task per provider        | New ARQ task per provider (sync_gmail, sync_dropbox, etc.), each calling the connector's fetch_documents(). Matches existing pattern. | ✓        |
| Single generic sync task with dispatch | One generic sync_connector ARQ task that takes a provider_type arg and dispatches to the right connector instance.                    |          |

**User's choice:** Dedicated ARQ task per provider
**Notes:** None

### Q3: How should connectors feed into the ingestion pipeline?

| Option                                        | Description                                                                                                                                                       | Selected |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Deposit to Tigris + enqueue existing pipeline | Connector downloads file → uploads to Tigris → creates Document record → enqueues process_document. 100% reuse of existing pipeline.                              | ✓        |
| Direct URL reference (lazy fetch)             | Connector creates Document record with direct URL reference, process_document learns to fetch from provider URLs. Less storage but couples pipeline to providers. |          |

**User's choice:** Deposit to Tigris + enqueue existing pipeline
**Notes:** None

---

## OAuth & Token Management

### Q4: How should OAuth tokens be encrypted at rest?

| Option                                     | Description                                                                                                            | Selected |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | -------- |
| Application-level AES-256-GCM              | Encrypt/decrypt in Python service layer using cryptography library. Key from env var. Tokens plaintext only in memory. | ✓        |
| Database-level encryption (Supabase Vault) | Use Supabase Vault (pgsodium) for column-level encryption. Requires Supabase Pro plan.                                 |          |
| External secrets manager                   | Store tokens in AWS Secrets Manager or HashiCorp Vault. Most secure but adds infra complexity.                         |          |

**User's choice:** Application-level AES-256-GCM
**Notes:** None

### Q5: How should token refresh be handled across providers?

| Option                             | Description                                                                                                         | Selected |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------- |
| Proactive refresh before each sync | Check token_expires_at before every API call. Refresh if expired or within 5-minute window. Handle 401 as fallback. | ✓        |
| Reactive refresh on 401 only       | Attempt API call, catch 401, refresh, retry. Simpler but adds latency on expired tokens.                            |          |
| Scheduled background refresh       | Background cron refreshes all tokens nearing expiry every 30 minutes.                                               |          |

**User's choice:** Proactive refresh before each sync
**Notes:** None

### Q6: What happens when a user disconnects an integration?

| Option                               | Description                                                                                                               | Selected |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | -------- |
| Full cleanup: revoke + clear + audit | Call provider's revoke endpoint, set status to DISCONNECTED, clear encrypted tokens, log to AuditLog. Imported docs stay. | ✓        |
| Local-only disconnect                | Just mark as DISCONNECTED and clear tokens. Don't call provider's revoke endpoint.                                        |          |

**User's choice:** Full cleanup: revoke + clear + audit
**Notes:** None

---

## Sync Strategy

### Q7: How should connectors discover new documents from providers?

| Option                           | Description                                                                                                                     | Selected |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Webhooks-first, polling fallback | Use webhooks where available (Gmail push, MS Graph, Dropbox). Fall back to polling otherwise. Most responsive but more complex. | ✓        |
| Polling-only (all providers)     | Polling-only for all providers. Simpler, one mechanism. Hourly default.                                                         |          |
| Polling now, webhooks later      | Start with polling, add webhooks as optimization. Ship faster.                                                                  |          |

**User's choice:** Webhooks-first, polling fallback
**Notes:** None

### Q8: How should incremental sync work?

| Option                              | Description                                                                                                                  | Selected |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------- |
| Cursor/delta-based incremental sync | Store a sync cursor per ConnectedSource (Gmail historyId, MS deltaLink, Dropbox cursor). Only fetch changes since last sync. | ✓        |
| Full re-scan with dedup             | Re-list all items each time but check SHA-256 hash against existing. Simpler but wastes API quota.                           |          |

**User's choice:** Cursor/delta-based incremental sync
**Notes:** None

### Q9: How should deduplication work across sync sources?

| Option                                       | Description                                                                                     | Selected |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------- |
| Two-tier: metadata pre-filter + SHA-256 hash | Check provider metadata first, then hash after download for certainty.                          |          |
| Provider file ID tracking                    | Track provider-specific file IDs per ConnectedSource. If seen, skip. Fast but provider-coupled. | ✓        |

**User's choice:** Provider file ID tracking
**Notes:** User chose provider-coupled approach for speed; avoids unnecessary downloads

### Q10: How should sync errors and rate limiting be handled?

| Option                                     | Description                                                                                                 | Selected |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | -------- |
| Exponential backoff + error state + notify | Backoff (1m→5m→15m→1h). After 3 failures, set ERROR status, notify user. Manual retry available. 429-aware. | ✓        |
| Silent retry with delayed notification     | Fail silently, retry next scheduled sync. Notify only after 24h of failures.                                |          |

**User's choice:** Exponential backoff + error state + notify
**Notes:** None

---

## WhatsApp Integration Design

### Q11: Which WhatsApp API approach?

| Option                             | Description                                                                                           | Selected |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- | -------- |
| WhatsApp Business Cloud API (Meta) | Official Meta API. Requires Meta Business account + verified phone. Webhooks, 1000 free convos/month. |          |
| Twilio WhatsApp API                | Third-party bridge. Abstracts Meta complexity, adds cost.                                             |          |
| Self-hosted bridge (unofficial)    | Baileys or whatsapp-web.js. Free but reverse-engineered protocol, can break.                          | ✓        |

**User's choice:** Self-hosted bridge (unofficial) — Baileys library
**Notes:** User explicitly chose Baileys despite production risk warning

### Q12: How should users connect WhatsApp and send documents?

| Option                               | Description                                                                  | Selected |
| ------------------------------------ | ---------------------------------------------------------------------------- | -------- |
| QR code link + monitor all media     | Like WhatsApp Web. Monitor all messages with attachments.                    |          |
| Dedicated number (forward-to-ingest) | User forwards documents to a dedicated DocOrganizer number.                  |          |
| Specific contact/group filter        | User adds a specific contact or group. Only media from that source ingested. | ✓        |

**User's choice:** Specific contact/group filter, using Baileys as library
**Notes:** User provided free-text answer specifying both the flow and the library

### Q13: Which WhatsApp media types should be ingested?

| Option                          | Description                                                                          | Selected |
| ------------------------------- | ------------------------------------------------------------------------------------ | -------- |
| Documents + images only         | PDFs, images (JPG/PNG), DOC/DOCX as document attachments. Skip audio/video/stickers. | ✓        |
| All media including chat photos | Everything including regular message photos. Broader but noisier.                    |          |

**User's choice:** Documents + images only
**Notes:** None

### Q14: How should WhatsApp session state be managed?

| Option                             | Description                                                                                | Selected |
| ---------------------------------- | ------------------------------------------------------------------------------------------ | -------- |
| Persistent encrypted session in DB | Baileys auth state encrypted with AES-256-GCM, stored per user. Auto-reconnect on restart. | ✓        |
| Filesystem-based session           | Auth state on filesystem. Simpler but doesn't scale.                                       |          |

**User's choice:** Persistent encrypted session in DB
**Notes:** None

---

## Agent's Discretion

- Baileys sidecar architecture (subprocess vs microservice vs in-process bridge)
- Webhook endpoint routing and verification details
- Specific retry intervals and backoff ceiling
- Sync cursor storage schema additions
- Provider-specific file ID tracking table design

## Deferred Ideas

None — discussion stayed within phase scope
