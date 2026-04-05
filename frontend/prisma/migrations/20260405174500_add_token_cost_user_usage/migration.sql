-- Add estimated_cost to documents
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "estimated_cost" DOUBLE PRECISION;

-- Add tokens_used and estimated_cost to ingestion_jobs
ALTER TABLE "ingestion_jobs" ADD COLUMN IF NOT EXISTS "tokens_used" INTEGER;
ALTER TABLE "ingestion_jobs" ADD COLUMN IF NOT EXISTS "estimated_cost" DOUBLE PRECISION;

-- Create user_usage table
CREATE TABLE IF NOT EXISTS "user_usage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "storage_used" BIGINT NOT NULL DEFAULT 0,
    "document_count" INTEGER NOT NULL DEFAULT 0,
    "total_tokens_used" INTEGER NOT NULL DEFAULT 0,
    "total_cost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_usage_pkey" PRIMARY KEY ("id")
);

-- Unique index on user_id
CREATE UNIQUE INDEX IF NOT EXISTS "user_usage_user_id_key" ON "user_usage"("user_id");
