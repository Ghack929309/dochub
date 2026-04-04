# DocOrganizer — Database Schema

## Overview

DocOrganizer uses **PostgreSQL** (via Supabase) with **Prisma ORM** on the frontend server and **supabase-py** on the Python backend. The schema supports the full v1 feature set: document management with AI classification, semantic search via pgvector, an ingestion pipeline, cloud source connectors, multi-user workspaces, notifications, and audit logging.

**Key constraints:**

- No `User` model — Supabase Auth manages users; all tables reference `user_id` as a raw UUID
- Vector embeddings use `Unsupported("vector(1536)")` since Prisma has no native vector type; vector operations are done via raw SQL
- Full-text search uses a `tsvector` column populated by a database trigger
- All table names are snake_case via `@@map()`; Prisma model names are PascalCase

---

## Entity Relationship Diagram

```
┌─────────────┐       ┌──────────────────┐
│  Workspace  │───┐   │  ConnectedSource │
└──────┬──────┘   │   └────────┬─────────┘
       │          │            │
       │ 1:N      │ 1:N       │ 1:N
       ▼          │            ▼
┌─────────────────┤   ┌──────────────────┐
│WorkspaceMember  │   │   SyncHistory    │
└─────────────────┘   └──────────────────┘
                      │
          ┌───────────┘
          │ N:1 (optional)
          ▼
┌──────────────────┐
│    Document      │
├──────────────────┤
│ AI fields        │
│ search_vector    │
│ workspace_id?    │
└──┬───────┬───────┘
   │       │
   │ 1:N   │ 1:N
   ▼       ▼
┌────────────┐  ┌───────────────┐
│DocumentChunk│  │ IngestionJob  │
│ (pgvector)  │  │ (pipeline)    │
└─────────────┘  └───────────────┘

┌──────────────┐    ┌──────────────┐
│ Notification │───▶│  Document?   │
└──────────────┘    └──────────────┘

┌──────────────┐
│  AuditLog    │  (standalone, no FKs beyond user_id)
└──────────────┘
```

---

## Models

### 1. Document

The core entity. Represents any uploaded or imported file (PDF, image, scanned document).

| Column              | Type              | Description                                                |
| ------------------- | ----------------- | ---------------------------------------------------------- |
| `id`                | UUID              | Primary key (auto-generated)                               |
| `user_id`           | UUID              | Owner (references Supabase `auth.users`)                   |
| `title`             | String            | Display title                                              |
| `filename`          | String?           | Original upload filename                                   |
| `content_type`      | String?           | MIME type (e.g., `application/pdf`)                        |
| `category`          | String            | Auto-classified category (default: "Other")                |
| `category_color`    | String            | Hex color for UI category badge                            |
| `icon`              | String            | Icon name for UI rendering                                 |
| `file_type`         | String            | File extension label (PDF, PNG, etc.)                      |
| `file_size`         | BigInt            | File size in bytes                                         |
| `object_key`        | String?           | Tigris S3 object key                                       |
| `sha256_hash`       | String?           | Content hash for deduplication                             |
| `source`            | String            | Origin: "Upload", "Scan", "Gmail", etc.                    |
| `status`            | DocumentStatus    | Processing state (default: PENDING_UPLOAD)                 |
| `document_type`     | String?           | AI-detected type (T4, invoice, receipt, etc.)              |
| `issuing_org`       | String?           | Organization that issued the document                      |
| `document_date`     | DateTime?         | Date stated within the document                            |
| `extracted_amounts` | Float[]           | Monetary values found in document                          |
| `entities`          | Json?             | Named entities (people, orgs, addresses)                   |
| `confidence`        | Float?            | AI classification confidence (0.0–1.0)                     |
| `extraction_method` | ExtractionMethod? | DIGITAL or OCR                                             |
| `summary`           | String?           | AI-generated summary                                       |
| `tags`              | String[]          | User and AI-generated tags                                 |
| `metadata`          | Json?             | Flexible additional metadata                               |
| `embedding_model`   | String?           | Model used for embeddings (e.g., `text-embedding-3-small`) |
| `tokens_used`       | Int?              | Token count consumed during AI processing                  |
| `indexed_at`        | DateTime?         | When embeddings were generated                             |
| `search_vector`     | tsvector?         | PostgreSQL full-text search column (trigger-populated)     |
| `workspace_id`      | UUID?             | Workspace for team documents (nullable = personal)         |
| `created_at`        | DateTime          | Upload timestamp                                           |
| `updated_at`        | DateTime          | Last modification                                          |

