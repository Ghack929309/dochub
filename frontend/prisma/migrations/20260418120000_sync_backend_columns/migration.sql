-- Sync backend-only columns into Prisma schema
-- All statements use IF NOT EXISTS / ADD COLUMN IF NOT EXISTS guards — safe to re-run.

-- ── documents: pipeline fields added by backend SQL migrations ────────────────
ALTER TABLE "documents"
    ADD COLUMN IF NOT EXISTS "language"       TEXT    DEFAULT 'en',
    ADD COLUMN IF NOT EXISTS "extracted_text" TEXT,
    ADD COLUMN IF NOT EXISTS "page_count"     INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "chunk_count"    INTEGER DEFAULT 0;

-- ── document_chunks: meta field added by backend SQL migrations ───────────────
ALTER TABLE "document_chunks"
    ADD COLUMN IF NOT EXISTS "meta" JSONB DEFAULT '{}';

-- ── ingestion_jobs: error_message added by backend SQL migrations ─────────────
ALTER TABLE "ingestion_jobs"
    ADD COLUMN IF NOT EXISTS "error_message" TEXT;

-- ── search_analytics: created only by backend SQL (not a prior Prisma migration)
CREATE TABLE IF NOT EXISTS "search_analytics" (
    "id"               UUID             NOT NULL DEFAULT gen_random_uuid(),
    "user_id"          TEXT             NOT NULL,
    "query"            TEXT             NOT NULL,
    "result_count"     INTEGER          NOT NULL,
    "latency_ms"       INTEGER          NOT NULL,
    "top_result_id"    UUID,
    "top_result_score" DOUBLE PRECISION,
    "category_filter"  TEXT,
    "embedding_source" TEXT,
    "created_at"       TIMESTAMP(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_analytics_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "search_analytics_user_id_created_at_idx"
    ON "search_analytics"("user_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "search_analytics_result_count_idx"
    ON "search_analytics"("result_count");
