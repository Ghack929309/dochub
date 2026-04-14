-- Search performance indexes
-- Run this in Supabase SQL editor.
-- Uses standard CREATE INDEX statements for compatibility with transactional execution.
--
-- These composite indexes eliminate sequential scans on the filters that both
-- the vector and keyword search queries use (user_id, status, category).

-- 1. Composite covering index for keyword search WHERE clause
--    Covers: WHERE user_id = ? AND status = 'READY' AND category = ?
CREATE INDEX IF NOT EXISTS idx_documents_user_status_category
    ON documents (user_id, status, category);

-- 2. Partial index for READY-only document lookups
--    Since ~95%+ of search queries filter on status = 'READY', a partial index
--    avoids scanning non-READY rows entirely.
CREATE INDEX IF NOT EXISTS idx_documents_ready
    ON documents (user_id, category)
    WHERE status = 'READY';

-- 3. Composite index on chunks for the vector search JOIN filter
--    Covers: WHERE embedding_model = ? AND embedding IS NOT NULL
--    NOTE: Only run this if the embedding_model column exists on document_chunks.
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