**Relations:** `chunks` (DocumentChunk[]), `ingestionJobs` (IngestionJob[]), `notifications` (Notification[]), `workspace` (Workspace?)

**Indexes:** `user_id`, `category`, `sha256_hash`, `status`, `workspace_id`, `document_date`

---

### 2. DocumentChunk

Chunks of document text with vector embeddings for semantic search.

| Column            | Type          | Description                                            |
| ----------------- | ------------- | ------------------------------------------------------ |
| `id`              | UUID          | Primary key                                            |
| `document_id`     | UUID          | FK → Document (cascade delete)                         |
| `chunk_index`     | Int           | Position of chunk within document (0-based)            |
| `content`         | String        | Raw text content of the chunk                          |
| `token_count`     | Int           | Number of tokens in this chunk                         |
| `embedding`       | vector(1536)? | pgvector embedding (1536 dims, text-embedding-3-small) |
| `embedding_model` | String        | Model version that generated this embedding            |
| `created_at`      | DateTime      | When chunk was created                                 |

**Indexes:** Unique on `(document_id, chunk_index)`, `document_id`

**Notes:**

- Embeddings are 1536 dimensions (full `text-embedding-3-small` output). For faster search, truncate to 512 dims at query time via Matryoshka representation.
- Vector similarity search uses HNSW index created via raw migration SQL:
  ```sql
  CREATE INDEX idx_chunks_embedding ON document_chunks
  USING hnsw (embedding vector_cosine_ops);
  ```

---

### 3. IngestionJob

Tracks the multi-stage document processing pipeline.

| Column         | Type      | Description                                    |
| -------------- | --------- | ---------------------------------------------- |
| `id`           | UUID      | Primary key                                    |
| `document_id`  | UUID      | FK → Document (cascade delete)                 |
| `status`       | JobStatus | QUEUED → PROCESSING → COMPLETED/FAILED         |
| `stage`        | JobStage? | Current stage: FETCH, EXTRACT, CLASSIFY, EMBED |
| `attempt`      | Int       | Retry count (max 3)                            |
| `error`        | String?   | Error message on failure                       |
| `started_at`   | DateTime? | When processing began                          |
| `completed_at` | DateTime? | When processing finished                       |
| `created_at`   | DateTime  | Job creation time                              |
| `updated_at`   | DateTime  | Last status update                             |

**Indexes:** `(document_id, status)`, `(status, created_at)` (for queue polling)

**Pipeline stages:**

1. **FETCH** — Download/retrieve the file content
2. **EXTRACT** — Text extraction (digital PDF parsing or OCR)
3. **CLASSIFY** — AI classification (category, type, entities, summary)
4. **EMBED** — Generate vector embeddings and create chunks

---

### 4. ConnectedSource

OAuth-connected cloud sources for automatic document import.

| Column                | Type           | Description                                     |
| --------------------- | -------------- | ----------------------------------------------- |
| `id`                  | UUID           | Primary key                                     |
| `user_id`             | UUID           | Owner                                           |
| `provider`            | SourceProvider | GMAIL, OUTLOOK, DROPBOX, ONEDRIVE, GOOGLE_DRIVE |
| `access_token`        | String         | OAuth access token (encrypted at app layer)     |
| `refresh_token`       | String?        | OAuth refresh token (encrypted at app layer)    |
| `token_expires_at`    | DateTime?      | Token expiration time                           |
| `status`              | SourceStatus   | CONNECTED, SYNCING, ERROR, DISCONNECTED         |
| `watched_folder`      | String?        | Specific folder to watch (Dropbox/OneDrive)     |
| `sync_frequency`      | SyncFrequency  | REALTIME, HOURLY, DAILY                         |
| `last_sync_at`        | DateTime?      | Last successful sync timestamp                  |
| `last_sync_doc_count` | Int            | Documents imported in last sync                 |
| `created_at`          | DateTime       | Connection creation time                        |
| `updated_at`          | DateTime       | Last update                                     |

