## ─── Stage 1: install Python dependencies ────────────────────────────────────
FROM python:3.11-slim AS deps

# System libraries needed by docling / sentence-transformers / psycopg
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       build-essential \
       libgl1 \
       libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Install uv from the official image
COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv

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

# ── Pre-bake HuggingFace models into the image ───────────────────────────────
# Downloads models into the HF cache during build so the worker/API never
# hit the network at runtime.  Must run BEFORE setting HF_HUB_OFFLINE=1.
RUN printf '%s\n' \
    'from sentence_transformers import CrossEncoder' \
    'CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")' \
    'from transformers import AutoTokenizer' \
    'AutoTokenizer.from_pretrained("sentence-transformers/all-MiniLM-L6-v2")' \
    'print("Models pre-baked into image cache")' \
    > /tmp/prebake.py \
    && /app/backend/.venv/bin/python /tmp/prebake.py \
    && rm /tmp/prebake.py

# Disable all HuggingFace Hub network calls at runtime — use only the image cache.
# This eliminates the 10+ HEAD requests visible in worker startup logs.
ENV TRANSFORMERS_OFFLINE=1
ENV HF_HUB_OFFLINE=1
ENV HF_DATASETS_OFFLINE=1

EXPOSE 8000

# Default command: API server
# For the PGMQ worker, override this CMD in Coolify:
#   python -m backend.worker
CMD ["uvicorn", "backend.app:app", "--host", "0.0.0.0", "--port", "8000"]
