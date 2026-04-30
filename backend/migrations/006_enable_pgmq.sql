-- Migration: Replace Redis/ARQ with PGMQ (Postgres-native message queue)
-- Supabase bundles pgmq — no extra installation needed.

-- 1. Enable the pgmq extension
CREATE EXTENSION IF NOT EXISTS pgmq;

-- 2. Create job queues
SELECT pgmq.create('ingestion_jobs');
SELECT pgmq.create('reindex_jobs');

-- 3. Table for resumable reindex progress tracking (replaces Redis set)
CREATE TABLE IF NOT EXISTS public.reindex_progress (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reindex_run text        NOT NULL,
    document_id text        NOT NULL,
    completed_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (reindex_run, document_id)
);

CREATE INDEX IF NOT EXISTS idx_reindex_progress_run
    ON public.reindex_progress (reindex_run);
