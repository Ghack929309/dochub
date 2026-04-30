#!/usr/bin/env bash
# run it like this :
# # Always do a dry run first
# DRY_RUN=1 \
# OLD_DB_URL="postgresql://postgres:OLDPASS@OLD_HOST:5432/postgres" \
# NEW_DB_URL="postgresql://postgres:NEWPASS@NEW_HOST:5432/postgres" \
# NEW_SUPER_DB_URL="postgresql://supabase_admin:PASS@NEW_HOST:5432/postgres" \
# ./scripts/migrate_data.sh

# # Inspect ./.migration-dumps/{auth,storage,public}.sql, then real run:
# unset DRY_RUN && ./scripts/migrate_data.sh
# migrate_data.sh
#
# Copy application data + auth users from the legacy Supabase to the new one.
# The destination schema must already exist (run migrate_new_supabase.sh first).
#
# What it copies:
#   • auth.users / auth.identities / auth.refresh_tokens
#     (so existing user_id references stay valid)
#   • All public.* application tables in FK-safe order, data-only
#   • Replaces any pre-existing rows in those destination tables so reruns are safe
#   • Resets sequences after load
#   • Optionally archives the legacy pgmq queues (skipped by default —
#     in-flight jobs are usually not worth migrating)
#
# What it does NOT copy:
#   • File blobs from the external Tigris/S3 bucket. This app stores only
#     object keys in Postgres (`documents.object_key`); the bytes live outside
#     Supabase and must be migrated separately if needed.
#   • _prisma_migrations table on the destination (already populated by
#     migrate_new_supabase.sh — we don't want to overwrite it).
#
# Usage:
#   OLD_DB_URL="postgresql://postgres:OLDPASS@OLD_HOST:5432/postgres" \
#   NEW_DB_URL="postgresql://postgres:NEWPASS@NEW_HOST:5432/postgres" \
#   NEW_SUPER_DB_URL="postgresql://supabase_admin:PASS@NEW_HOST:5432/postgres" \
#   ./scripts/migrate_data.sh
#
# Optional flags (env vars):
#   DUMP_DIR=/tmp/dochub-migration   # where dumps land (default: ./.migration-dumps)
#   SKIP_AUTH=1                       # don't touch auth.users
#   DRY_RUN=1                         # dump only, do not load into NEW_DB_URL
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

: "${OLD_DB_URL:?OLD_DB_URL must be set}"
: "${NEW_DB_URL:?NEW_DB_URL must be set}"
NEW_SUPER_DB_URL="${NEW_SUPER_DB_URL:-$NEW_DB_URL}"

DUMP_DIR="${DUMP_DIR:-$(cd "$(dirname "$0")/.." && pwd)/.migration-dumps}"
mkdir -p "$DUMP_DIR"

PG_DUMP=(pg_dump --no-owner --no-privileges --no-publications --no-subscriptions)
PSQL=(psql -v ON_ERROR_STOP=1 -X -q)

log()  { printf "\n\033[1;36m▶ %s\033[0m\n" "$*"; }
ok()   { printf "  \033[1;32m✓\033[0m %s\n" "$*"; }
warn() { printf "  \033[1;33m!\033[0m %s\n" "$*"; }

sanitize_dump() {
  local file="$1"

  [[ -f "$file" ]] || return 0

  # pg_dump 18 emits SET transaction_timeout, but PG15/16 targets reject it.
  if grep -q '^SET transaction_timeout = ' "$file"; then
    perl -0pi -e 's/^SET transaction_timeout = .*;\n//mg' "$file"
    ok "Sanitized $(basename "$file") for PG15/16 compatibility"
  fi

  # We already restore with session_replication_role = replica, so dump-time
  # ALTER TABLE ... DISABLE TRIGGER ALL wrappers are redundant and can fail on
  # system RI triggers when restoring as a non-owner role.
  if grep -qE '^ALTER TABLE (ONLY )?.* (DISABLE|ENABLE) TRIGGER ALL;' "$file"; then
    perl -0pi -e 's/^ALTER TABLE (?:ONLY )?.* (?:DISABLE|ENABLE) TRIGGER ALL;\n//mg' "$file"
    ok "Removed trigger wrappers from $(basename "$file")"
  fi
}

# Tables loaded in FK-safe order (parents first).
APP_TABLES=(
  workspaces
  documents
  workspace_members
  document_chunks
  ingestion_jobs
  connected_sources
  sync_history
  notifications
  user_usage
  search_analytics
  audit_logs
  reindex_progress
)

PUBLIC_TABLES_CSV="$(printf 'public.%s, ' "${APP_TABLES[@]}" | sed 's/, $//')"

# ── 1. Sanity check ─────────────────────────────────────────────────────────
log "1/5  Verifying both databases are reachable"
"${PSQL[@]}" "$OLD_DB_URL" -c "SELECT 'old', current_database();" >/dev/null
"${PSQL[@]}" "$NEW_DB_URL" -c "SELECT 'new', current_database();" >/dev/null
ok "OLD and NEW databases reachable"

# Ensure new DB already has the schema in place.
missing=$("${PSQL[@]}" "$NEW_DB_URL" -tAc "
  SELECT string_agg(t, ', ') FROM (VALUES
    $(printf "('%s')," "${APP_TABLES[@]}" | sed 's/,$//')
  ) AS x(t)
  WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema='public' AND table_name=x.t
  );")
if [[ -n "$missing" ]]; then
  echo "  ✗ NEW database is missing tables: $missing"
  echo "    Run scripts/migrate_new_supabase.sh first."
  exit 1
fi
ok "NEW database schema is present"

