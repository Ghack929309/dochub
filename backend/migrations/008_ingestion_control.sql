-- ═══════════════════════════════════════════════════════════════════════════════
-- 008_ingestion_control.sql
-- Add control_signal to ingestion_jobs so admins can cancel/pause/resume
-- in-flight ingestion jobs from the UI. Also extend status to include
-- CANCELLED so the worker can record graceful aborts.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE ingestion_jobs
    ADD COLUMN IF NOT EXISTS control_signal TEXT;

-- If status is a TEXT column (most likely given current code), this is a no-op.
-- If status is a JobStatus enum, add CANCELLED variant if missing.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'JobStatus' AND n.nspname = 'public'
    ) THEN
        BEGIN
            ALTER TYPE "JobStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
            ALTER TYPE "JobStatus" ADD VALUE IF NOT EXISTS 'PAUSED';
        EXCEPTION WHEN OTHERS THEN
            -- Older PG without IF NOT EXISTS support — silently ignore
            NULL;
        END;
    END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_ingestion_jobs_control_signal
    ON ingestion_jobs (control_signal)
    WHERE control_signal IS NOT NULL;
