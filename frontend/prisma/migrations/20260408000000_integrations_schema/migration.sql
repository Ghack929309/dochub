-- Add WHATSAPP to SourceProvider enum
ALTER TYPE "SourceProvider" ADD VALUE 'WHATSAPP';

-- Add sync_cursor and provider_metadata to connected_sources
ALTER TABLE "connected_sources" ADD COLUMN "sync_cursor" TEXT;
ALTER TABLE "connected_sources" ADD COLUMN "provider_metadata" JSONB;

-- Create synced_file_ids table for provider file ID dedup
CREATE TABLE "synced_file_ids" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "connected_source_id" UUID NOT NULL,
    "provider_file_id" TEXT NOT NULL,
    "document_id" UUID,
    "synced_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "synced_file_ids_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "synced_file_ids_connected_source_id_fkey" FOREIGN KEY ("connected_source_id") REFERENCES "connected_sources"("id") ON DELETE CASCADE,
    CONSTRAINT "synced_file_ids_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE SET NULL
);

CREATE UNIQUE INDEX "synced_file_ids_connected_source_id_provider_file_id_key" ON "synced_file_ids"("connected_source_id", "provider_file_id");
CREATE INDEX "synced_file_ids_connected_source_id_idx" ON "synced_file_ids"("connected_source_id");