# ── 2. Dump auth tables ─────────────────────────────────────────────────────
if [[ "${SKIP_AUTH:-0}" != "1" ]]; then
  log "2/5  Dumping auth tables from OLD"
  "${PG_DUMP[@]}" --data-only \
    --table=auth.users \
    --table=auth.identities \
    --table=auth.refresh_tokens \
    --file="$DUMP_DIR/auth.sql" \
    "$OLD_DB_URL"
  sanitize_dump "$DUMP_DIR/auth.sql"
  ok "auth dump → $DUMP_DIR/auth.sql ($(wc -c < "$DUMP_DIR/auth.sql") bytes)"
else
  warn "SKIP_AUTH=1 → not dumping auth tables"
fi

# ── 3. Dump public app tables ───────────────────────────────────────────────
log "3/5  Dumping public application tables from OLD"
table_args=()
for t in "${APP_TABLES[@]}"; do
  table_args+=(--table="public.$t")
done
"${PG_DUMP[@]}" --data-only \
  "${table_args[@]}" \
  --file="$DUMP_DIR/public.sql" \
  "$OLD_DB_URL"
sanitize_dump "$DUMP_DIR/public.sql"
ok "public dump → $DUMP_DIR/public.sql"

if [[ "${DRY_RUN:-0}" == "1" ]]; then
  warn "DRY_RUN=1 → stopping before load."
  exit 0
fi

# ── 4. Load into NEW ────────────────────────────────────────────────────────
log "4/5  Loading dumps into NEW (inside a single transaction per file)"

# 5a. auth: needs supabase_admin (auth.users is owned by it).
if [[ -f "$DUMP_DIR/auth.sql" ]]; then
  printf "    · auth.sql\n"
  sanitize_dump "$DUMP_DIR/auth.sql"
  "${PSQL[@]}" "$NEW_SUPER_DB_URL" \
    -1 \
    -c "TRUNCATE TABLE auth.refresh_tokens, auth.identities, auth.users RESTART IDENTITY CASCADE;" \
    -c "SET session_replication_role = replica;" \
    -f "$DUMP_DIR/auth.sql" \
    -c "SET session_replication_role = origin;"
  ok "auth.* loaded"
fi

# 4b. public tables: load as supabase_admin so setval() and TRUNCATE ...
#     RESTART IDENTITY succeed regardless of which role owns each sequence
#     (Prisma typically creates them as supabase_admin).
#     session_replication_role = replica disables triggers + FK checks for the
#     duration of the session, so we don't need a precise FK-safe order.
printf "    · public.sql\n"
sanitize_dump "$DUMP_DIR/public.sql"
"${PSQL[@]}" "$NEW_SUPER_DB_URL" \
  -1 \
  -c "TRUNCATE TABLE $PUBLIC_TABLES_CSV RESTART IDENTITY CASCADE;" \
  -c "SET session_replication_role = replica;" \
  -f "$DUMP_DIR/public.sql" \
  -c "SET session_replication_role = origin;"
ok "public.* data loaded"

# ── 5. Post-load fixups ─────────────────────────────────────────────────────
log "5/5  Post-load fixups"

# 6a. Re-trigger search_vector population (trigger was bypassed via replica).
"${PSQL[@]}" "$NEW_DB_URL" <<'SQL'
UPDATE documents SET search_vector =
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(array_to_string(tags, ' '), '')), 'C') ||
    setweight(to_tsvector('english', coalesce(filename, '')), 'D');
SQL
ok "documents.search_vector backfilled"

# 6b. Reset sequences for any SERIAL/IDENTITY columns (e.g. reindex_progress.id).
"${PSQL[@]}" "$NEW_DB_URL" <<'SQL'
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT
      pg_get_serial_sequence(quote_ident(t.table_schema)||'.'||quote_ident(t.table_name), c.column_name) AS seq,
      quote_ident(t.table_schema)||'.'||quote_ident(t.table_name) AS tbl,
      quote_ident(c.column_name) AS col
    FROM information_schema.tables t
    JOIN information_schema.columns c
      ON c.table_schema = t.table_schema AND c.table_name = t.table_name
    WHERE t.table_schema = 'public'
      AND pg_get_serial_sequence(quote_ident(t.table_schema)||'.'||quote_ident(t.table_name), c.column_name) IS NOT NULL
  LOOP
    EXECUTE format(
      'SELECT setval(%L, COALESCE((SELECT MAX(%s) FROM %s), 1), true)',
      r.seq, r.col, r.tbl
    );
  END LOOP;
END $$;
SQL
ok "sequences reset"

# 6c. Row-count sanity check old vs new.
log "Row-count comparison (OLD → NEW)"
for t in "${APP_TABLES[@]}"; do
  old_n=$("${PSQL[@]}" "$OLD_DB_URL" -tAc "SELECT count(*) FROM public.$t" 2>/dev/null || echo "n/a")
  new_n=$("${PSQL[@]}" "$NEW_DB_URL" -tAc "SELECT count(*) FROM public.$t" 2>/dev/null || echo "n/a")
  status="✓"; [[ "$old_n" != "$new_n" ]] && status="!"
  printf "  %s  %-22s  %8s → %8s\n" "$status" "$t" "$old_n" "$new_n"
done

if [[ "${SKIP_AUTH:-0}" != "1" ]]; then
  old_u=$("${PSQL[@]}" "$OLD_DB_URL"      -tAc "SELECT count(*) FROM auth.users")
  new_u=$("${PSQL[@]}" "$NEW_SUPER_DB_URL" -tAc "SELECT count(*) FROM auth.users")
  printf "  auth.users              %8s → %8s\n" "$old_u" "$new_u"
fi

log "Done. Dumps kept at $DUMP_DIR (delete when you're confident)."
