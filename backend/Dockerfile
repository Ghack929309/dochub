## ─── Stage 1: install Python dependencies ────────────────────────────────────
FROM python:3.11-slim AS deps

# System libraries needed by docling / sentence-transformers / psycopg
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       build-essential \
       libgl1 \
       libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Install uv from the official image (pinned version for reproducible builds)
COPY --from=ghcr.io/astral-sh/uv:0.4.30 /uv /bin/uv

WORKDIR /app

# Copy only the dependency manifest first — this layer is cached until
# pyproject.toml changes, regardless of application code changes.
COPY backend/pyproject.toml backend/

# Sync production dependencies into backend/.venv
# --frozen uses uv.lock if present; falls back gracefully if not committed.
RUN cd backend && (uv sync --frozen --no-dev 2>/dev/null || uv sync --no-dev)


## ─── Stage 2: production image ───────────────────────────────────────────────
FROM python:3.11-slim

# Runtime system libraries (same set as build stage, smaller list — no build-essential)
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       libgl1 \
       libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy the pre-built virtual environment
COPY --from=deps /app/backend/.venv /app/backend/.venv

# Copy the full source tree (backend/ + root so `backend.app` import resolves)
COPY . .

# Put the venv on PATH and expose repo root to the Python import system
ENV PATH="/app/backend/.venv/bin:$PATH"
ENV PYTHONPATH="/app"
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

EXPOSE 8000

# Default command: API server
# For the PGMQ worker, override this CMD in Coolify:
#   python -m backend.worker
CMD ["uvicorn", "backend.app:app", "--host", "0.0.0.0", "--port", "8000"]
