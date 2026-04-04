.PHONY: dev dev-backend dev-frontend dev-worker dev-redis install-backend install-frontend test-backend

## Run all services in parallel — Ctrl+C kills everything
dev:
	@echo "Starting all services… (Ctrl+C to stop)"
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
