.PHONY: dev dev-backend dev-frontend dev-worker \
        dev-selfhosted dev-backend-selfhosted dev-frontend-selfhosted dev-worker-selfhosted \
        install-backend install-frontend test-backend \
        migrate-cloud migrate-selfhosted \
        dump-cloud restore-selfhosted sync-cloud-to-selfhosted \
        setup-selfhosted-extensions dump-cloud-chunks restore-chunks-selfhosted sync-chunks \
        restore-users-selfhosted

## Hetzner server SSH target — override with: make restore-selfhosted HETZNER=user@host
HETZNER     ?= root@5.78.203.88
HETZNER_KEY ?= ~/.ssh/hetzner_coolify
SSH         := ssh -i $(HETZNER_KEY) -o StrictHostKeyChecking=no
SCP         := scp -i $(HETZNER_KEY) -o StrictHostKeyChecking=no

## ─── Cloud Supabase (default) ─────────────────────────────────────────────────

## Run all services pointing at cloud Supabase — Ctrl+C kills everything
dev:
	@echo "Starting all services… [cloud Supabase] (Ctrl+C to stop)"
	@trap 'kill 0; wait' INT TERM EXIT; \
	( $(MAKE) dev-backend 2>&1 | sed 's/^/[backend]  /' ) & \
	( $(MAKE) dev-worker  2>&1 | sed 's/^/[worker]   /' ) & \
	( $(MAKE) dev-frontend 2>&1 | sed 's/^/[frontend] /' ) & \
	wait

## Backend development server (uvicorn with hot reload)
dev-backend:
	@lsof -ti:8000 | xargs kill -9 2>/dev/null || true
	uv run --directory backend uvicorn backend.app:app --reload --port 8000 --app-dir ..

## Frontend development server
dev-frontend:
	cd frontend && npm run dev --host

## PGMQ ingestion worker
dev-worker:
	PYTHONPATH=$(CURDIR) uv run --directory backend python -m backend.worker

## ─── Self-Hosted Supabase ─────────────────────────────────────────────────────

## Run all services pointing at self-hosted Supabase — Ctrl+C kills everything
dev-selfhosted:
	@echo "Starting all services… [self-hosted Supabase] (Ctrl+C to stop)"
	@trap 'kill 0; wait' INT TERM EXIT; \
	( $(MAKE) dev-backend-selfhosted   2>&1 | sed 's/^/[backend]  /' ) & \
	( $(MAKE) dev-worker-selfhosted    2>&1 | sed 's/^/[worker]   /' ) & \
	( $(MAKE) dev-frontend-selfhosted  2>&1 | sed 's/^/[frontend] /' ) & \
	wait

## Backend pointing at self-hosted Supabase
dev-backend-selfhosted:
	@lsof -ti:8000 | xargs kill -9 2>/dev/null || true
	APP_ENV=production uv run --directory backend uvicorn backend.app:app --reload --port 8000 --app-dir ..

## Frontend pointing at self-hosted Supabase
dev-frontend-selfhosted:
	cd frontend && npm run dev:selfhosted --host

## PGMQ worker pointing at self-hosted Supabase
dev-worker-selfhosted:
	APP_ENV=production PYTHONPATH=$(CURDIR) uv run --directory backend python -m backend.worker

## ─── Shared ───────────────────────────────────────────────────────────────────

## ─── Self-Hosted Supabase ─────────────────────────────────────────────────────

## Run all services pointing at self-hosted Supabase — Ctrl+C kills everything
dev-selfhosted:
	@echo "Starting all services… [self-hosted Supabase] (Ctrl+C to stop)"
	@trap 'kill 0; wait' INT TERM EXIT; \
	( $(MAKE) dev-backend-selfhosted   2>&1 | sed 's/^/[backend]  /' ) & \
	( $(MAKE) dev-worker-selfhosted    2>&1 | sed 's/^/[worker]   /' ) & \
	( $(MAKE) dev-frontend-selfhosted  2>&1 | sed 's/^/[frontend] /' ) & \
	wait