**Constraints:** Unique on `(user_id, provider)` — one connection per provider per user

**Security:** OAuth tokens are stored as encrypted strings. Application-layer encryption/decryption ensures tokens are never stored in plaintext. Minimal OAuth scopes are requested per provider.

---

### 5. SyncHistory

Log of each sync operation from a connected source.

| Column                | Type     | Description                           |
| --------------------- | -------- | ------------------------------------- |
| `id`                  | UUID     | Primary key                           |
| `connected_source_id` | UUID     | FK → ConnectedSource (cascade delete) |
| `documents_imported`  | Int      | Number of documents imported          |
| `error`               | String?  | Error message if sync failed          |
| `synced_at`           | DateTime | When the sync occurred                |

---

### 6. Workspace

Container for team/shared document collections.

| Column       | Type     | Description            |
| ------------ | -------- | ---------------------- |
| `id`         | UUID     | Primary key            |
| `name`       | String   | Workspace display name |
| `owner_id`   | UUID     | Creator/owner          |
| `created_at` | DateTime | Creation time          |
| `updated_at` | DateTime | Last update            |

**Relations:** `members` (WorkspaceMember[]), `documents` (Document[])

**Note:** Documents with `workspace_id = NULL` are personal documents. Setting `workspace_id` makes a document visible to all workspace members.

---

### 7. WorkspaceMember

Junction table for workspace membership and roles.

| Column         | Type          | Description                             |
| -------------- | ------------- | --------------------------------------- |
| `id`           | UUID          | Primary key                             |
| `workspace_id` | UUID          | FK → Workspace (cascade delete)         |
| `user_id`      | UUID          | Member's Supabase user ID               |
| `role`         | WorkspaceRole | OWNER, MEMBER, VIEWER                   |
| `invited_at`   | DateTime      | When the invitation was sent            |
| `joined_at`    | DateTime?     | When the user accepted (null = pending) |

**Constraints:** Unique on `(workspace_id, user_id)`

---

### 8. Notification

In-app notifications for processing events and sync results.

| Column        | Type             | Description                                   |
| ------------- | ---------------- | --------------------------------------------- |
| `id`          | UUID             | Primary key                                   |
| `user_id`     | UUID             | Recipient                                     |
| `type`        | NotificationType | Event type                                    |
| `title`       | String           | Notification headline                         |
| `body`        | String?          | Detailed message                              |
| `document_id` | UUID?            | FK → Document (nullable, set null on delete)  |
| `read`        | Boolean          | Whether the user has seen it (default: false) |
| `created_at`  | DateTime         | When the notification was created             |

**Indexes:** `(user_id, read, created_at)` — optimized for "unread notifications" queries

**Delivery:** Notifications are delivered via SSE (Server-Sent Events) for real-time push and stored in the database for persistence.

---

### 9. AuditLog

Immutable security audit trail for compliance and debugging.

| Column          | Type        | Description                                         |
| --------------- | ----------- | --------------------------------------------------- |
| `id`            | UUID        | Primary key                                         |
| `user_id`       | UUID        | Actor                                               |
| `action`        | AuditAction | What happened                                       |
| `resource_type` | String?     | Entity type affected (e.g., "document", "source")   |
| `resource_id`   | String?     | ID of the affected entity                           |
| `metadata`      | Json?       | Additional context (e.g., file size, provider name) |
| `ip_address`    | String?     | Client IP address                                   |
| `created_at`    | DateTime    | When the action occurred                            |

**Indexes:** `(user_id, created_at)`, `action`

**Note:** AuditLog has no foreign keys to other tables — it references resources by type/ID strings so entries survive even if the referenced resource is deleted.

---

## Enums

