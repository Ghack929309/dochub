-- Migration: Grant pgmq schema access to the application user (postgres).
--
-- In Supabase self-hosted, the pgmq extension is owned by supabase_admin.
-- The application connects as `postgres`, which needs explicit privileges to
-- call pgmq functions and read/write the underlying queue tables.

-- Allow the postgres role to use the pgmq schema and its objects.
GRANT USAGE ON SCHEMA pgmq TO postgres;

-- Queue tables (pgmq.q_<name>) and the archive table are created by the
-- extension owner. Grant access for current and future tables.
GRANT SELECT, INSERT, UPDATE, DELETE
    ON ALL TABLES IN SCHEMA pgmq TO postgres;

GRANT USAGE, SELECT
    ON ALL SEQUENCES IN SCHEMA pgmq TO postgres;

-- Ensure tables created by future pgmq.create() calls are also accessible.
ALTER DEFAULT PRIVILEGES IN SCHEMA pgmq
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO postgres;

ALTER DEFAULT PRIVILEGES IN SCHEMA pgmq
    GRANT USAGE, SELECT ON SEQUENCES TO postgres;

-- Grant execute on all pgmq functions (send, read_with_poll, delete, archive, etc.)
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pgmq TO postgres;

-- Explicit per-table grants for the known queue tables.
-- "ON ALL TABLES" above silently skips tables owned by supabase_admin (the extension
-- bootstrap user); these explicit grants cover that gap.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE pgmq.q_ingestion_jobs TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE pgmq.q_reindex_jobs    TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE pgmq.a_ingestion_jobs  TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE pgmq.a_reindex_jobs    TO postgres;

-- Cover the case where future pgmq.create() calls are made by supabase_admin
-- (e.g., Supabase-managed bootstrap).  Requires superuser; harmless no-op otherwise.
-- NOTE: Supabase Cloud denies ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin to
-- the postgres user, so we rely on the explicit per-table grants above instead.
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA pgmq
--     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO postgres;
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA pgmq
--     GRANT USAGE, SELECT ON SEQUENCES TO postgres;

-- Supabase enables RLS on tables by default.  pgmq queue tables have no RLS
-- policies defined, so even with GRANTs above every access is denied.
-- Disable RLS on all existing pgmq tables (q_*, a_*).
DO $$
DECLARE t record;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'pgmq' LOOP
        EXECUTE format('ALTER TABLE pgmq.%I DISABLE ROW LEVEL SECURITY', t.tablename);
    END LOOP;
END;
$$;
