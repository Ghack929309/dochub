.PHONY: dev dev-backend dev-frontend dev-worker dev-redis install-backend install-frontend test-backend

## Run all services in parallel (backend + frontend + worker + redis)
dev:
	$(MAKE) -j4 dev-redis dev-backend dev-worker dev-frontend

## Backend development server (uvicorn with hot reload)
dev-backend:
	uv run --directory backend uvicorn backend.app:app --reload --port 8000 --app-dir ..

## Frontend development server
dev-frontend:
	cd frontend && npm run dev --host

## ARQ ingestion worker
dev-worker:
	PYTHONPATH=$(CURDIR) uv run --directory backend arq backend.worker.WorkerSettings

## Redis (requires Docker)
dev-redis:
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
