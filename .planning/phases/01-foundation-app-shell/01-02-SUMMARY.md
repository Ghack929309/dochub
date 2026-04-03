# Plan 01-02 Summary: Wire FastAPI App + Health Endpoint + Tests + Makefile

**Status:** Complete
**Completed:** 2026-04-03

## What Was Built

- Updated `backend/routers/__init__.py` to export all three routers (`health`, `documents`, `jobs`)
- Updated `backend/app.py` — complete FastAPI factory with CORS middleware, version from settings, Swagger at `/api/docs`, and all three routers mounted
- Created `backend/conftest.py` — adds repo root to sys.path so `from backend.X import Y` works in pytest
- Created `backend/tests/__init__.py` — package marker
- Created `backend/tests/test_health.py` — 4 pytest tests covering GET /health 200, payload shape, GET / 200, GET /documents 501
- Created `Makefile` at repo root — `dev-backend`, `dev-frontend`, `install-backend`, `test-backend` targets

## Key Decisions Implemented

- **D-05:** `GET /health` returns `{"status": "ok", "version": "0.1.0"}` with HTTP 200
- **D-06:** `make dev-backend` runs `uvicorn backend.app:app --reload --port 8000`
- **CORS:** `http://localhost:5173` allowed (from `settings.cors_origins`, split on comma for multi-origin support)

## Deviation: `--app-dir ..`

`make dev-backend` uses `uv run --directory backend uvicorn backend.app:app --port 8000 --app-dir ..` — the `--app-dir ..` flag tells uvicorn to add the repo root (parent of `backend/`) to sys.path, making `from backend.X import Y` resolve correctly without any install-time packaging.

## Verification Results

```
pytest tests/test_health.py -v
  test_health_check_returns_200 PASSED
  test_health_check_returns_correct_payload PASSED
  test_root_endpoint PASSED
  test_documents_stub_returns_501 PASSED
  4 passed in 1.56s

curl http://localhost:8000/health
  {"status":"ok","version":"0.1.0"}  ← HTTP 200

make -n dev-backend → parses correctly
```

## Files Created/Modified

| File                           | Action                                      |
| ------------------------------ | ------------------------------------------- |
| `backend/app.py`               | Updated — CORS + routers mounted            |
| `backend/routers/__init__.py`  | Updated — exports all three routers         |
| `backend/conftest.py`          | Created — sys.path for pytest               |
| `backend/tests/__init__.py`    | Created — package marker                    |
| `backend/tests/test_health.py` | Created — 4 passing tests                   |
| `Makefile`                     | Created — dev-backend, test-backend targets |

## Commits

- `feat(01-02): wire FastAPI app factory with CORS and all routers`
- `test(01-02): add health check pytest suite (4 tests passing)`
- `feat(01-02): add Makefile with dev-backend and test-backend targets`
