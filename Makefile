.PHONY: dev dev-backend dev-frontend dev-worker dev-redis \
        dev-selfhosted dev-backend-selfhosted dev-frontend-selfhosted dev-worker-selfhosted \
        install-backend install-frontend test-backend \
        migrate-cloud migrate-selfhosted

## ─── Cloud Supabase (default) ─────────────────────────────────────────────────

## Run all services pointing at cloud Supabase — Ctrl+C kills everything
dev:
	@echo "Starting all services… [cloud Supabase] (Ctrl+C to stop)"
	@trap 'kill 0; wait' INT TERM EXIT; \
	( $(MAKE) dev-redis  2>&1 | sed 's/^/[redis]    /' ) & \
	sleep 1; \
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

## ARQ ingestion worker
dev-worker:
	PYTHONPATH=$(CURDIR) uv run --directory backend arq backend.worker.WorkerSettings

## ─── Self-Hosted Supabase ─────────────────────────────────────────────────────

## Run all services pointing at self-hosted Supabase — Ctrl+C kills everything
dev-selfhosted:
	@echo "Starting all services… [self-hosted Supabase] (Ctrl+C to stop)"
	@trap 'kill 0; wait' INT TERM EXIT; \
	( $(MAKE) dev-redis                2>&1 | sed 's/^/[redis]    /' ) & \
	sleep 1; \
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

## ARQ worker pointing at self-hosted Supabase
dev-worker-selfhosted:
	APP_ENV=production PYTHONPATH=$(CURDIR) uv run --directory backend arq backend.worker.WorkerSettings

## ─── Shared ───────────────────────────────────────────────────────────────────

## Redis (requires Docker)
dev-redis:
	@docker rm -f dochub-redis 2>/dev/null || true
	docker run --rm --name dochub-redis -p 6379:6379 redis:alpine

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