| Enum               | Values                                                                                           | Used By                        |
| ------------------ | ------------------------------------------------------------------------------------------------ | ------------------------------ |
| `DocumentStatus`   | PENDING_UPLOAD, PROCESSING, READY, FAILED                                                        | Document.status                |
| `ExtractionMethod` | DIGITAL, OCR                                                                                     | Document.extraction_method     |
| `JobStatus`        | QUEUED, PROCESSING, COMPLETED, FAILED                                                            | IngestionJob.status            |
| `JobStage`         | FETCH, EXTRACT, CLASSIFY, EMBED                                                                  | IngestionJob.stage             |
| `SourceProvider`   | GMAIL, OUTLOOK, DROPBOX, ONEDRIVE, GOOGLE_DRIVE                                                  | ConnectedSource.provider       |
| `SourceStatus`     | CONNECTED, SYNCING, ERROR, DISCONNECTED                                                          | ConnectedSource.status         |
| `SyncFrequency`    | REALTIME, HOURLY, DAILY                                                                          | ConnectedSource.sync_frequency |
| `WorkspaceRole`    | OWNER, MEMBER, VIEWER                                                                            | WorkspaceMember.role           |
| `NotificationType` | PROCESSING_COMPLETE, PROCESSING_FAILED, SYNC_COMPLETE, SYNC_ERROR                                | Notification.type              |
| `AuditAction`      | DOC_UPLOAD, DOC_DELETE, SOURCE_CONNECTED, SOURCE_DISCONNECTED, EXPORT_REQUESTED, ACCOUNT_DELETED | AuditLog.action                |

---

## Raw SQL Requirements

The following must be added via raw Prisma migration SQL (not expressible in Prisma schema):

### pgvector Extension

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### HNSW Index for Semantic Search

```sql
CREATE INDEX idx_chunks_embedding ON document_chunks
USING hnsw (embedding vector_cosine_ops);
```

### Full-Text Search Trigger

```sql
-- GIN index for fast tsvector lookups
CREATE INDEX idx_documents_search ON documents USING gin(search_vector);

-- Auto-populate search_vector on insert/update
CREATE OR REPLACE FUNCTION documents_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector := to_tsvector('english',
    coalesce(NEW.title, '') || ' ' ||
    coalesce(NEW.summary, '') || ' ' ||
    coalesce(NEW.document_type, '') || ' ' ||
    coalesce(NEW.issuing_org, '') || ' ' ||
    coalesce(array_to_string(NEW.tags, ' '), '')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_documents_search_vector
BEFORE INSERT OR UPDATE ON documents
FOR EACH ROW EXECUTE FUNCTION documents_search_vector_update();
```

### Supabase RLS

```sql
-- Enable RLS on all tables
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE connected_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Example: documents visible to owner or workspace members
CREATE POLICY "Users can view own documents"
ON documents FOR SELECT
USING (user_id = (select auth.uid()));

CREATE POLICY "Workspace members can view shared documents"
ON documents FOR SELECT
USING (
  workspace_id IN (
    SELECT workspace_id FROM workspace_members
    WHERE user_id = (select auth.uid())
  )
);
```

---

## Query Patterns

### Hybrid Search (Semantic + Full-Text)

```sql
-- Combine pgvector similarity with tsvector ranking
SELECT d.id, d.title,
  1 - (c.embedding <=> $1::vector) AS semantic_score,
  ts_rank(d.search_vector, plainto_tsquery('english', $2)) AS text_score
FROM documents d
JOIN document_chunks c ON c.document_id = d.id
WHERE d.user_id = $3
  AND d.search_vector @@ plainto_tsquery('english', $2)
ORDER BY (0.7 * (1 - (c.embedding <=> $1::vector)) + 0.3 * ts_rank(d.search_vector, plainto_tsquery('english', $2))) DESC
LIMIT 20;
```

### Ingestion Queue Polling

```sql
-- Fetch next job to process (SKIP LOCKED for concurrency)
SELECT * FROM ingestion_jobs
WHERE status = 'QUEUED'
ORDER BY created_at ASC
LIMIT 1
FOR UPDATE SKIP LOCKED;
```

### Unread Notification Count

```prisma
// Prisma query
const count = await prisma.notification.count({
  where: { userId: user.id, read: false }
});
```
