-- Create HNSW index on document_chunks.embedding for fast cosine similarity search
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chunks_embedding_hnsw
  ON document_chunks
  USING hnsw (embedding vector_cosine_ops);
