-- Migration: Reindex job tracking table
-- Tracks all reindex jobs with progress, status, and control signals
-- so the UI can show live progress and admins can pause/resume/cancel.

CREATE TYPE reindex_job_status AS ENUM (
  'PENDING',
  'RUNNING',
  'PAUSED',
  'CANCELLED',
  'COMPLETED',
  'FAILED'
);

CREATE TABLE IF NOT EXISTS public.reindex_job_runs (
  id              uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  -- pgmq message ID — used to correlate with the queue message
  msg_id          bigint,
  -- 'manual' or a custom label from the caller
  run_label       text          NOT NULL DEFAULT 'manual',
  -- Who triggered it (null = service-role / admin CLI)
  triggered_by    uuid          REFERENCES auth.users(id) ON DELETE SET NULL,
  status          reindex_job_status NOT NULL DEFAULT 'PENDING',
  -- Progress counters written by the worker in real-time
  total_docs      int           NOT NULL DEFAULT 0,
  processed_docs  int           NOT NULL DEFAULT 0,
  skipped_docs    int           NOT NULL DEFAULT 0,
  failed_docs     int           NOT NULL DEFAULT 0,
  total_tokens    bigint        NOT NULL DEFAULT 0,
  -- Control signal written by API; worker polls and acts on it
  control_signal  text          CHECK (control_signal IN ('pause', 'resume', 'cancel')),
  error_message   text,
  started_at      timestamptz,
  completed_at    timestamptz,
  created_at      timestamptz   NOT NULL DEFAULT now(),
  updated_at      timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reindex_job_runs_status
  ON public.reindex_job_runs (status);

CREATE INDEX IF NOT EXISTS idx_reindex_job_runs_triggered_by
  ON public.reindex_job_runs (triggered_by);

CREATE INDEX IF NOT EXISTS idx_reindex_job_runs_created_at
  ON public.reindex_job_runs (created_at DESC);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_reindex_job_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_reindex_job_runs_updated_at
  BEFORE UPDATE ON public.reindex_job_runs
  FOR EACH ROW EXECUTE FUNCTION public.set_reindex_job_updated_at();

-- RLS: users can see only their own jobs; service role sees all
ALTER TABLE public.reindex_job_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY reindex_jobs_select_own
  ON public.reindex_job_runs FOR SELECT
  USING (triggered_by = auth.uid() OR auth.role() = 'service_role');

CREATE POLICY reindex_jobs_insert_service
  ON public.reindex_job_runs FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

CREATE POLICY reindex_jobs_update_service
  ON public.reindex_job_runs FOR UPDATE
  USING (auth.role() = 'service_role');
