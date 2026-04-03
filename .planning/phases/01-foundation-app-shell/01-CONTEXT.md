# Phase 1: Foundation & App Shell - Context

**Gathered:** 2026-04-03
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix the broken backend scaffold and establish a real FastAPI service skeleton — routers, config, health check, and all v1 dependencies wired in. The frontend UI is already implemented by the user and typechecks cleanly. This phase is backend-only.

**What is already done (do NOT rebuild):**

- Frontend routes, components, and UI: `app/routes/site/home.tsx`, `app/routes/platform/`, `app/components/`, `app/data/mock.ts`
- `npm run typecheck` passes
- `root.tsx`, `routes.ts`, CSS, all frontend config

**What this phase delivers:**

- Python backend starts with `uvicorn` and returns `GET /health` → 200
- All v1 Python dependencies installed and lockfile updated
- Routers package structure established (health, documents stub, jobs stub)
- Pydantic settings/config module loading from `.env`
- `.env.example` with all required keys documented

</domain>

<decisions>
## Implementation Decisions

### Backend Package Layout

- **D-01:** Use routers package pattern immediately — mirrors final Phase 4+ structure.
  ```
  backend/
    app.py           ← FastAPI factory, mounts routers
    config.py        ← Pydantic BaseSettings, loads from .env
    models.py        ← Shared Pydantic schemas (start empty)
    routers/
      __init__.py
      health.py      ← GET /health → {"status": "ok", "version": "0.1.0"}
      documents.py   ← stub, returns 501 Not Implemented
      jobs.py        ← stub, returns 501 Not Implemented
  ```

### Dependencies (all four wired in Phase 1)

- **D-02:** Add to `pyproject.toml` and run `uv sync` — all four groups installed now:
  - `fastapi>=0.115` + `uvicorn[standard]>=0.34` — HTTP server
  - `python-dotenv>=1.0` — `.env` loading for local dev
  - `supabase>=2.0` — Supabase client (needed from Phase 2)
  - `redis>=5.0` + `arq>=0.26` — queue/worker (needed from Phase 4)

### Environment Config

- **D-03:** `config.py` uses `pydantic-settings` `BaseSettings` class. All env vars declared as typed fields with defaults where safe. Loaded once as a singleton `get_settings()` function. Required vars with no default cause startup failure with a clear error.
- **D-04:** `.env.example` documents every key that will be needed across all phases (Phase 1–7). Empty values for secrets, sensible defaults for ports/flags. This is the canonical reference for what `.env` must contain.

### Health Check

- **D-05:** `GET /health` returns `{"status": "ok", "version": "0.1.0"}` with HTTP 200. No auth required. Used by Docker `HEALTHCHECK` and future deployment readiness checks.

### Dev Entrypoint

- **D-06:** `uvicorn backend.app:app --reload --port 8000` is the standard dev command. Add a `[tool.uv.scripts]` or `Makefile` target `make dev-backend` so it's one command.

### the agent's Discretion

- Exact `CORS` origins config for dev (localhost:5173 is the standard Vite port — agent can use that)
- Whether to add `pytest` + `httpx` as dev dependencies for basic health check test
- Dockerfile or docker-compose wiring for the backend (can defer to Phase 3)

</decisions>

<specifics>
## Specific Ideas

- The frontend is already done — all planning tasks must be backend-only. No frontend tasks.
- The user wants routers pattern from day one because it avoids a refactor when the backend grows in Phase 4 (ingestion pipeline adds heavy routers).
- All four dependency groups installed now so Phase 2 (auth with supabase-py) and Phase 4 (arq jobs) don't need a separate "install deps" step.

</specifics>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Context

- `.planning/PROJECT.md` — Core value, tech decisions (Tigris, Supabase, OpenAI, arq)
- `.planning/ROADMAP.md` §Phase 1 — Success criteria including `uvicorn` health check
- `.planning/research/STACK.md` — Confirmed versions: FastAPI 0.115.x, uvicorn, arq 0.27, supabase-py 2.x

### Codebase

- `backend/pyproject.toml` — Current state before changes (only pydantic listed)
- `backend/hello.py` — Only existing backend file; replace with real structure
- `frontend/app/routes.ts` — Confirms all frontend routes already registered
- `frontend/package.json` — Confirms frontend scripts (typecheck, build, dev)

No external specs — requirements are fully captured in decisions above.

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- None in backend (only `hello.py` stub)
- Frontend components are complete: `CategoryCard`, `DocumentCard`, `Icon`, `TabBar` — do not touch

### Established Patterns

- Frontend: Tailwind 4 inline utilities, `~/` alias to `./app/*`, React Router generated types via `.react-router/types/`
- Backend: No patterns established yet — Phase 1 sets them

### Integration Points

- Frontend will call `http://localhost:8000` in dev (CORS must allow `http://localhost:5173`)
- `config.py` `get_settings()` will be imported by every router — establish the pattern now

</code_context>

<deferred>
## Deferred Ideas

- Docker Compose multi-service setup (frontend + backend + redis) — defer to Phase 3
- Database migrations / Supabase schema — Phase 2 (auth tables) and Phase 4 (document tables)
- Redis connection pool and arq worker entrypoint — Phase 4 (ingestion pipeline)
- OpenAI client initialization — Phase 4

</deferred>

---

_Phase: 01-foundation-app-shell_
_Context gathered: 2026-04-03_
