-- Semantic search: Postgres function for vector similarity search on document chunks.
-- Run this in Supabase SQL editor.

-- Uses DISTINCT ON to pick the best-matching chunk per document,
-- then sorts by similarity and applies the limit in an outer query.
CREATE OR REPLACE FUNCTION match_document_chunks(
    query_embedding vector(1536),
    match_user_id text,
    match_count int DEFAULT 20,
    filter_category text DEFAULT NULL
)
RETURNS TABLE (
    document_id uuid,
    title text,
    filename text,
    category text,
    summary text,
    tags text[],
    created_at timestamptz,
    chunk_content text,
    similarity float
)
LANGUAGE sql STABLE
AS $$
    SELECT *
    FROM (
        SELECT DISTINCT ON (d.id)
            d.id AS document_id,
            d.title,
            d.filename,
            d.category,
            d.summary,
            d.tags,
            d.created_at,
            c.content AS chunk_content,
            1 - (c.embedding <=> query_embedding) AS similarity
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE d.user_id::text = match_user_id
          AND d.status = 'READY'
          AND c.embedding IS NOT NULL
          AND (filter_category IS NULL OR d.category = filter_category)
        ORDER BY d.id, (1 - (c.embedding <=> query_embedding)) DESC
    ) sub
    ORDER BY sub.similarity DESC
    LIMIT match_count;
$$;

-- Reload PostgREST schema cache so the function is immediately available
NOTIFY pgrst, 'reload schema';
