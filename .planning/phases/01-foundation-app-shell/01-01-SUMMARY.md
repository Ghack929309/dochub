# Plan 01-01 Summary: Install Dependencies + Backend Package Skeleton

**Status:** Complete
**Completed:** 2026-04-03

## What Was Built

- Updated `backend/pyproject.toml` with all v1 dependencies (fastapi, uvicorn, arq, supabase, redis, pydantic-settings) + dev extras (pytest, httpx, pytest-asyncio)
- Added `[tool.uv] package = false` to tell uv this is a service (not a library) — `uv sync` installs deps without trying to build the package
- Created `backend/__init__.py` — makes `backend/` importable as a Python package from the repo root
- Created `backend/app.py` — minimal FastAPI factory (`create_app()` + `app` singleton, stub pending Plan 02)
- Created `backend/models.py` — empty shared Pydantic models file
- Created `backend/routers/__init__.py`, `health.py`, `documents.py`, `jobs.py` — routers package with health skeleton + 501 stubs
- Created `backend/config.py` — Pydantic `BaseSettings` with `@lru_cache get_settings()` singleton, loads from `.env`
- Created `backend/.env.example` — documents all env keys for Phase 1–7 (Supabase, Redis, Tigris, OpenAI, OAuth)
- Added root `.gitignore` excluding `__pycache__/`, `.env`, `node_modules/`, `.react-router/`
- Deleted `backend/hello.py` (placeholder stub)

## Key Decisions Implemented

- **D-01:** Routers package pattern established from day 1
- **D-02:** All 4 dep groups installed (fastapi+uvicorn, python-dotenv, supabase, redis+arq)
- **D-03:** `config.py` uses `pydantic-settings` `BaseSettings` + `@lru_cache get_settings()`
- **D-04:** `.env.example` documents all Phase 1–7 keys

## Deviation: `[tool.uv] package = false`

`pyproject.toml` originally had a `[build-system]` hatchling section, but hatchling couldn't find a package to build (files are directly in `backend/`, not a `backend/backend/` subdirectory). Replaced with `[tool.uv] package = false` — the idiomatic uv way to declare a service project. `uv sync` now works without `--no-install-project`.

## Verification Results

```
uv sync --all-extras → Resolved 70 packages, installed 62
uv run python -c "import fastapi, uvicorn, arq, supabase, redis, pydantic_settings" → all deps OK
from backend.config import get_settings; s.app_version → 0.1.0
from backend.routers.health import router; router.prefix → /health
```

## Files Created/Modified

| File                           | Action                                                |
| ------------------------------ | ----------------------------------------------------- |
| `backend/pyproject.toml`       | Modified — added all deps + `[tool.uv] package=false` |
| `backend/uv.lock`              | Created — 70 packages resolved                        |
| `backend/__init__.py`          | Created — package marker                              |
| `backend/app.py`               | Created — FastAPI factory stub                        |
| `backend/models.py`            | Created — empty shared models                         |
| `backend/routers/__init__.py`  | Created — router registry stub                        |
| `backend/routers/health.py`    | Created — GET /health skeleton                        |
| `backend/routers/documents.py` | Created — 501 stub                                    |
| `backend/routers/jobs.py`      | Created — 501 stub                                    |
| `backend/config.py`            | Created — Pydantic BaseSettings                       |
| `backend/.env.example`         | Created — all Phase 1–7 keys                          |
| `.gitignore`                   | Created — excludes pycache, .env, node_modules        |
| `backend/hello.py`             | Deleted                                               |

## Commits

- `feat(01-01): install all v1 Python dependencies`
- `feat(01-01): create backend package skeleton with routers pattern`
- `chore: add root .gitignore, remove tracked __pycache__`
- `feat(01-01): add Pydantic settings config and .env.example`
