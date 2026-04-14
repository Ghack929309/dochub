-- 005_fix_all.sql
-- Idempotent "fix everything" migration.
-- Safe to run multiple times — every statement uses IF NOT EXISTS / IF EXISTS guards.
-- Run this in the Supabase SQL Editor after a prisma db push or any schema reset.

-- ═══════════════════════════════════════════════════════════════════════════════
-- 0. Extensions
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 1. documents — columns the backend writes but Prisma may not define
-- ═══════════════════════════════════════════════════════════════════════════════
ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS summary          TEXT,
    ADD COLUMN IF NOT EXISTS tags             TEXT[]       DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS language         TEXT         DEFAULT 'en',
    ADD COLUMN IF NOT EXISTS extracted_text   TEXT,
    ADD COLUMN IF NOT EXISTS page_count       INT          DEFAULT 0,
    ADD COLUMN IF NOT EXISTS chunk_count      INT          DEFAULT 0,
    ADD COLUMN IF NOT EXISTS search_vector    tsvector,
    ADD COLUMN IF NOT EXISTS embedding_model  TEXT,
    ADD COLUMN IF NOT EXISTS tokens_used      INT,
    ADD COLUMN IF NOT EXISTS estimated_cost   FLOAT8,
    ADD COLUMN IF NOT EXISTS indexed_at       TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS document_date    TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS object_key       TEXT,
    ADD COLUMN IF NOT EXISTS sha256_hash      TEXT,
    ADD COLUMN IF NOT EXISTS category         TEXT         DEFAULT 'Other',
    ADD COLUMN IF NOT EXISTS category_color   TEXT         DEFAULT '#6366F1',
    ADD COLUMN IF NOT EXISTS icon             TEXT         DEFAULT 'file-text',
    ADD COLUMN IF NOT EXISTS file_type        TEXT         DEFAULT 'PDF',
    ADD COLUMN IF NOT EXISTS file_size        BIGINT       DEFAULT 0,
    ADD COLUMN IF NOT EXISTS content_type     TEXT,
    ADD COLUMN IF NOT EXISTS source           TEXT         DEFAULT 'Upload',
    ADD COLUMN IF NOT EXISTS status           TEXT         DEFAULT 'PENDING_UPLOAD',
    ADD COLUMN IF NOT EXISTS document_type    TEXT,
    ADD COLUMN IF NOT EXISTS issuing_org      TEXT,
    ADD COLUMN IF NOT EXISTS metadata         JSONB;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 2. ingestion_jobs — columns the backend writes but migration 001 omits
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS ingestion_jobs (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id   UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    status        TEXT NOT NULL DEFAULT 'QUEUED',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE ingestion_jobs
    ADD COLUMN IF NOT EXISTS attempt        INT          NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS stage          TEXT,
    ADD COLUMN IF NOT EXISTS error          TEXT,
    ADD COLUMN IF NOT EXISTS error_message  TEXT,
    ADD COLUMN IF NOT EXISTS tokens_used    INT,
    ADD COLUMN IF NOT EXISTS estimated_cost FLOAT8,
    ADD COLUMN IF NOT EXISTS started_at     TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS completed_at   TIMESTAMPTZ;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 3. document_chunks — columns the backend writes
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS document_chunks (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id   UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index   INT  NOT NULL,
    content       TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE document_chunks
    ADD COLUMN IF NOT EXISTS token_count     INT,
    ADD COLUMN IF NOT EXISTS embedding_model TEXT,
    ADD COLUMN IF NOT EXISTS embedding       vector(1536),
    ADD COLUMN IF NOT EXISTS meta            JSONB DEFAULT '{}';

-- ═══════════════════════════════════════════════════════════════════════════════
-- 4. user_usage — used by the ingestion pipeline to track per-user stats
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS user_usage (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID UNIQUE NOT NULL,
    storage_used      BIGINT  NOT NULL DEFAULT 0,
    document_count    INT     NOT NULL DEFAULT 0,
    total_tokens_used INT     NOT NULL DEFAULT 0,
    total_cost        FLOAT8  NOT NULL DEFAULT 0,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════════════════════════════════════════════
-- 5. search_analytics — logged by the search service
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS search_analytics (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          TEXT NOT NULL,
    query            TEXT NOT NULL,
    result_count     INT  NOT NULL,
    latency_ms       INT  NOT NULL,
    top_result_id    UUID,
    top_result_score FLOAT8,
    category_filter  TEXT,
    embedding_source TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════════════════════════════════════════════
-- 6. Indexes
-- ═══════════════════════════════════════════════════════════════════════════════

-- documents
CREATE INDEX IF NOT EXISTS idx_documents_search_vector
    ON documents USING gin (search_vector);
CREATE INDEX IF NOT EXISTS idx_documents_user_status
    ON documents (user_id, status);
CREATE INDEX IF NOT EXISTS idx_documents_status_ready
    ON documents (created_at DESC) WHERE status = 'READY';
CREATE INDEX IF NOT EXISTS idx_documents_title_trgm
    ON documents USING gin (title gin_trgm_ops);

-- ingestion_jobs
CREATE INDEX IF NOT EXISTS idx_ingestion_jobs_document_id
    ON ingestion_jobs (document_id);
CREATE INDEX IF NOT EXISTS idx_ingestion_jobs_status
    ON ingestion_jobs (status);

-- document_chunks
CREATE INDEX IF NOT EXISTS idx_document_chunks_document_id
    ON document_chunks (document_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding
    ON document_chunks USING hnsw (embedding vector_cosine_ops);

-- Conditional: only if embedding_model exists (it should after this script)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'document_chunks' AND column_name = 'embedding_model'
    ) THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_chunks_model_doc
            ON document_chunks (embedding_model, document_id)
            WHERE embedding IS NOT NULL';
    END IF;
END $$;

-- search_analytics
CREATE INDEX IF NOT EXISTS idx_search_analytics_user
    ON search_analytics (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_search_analytics_zero
    ON search_analytics (created_at DESC) WHERE result_count = 0;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 7. Full-text search trigger (includes tags in search_vector)
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION documents_search_vector_update()
RETURNS trigger AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('english', coalesce(NEW.title, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(NEW.summary, '')), 'B') ||
        setweight(to_tsvector('english', coalesce(array_to_string(NEW.tags, ' '), '')), 'C') ||
        setweight(to_tsvector('english', coalesce(NEW.filename, '')), 'D');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_documents_search_vector ON documents;
CREATE TRIGGER trg_documents_search_vector
    BEFORE INSERT OR UPDATE ON documents
    FOR EACH ROW
    EXECUTE FUNCTION documents_search_vector_update();

-- Backfill search_vector for any existing rows
UPDATE documents SET search_vector =
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(array_to_string(tags, ' '), '')), 'C') ||
    setweight(to_tsvector('english', coalesce(filename, '')), 'D');

-- ═══════════════════════════════════════════════════════════════════════════════
-- 8. Immutable wrapper + trigram index on tags
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION immutable_array_to_string(arr text[], sep text)
RETURNS text AS $$
    SELECT array_to_string(arr, sep);
$$ LANGUAGE sql IMMUTABLE;

CREATE INDEX IF NOT EXISTS idx_documents_tags_trgm
    ON documents USING gin (immutable_array_to_string(tags, ' ') gin_trgm_ops);

-- ═══════════════════════════════════════════════════════════════════════════════
-- 9. Vector search RPC function
-- ═══════════════════════════════════════════════════════════════════════════════
DROP FUNCTION IF EXISTS match_document_chunks(vector, text, int, text);
CREATE OR REPLACE FUNCTION match_document_chunks(
    query_embedding vector(1536),
    match_user_id text,
    match_count int DEFAULT 20,
    filter_category text DEFAULT NULL
)
RETURNS TABLE (
    document_id uuid,
    chunk_content text,
    chunk_index int,
    similarity float8,
    title text,
    filename text,
    category text,
    tags text[],
    summary text,
    status text
)
LANGUAGE sql STABLE
AS $$
    SELECT *
    FROM (
        SELECT DISTINCT ON (d.id)
            d.id AS document_id,
            c.content AS chunk_content,
            c.chunk_index,
            1 - (c.embedding <=> query_embedding) AS similarity,
            d.title,
            d.filename,
            d.category,
            d.tags,
            d.summary,
            d.status
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE d.user_id::text = match_user_id
          AND d.status = 'READY'
          AND c.embedding IS NOT NULL
          AND (filter_category IS NULL OR d.category = filter_category)
        ORDER BY d.id, c.embedding <=> query_embedding
    ) sub
    ORDER BY sub.similarity DESC
    LIMIT match_count;
$$;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 10. Permissions (fixes "permission denied for schema public" after resets)
-- ═══════════════════════════════════════════════════════════════════════════════
GRANT USAGE  ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL    ON ALL TABLES    IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL    ON ALL SEQUENCES IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL    ON ALL ROUTINES  IN SCHEMA public TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES    TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES  TO postgres, anon, authenticated, service_role;