## Backend pointing at self-hosted Supabase
dev-backend-selfhosted:
	@lsof -ti:8000 | xargs kill -9 2>/dev/null || true
	APP_ENV=production uv run --directory backend uvicorn backend.app:app --reload --port 8000 --app-dir ..

## Frontend pointing at self-hosted Supabase
dev-frontend-selfhosted:
	cd frontend && npm run dev:selfhosted --host

## PGMQ worker pointing at self-hosted Supabase
dev-worker-selfhosted:
	APP_ENV=production PYTHONPATH=$(CURDIR) uv run --directory backend python -m backend.worker

## ─── Shared ───────────────────────────────────────────────────────────────────

## Install backend Python dependencies
install-backend:
	cd backend && uv sync --all-extras

## Install frontend dependencies
install-frontend:
	cd frontend && npm install

## Run backend tests
test-backend:
	cd backend && uv run pytest tests/ -v

## ─── Database Migrations ──────────────────────────────────────────────────────

## Run Prisma migrations against cloud Supabase (reads frontend/.env.development)
migrate-cloud:
	cd frontend && node --env-file=.env.development ./node_modules/.bin/prisma migrate deploy

## Run Prisma migrations against self-hosted Supabase (reads frontend/.env)
migrate-selfhosted:
	cd frontend && node --env-file=.env ./node_modules/.bin/prisma migrate deploy

## Apply a raw SQL migration to cloud Supabase (strips pgbouncer param for direct connection)
## Usage: make migrate-sql-cloud FILE=backend/migrations/008_reindex_job_runs.sql
migrate-sql-cloud:
	@test -n "$(FILE)" || (echo "Usage: make migrate-sql-cloud FILE=<path>" && exit 1)
	@DB_URL=$$(grep '^DATABASE_URL=' backend/.env.development | cut -d '"' -f2 | sed 's/?pgbouncer=true//'); \
	 echo "Applying $(FILE) …"; \
	 psql "$$DB_URL" -f $(FILE) && echo "Done."

## Apply a raw SQL migration to self-hosted Supabase
## Usage: make migrate-sql-selfhosted FILE=backend/migrations/008_reindex_job_runs.sql
migrate-sql-selfhosted:
	@test -n "$(FILE)" || (echo "Usage: make migrate-sql-selfhosted FILE=<path>" && exit 1)
	@DB_URL=$$(grep '^DATABASE_URL=' backend/.env | grep -v '^#' | cut -d '"' -f2 | tail -1); \
	 echo "Applying $(FILE) …"; \
	 psql "$$DB_URL" -f $(FILE) && echo "Done."

## ─── Data Migration: Cloud → Self-Hosted ─────────────────────────────────────

## 1. Dump public schema + data from cloud Supabase into cloud_dump.sql
dump-cloud:
	@echo "Dumping cloud Supabase → cloud_dump.sql …"
	@DIRECT_URL=$$(node --env-file=frontend/.env.development -e "process.stdout.write(process.env.DIRECT_URL)"); \
	pg_dump "$$DIRECT_URL" \
	  --no-owner --no-acl \
	  --schema=public \
	  --exclude-table='_prisma_migrations' \
	  -f cloud_dump.sql
	@echo "Done — cloud_dump.sql created ($(shell wc -c < cloud_dump.sql 2>/dev/null || echo '?') bytes)"

## 2. Restore cloud_dump.sql into the self-hosted Supabase via SSH
##    Usage: make restore-selfhosted  (or HETZNER=user@ip make restore-selfhosted)
restore-selfhosted:
	@test -f cloud_dump.sql || (echo "ERROR: cloud_dump.sql not found — run 'make dump-cloud' first"; exit 1)
	@echo "Uploading cloud_dump.sql to $(HETZNER) …"
	$(SCP) cloud_dump.sql $(HETZNER):/tmp/cloud_dump.sql
	@echo "Restoring on $(HETZNER) …"
	$(SSH) $(HETZNER) '\
	  DB_CONTAINER=$$(docker ps --format "{{.Names}}" | grep -E "supabase.*(db|postgres)" | head -1); \
	  if [ -z "$$DB_CONTAINER" ]; then echo "ERROR: cannot find Supabase DB container"; exit 1; fi; \
	  echo "Found container: $$DB_CONTAINER"; \
	  docker exec -i "$$DB_CONTAINER" psql -U postgres -d postgres < /tmp/cloud_dump.sql && \
	  rm /tmp/cloud_dump.sql && \
	  echo "Restore complete."'

