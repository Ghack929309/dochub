-- Search improvements: tags in search_vector, pg_trgm typo tolerance, search analytics
-- Run this in Supabase SQL editor.

-- ═══════════════════════════════════════════════════════════════════════════
-- 1. Add tags to search_vector (weight C) and demote filename to weight D
-- ═══════════════════════════════════════════════════════════════════════════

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

-- Backfill existing rows with the updated search_vector (now includes tags)
UPDATE documents SET search_vector =
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(array_to_string(tags, ' '), '')), 'C') ||
    setweight(to_tsvector('english', coalesce(filename, '')), 'D');

-- ═══════════════════════════════════════════════════════════════════════════
-- 2. pg_trgm extension + trigram indexes for typo-tolerant fuzzy search
-- ═══════════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN trigram index on title for fuzzy matching
CREATE INDEX IF NOT EXISTS idx_documents_title_trgm
    ON documents USING gin (title gin_trgm_ops);

-- Immutable wrapper for array_to_string (required for index expressions)
CREATE OR REPLACE FUNCTION immutable_array_to_string(arr text[], sep text)
RETURNS text AS $$
    SELECT array_to_string(arr, sep);
$$ LANGUAGE sql IMMUTABLE;

-- GIN trigram index on tags for fuzzy tag matching
CREATE INDEX IF NOT EXISTS idx_documents_tags_trgm
    ON documents USING gin (immutable_array_to_string(tags, ' ') gin_trgm_ops);

-- ═══════════════════════════════════════════════════════════════════════════
-- 3. Search analytics table
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS search_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    query TEXT NOT NULL,
    result_count INT NOT NULL,
    latency_ms INT NOT NULL,
    top_result_id UUID,
    top_result_score FLOAT,
    category_filter TEXT,
    embedding_source TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for per-user analytics queries (sorted by recency)
CREATE INDEX IF NOT EXISTS idx_search_analytics_user
    ON search_analytics (user_id, created_at DESC);

-- Partial index to quickly find zero-result queries
CREATE INDEX IF NOT EXISTS idx_search_analytics_zero
    ON search_analytics (created_at DESC)
    WHERE result_count = 0;
