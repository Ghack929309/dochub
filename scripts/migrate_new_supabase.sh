#!/usr/bin/env bash
# run it like this : 
# DATABASE_URL="postgresql://postgres:PASS@VPS_HOST:5432/postgres" \
# SUPER_DB_URL="postgresql://supabase_admin:PASS@VPS_HOST:5432/postgres" \
# ./scripts/migrate_new_supabase.sh
# ─────────────────────────────────────────────────────────────────────────────
# migrate_new_supabase.sh
#
# Bootstraps the document-organizer schema on a fresh self-hosted Supabase
# (e.g. a new VPS).  Schema only — no data is copied here.
#
# Order of operations:
#   1. Sanity check connection.
#   2. Apply Prisma migrations (frontend/prisma/migrations/*) via `prisma
#      migrate deploy`.  This is the canonical schema and registers each
#      migration in the `_prisma_migrations` table.
#   3. Apply backend SQL migrations in the correct order, skipping the two
#      files that are fully superseded by Prisma (001, 005):
#        002 → match_document_chunks() RPC v1
#        003 → composite / partial search indexes
#        004 → tags-aware FTS trigger + pg_trgm + search_analytics
#        006 → pgmq extension + queues + reindex_progress  (run as SUPER_DB_URL)
#        007 → pgmq grants for the postgres role
#   4. Re-apply 005_fix_all.sql last.  It is idempotent and forces the
#      canonical 10-column match_document_chunks() signature that the
#      backend service expects.
#   5. Drop the two duplicate HNSW indexes left behind by Prisma so only
#      `idx_chunks_embedding_hnsw` remains.
#
# Every backend migration is guarded with IF NOT EXISTS / CREATE OR REPLACE,
# so the script is safe to re-run.
#
# Usage:
#   DATABASE_URL="postgresql://postgres:PASS@HOST:5432/postgres" \
#   SUPER_DB_URL="postgresql://supabase_admin:PASS@HOST:5432/postgres" \
#   ./scripts/migrate_new_supabase.sh
#
#   SUPER_DB_URL is only required for step 3.6 (CREATE EXTENSION pgmq).
#   If omitted, the script falls back to DATABASE_URL and will fail loudly
#   if that role lacks permission to create extensions.
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

# ── Config ──────────────────────────────────────────────────────────────────
: "${DATABASE_URL:?DATABASE_URL must be set (postgres role)}"
SUPER_DB_URL="${SUPER_DB_URL:-$DATABASE_URL}"

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FRONTEND_DIR="$REPO_ROOT/frontend"
BACKEND_MIG="$REPO_ROOT/backend/migrations"

PSQL=(psql -v ON_ERROR_STOP=1 -X -q)

log()  { printf "\n\033[1;36m▶ %s\033[0m\n" "$*"; }
ok()   { printf "  \033[1;32m✓\033[0m %s\n" "$*"; }
warn() { printf "  \033[1;33m!\033[0m %s\n" "$*"; }

# ── 1. Sanity check ─────────────────────────────────────────────────────────
log "1/5  Verifying database connection"
"${PSQL[@]}" "$DATABASE_URL" -c "SELECT current_database(), current_user, version();" >/dev/null
ok  "Connected as application role"
"${PSQL[@]}" "$SUPER_DB_URL" -c "SELECT 1;" >/dev/null
ok  "Connected as superuser role (for extensions)"

# ── 2. Prisma migrations (canonical schema) ─────────────────────────────────
log "2/5  Applying Prisma migrations (frontend/prisma/migrations)"
(
  cd "$FRONTEND_DIR"
  DATABASE_URL="$DATABASE_URL" npx --yes prisma migrate deploy
)
ok "Prisma schema applied (recorded in _prisma_migrations)"

# ── 3. Backend SQL migrations ───────────────────────────────────────────────
log "3/5  Applying backend SQL migrations (002, 003, 004, 006, 007)"

apply() { # apply <conn> <file>
  local conn="$1" file="$2"
  printf "    · %s\n" "$(basename "$file")"
  "${PSQL[@]}" "$conn" -f "$file"
}

apply "$DATABASE_URL" "$BACKEND_MIG/002_search_function.sql"
apply "$DATABASE_URL" "$BACKEND_MIG/003_search_performance.sql"
apply "$DATABASE_URL" "$BACKEND_MIG/004_search_tags_trgm_analytics.sql"

# pgmq must be installed by a role that can CREATE EXTENSION (supabase_admin).
apply "$SUPER_DB_URL" "$BACKEND_MIG/006_enable_pgmq.sql"
# 007 grants on / disables RLS on objects owned by supabase_admin -> needs that role.
apply "$SUPER_DB_URL" "$BACKEND_MIG/007_pgmq_grants.sql"
ok "Backend SQL migrations applied"

# ── 4. Force canonical RPC + run idempotent fix-all ─────────────────────────
log "4/5  Forcing canonical match_document_chunks() and re-running 005_fix_all.sql"
"${PSQL[@]}" "$DATABASE_URL" <<'SQL'
-- The 9-column signature from 002 collides with the 10-column one in 005.
-- Drop both possible signatures so 005 can recreate the canonical one.
DROP FUNCTION IF EXISTS match_document_chunks(vector, text, int, text);
SQL
apply "$DATABASE_URL" "$BACKEND_MIG/005_fix_all.sql"
ok "Canonical RPC + permissions re-applied"

# ── 5. Drop duplicate HNSW indexes ──────────────────────────────────────────
log "5/5  Cleaning up duplicate indexes"
"${PSQL[@]}" "$DATABASE_URL" <<'SQL'
-- Three migrations each create an HNSW index on document_chunks.embedding.
-- Keep idx_chunks_embedding_hnsw (created CONCURRENTLY by Prisma 4) and
-- drop the other two.
DROP INDEX IF EXISTS idx_chunks_embedding;
DROP INDEX IF EXISTS idx_document_chunks_embedding;
SQL
ok "Duplicate HNSW indexes removed"

# ── Summary ─────────────────────────────────────────────────────────────────
log "Done. Schema bootstrap complete."
"${PSQL[@]}" "$DATABASE_URL" <<'SQL'
\echo '── Tables ──────────────────────────────────────────────'
SELECT table_name FROM information_schema.tables
 WHERE table_schema = 'public' ORDER BY table_name;

\echo
\echo '── Extensions ──────────────────────────────────────────'
SELECT extname, extversion FROM pg_extension ORDER BY extname;

\echo
\echo '── pgmq queues ─────────────────────────────────────────'
SELECT queue_name FROM pgmq.list_queues();

\echo
\echo '── match_document_chunks signature ─────────────────────'
SELECT pg_get_function_identity_arguments(oid) AS args
  FROM pg_proc WHERE proname = 'match_document_chunks';
SQL