## Shortcut: dump then restore in one command
sync-cloud-to-selfhosted: dump-cloud restore-selfhosted

## Enable pgvector + pg_trgm on self-hosted (required before restoring chunks)
setup-selfhosted-extensions:
	$(SSH) $(HETZNER) '\
	  DB_CONTAINER=$$(docker ps --format "{{.Names}}" | grep -E "supabase.*(db|postgres)" | head -1); \
	  if [ -z "$$DB_CONTAINER" ]; then echo "ERROR: cannot find Supabase DB container"; exit 1; fi; \
	  docker exec "$$DB_CONTAINER" psql -U postgres -d postgres \
	    -c "CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS pg_trgm;" && \
	  echo "Extensions ready."'

## Dump only document_chunks from cloud (data only — schema already restored)
dump-cloud-chunks:
	@echo "Dumping document_chunks from cloud Supabase → cloud_chunks.sql …"
	@DIRECT_URL=$$(node --env-file=frontend/.env.development -e "process.stdout.write(process.env.DIRECT_URL)"); \
	pg_dump "$$DIRECT_URL" \
	  --no-owner --no-acl \
	  --data-only \
	  -t public.document_chunks \
	  -f cloud_chunks.sql
	@echo "Done — cloud_chunks.sql created"

## Restore document_chunks to self-hosted (run setup-selfhosted-extensions first)
restore-chunks-selfhosted:
	@test -f cloud_chunks.sql || (echo "ERROR: cloud_chunks.sql not found — run 'make dump-cloud-chunks' first"; exit 1)
	@echo "Uploading cloud_chunks.sql to $(HETZNER) …"
	$(SCP) cloud_chunks.sql $(HETZNER):/tmp/cloud_chunks.sql
	@echo "Restoring document_chunks on $(HETZNER) …"
	$(SSH) $(HETZNER) '\
	  DB_CONTAINER=$$(docker ps --format "{{.Names}}" | grep -E "supabase.*(db|postgres)" | head -1); \
	  docker exec -i "$$DB_CONTAINER" psql -U postgres -d postgres < /tmp/cloud_chunks.sql && \
	  rm /tmp/cloud_chunks.sql && \
	  echo "document_chunks restore complete."'

## Full chunks recovery: enable extensions → dump → restore
sync-chunks: setup-selfhosted-extensions dump-cloud-chunks restore-chunks-selfhosted

## Restore auth.users from an exported SQL file to self-hosted
##   Usage: make restore-users-selfhosted
##   Override file: make restore-users-selfhosted USERS_SQL=~/path/to/file.sql
USERS_SQL ?= ~/Downloads/users_rows.sql
restore-users-selfhosted:
	@test -f $(USERS_SQL) || (echo "ERROR: $(USERS_SQL) not found"; exit 1)
	@echo "Preprocessing $(USERS_SQL) — stripping generated columns …"
	@python3 scripts/strip_generated_columns.py $(USERS_SQL) > /tmp/users_rows_clean.sql
	@echo "Uploading cleaned SQL to $(HETZNER) …"
	$(SCP) /tmp/users_rows_clean.sql $(HETZNER):/tmp/users_rows.sql
	@echo "Restoring auth.users on $(HETZNER) …"
	$(SSH) $(HETZNER) '\
	  DB_CONTAINER=$$(docker ps --format "{{.Names}}" | grep -E "supabase.*(db|postgres)" | head -1); \
	  if [ -z "$$DB_CONTAINER" ]; then echo "ERROR: cannot find Supabase DB container"; exit 1; fi; \
	  echo "Found container: $$DB_CONTAINER"; \
	  { echo "SET session_replication_role = replica;"; cat /tmp/users_rows.sql; echo "SET session_replication_role = DEFAULT;"; } \
	    | docker exec -i "$$DB_CONTAINER" psql -U postgres -d postgres && \
	  rm /tmp/users_rows.sql && \
	  echo "auth.users restore complete."'
