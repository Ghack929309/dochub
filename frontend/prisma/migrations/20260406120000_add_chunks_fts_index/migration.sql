-- Expression GIN index for full-text keyword search on chunk content
-- Enables hybrid search without adding a stored tsvector column
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chunks_content_fts
  ON document_chunks
  USING gin (to_tsvector('english', content));
