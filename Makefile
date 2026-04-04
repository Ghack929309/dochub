.PHONY: dev-backend dev-frontend install-backend test-backend

## Backend development server (uvicorn with hot reload)
dev-backend:
	uv run --directory backend uvicorn backend.app:app --reload --port 8000 --app-dir ..

## Frontend development server
dev-frontend:
	cd frontend && npm run dev --host

## Install backend Python dependencies
install-backend:
	cd backend && uv sync --all-extras

## Run backend tests
test-backend:
	cd backend && uv run pytest tests/ -v
