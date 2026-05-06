## ─── Stage 1: install Python dependencies ────────────────────────────────────
FROM python:3.11-slim AS deps

# System libraries needed by sentence-transformers / psycopg / pillow
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       build-essential \
       libgl1 \
       libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Install uv from the official image (pinned version for reproducible builds)
COPY --from=ghcr.io/astral-sh/uv:0.4.30 /uv /bin/uv

WORKDIR /app

# Copy only the dependency manifests first — this layer is cached until
# pyproject.toml or uv.lock changes, regardless of application code changes.
COPY backend/pyproject.toml backend/uv.lock backend/

# Sync production dependencies into backend/.venv using the locked versions.
#
# Coolify's build network is flaky on large wheels (opencv, torch, etc.) —
# connection resets mid-download routinely fail the build. We mitigate with:
#   - UV_HTTP_TIMEOUT: longer per-request timeout (default is 30s).
#   - A buildkit cache mount on /root/.cache/uv so retried downloads
#     resume from cache instead of re-fetching every wheel from scratch.
#   - A retry loop that FAILS HARD if all attempts fail. The previous
#     version of this loop swallowed the final non-zero exit, which let
#     a partially-installed .venv get baked into a cached image layer
#     (e.g. missing sentence-transformers) and silently poisoned every
#     subsequent build until something downstream (model pre-bake)
#     finally tripped over the missing module.
ENV UV_HTTP_TIMEOUT=300
RUN --mount=type=cache,target=/root/.cache/uv \
    cd backend && \
    success=0 && \
    for i in 1 2 3 4 5; do \
      if uv sync --frozen --no-dev; then success=1; break; fi; \
      echo "uv sync attempt $i failed, retrying in 5s..."; \
      sleep 5; \
    done && \
    if [ "$success" != "1" ]; then \
      echo "uv sync failed after 5 attempts — aborting build"; \
      exit 1; \
    fi && \
    /app/backend/.venv/bin/python -B -c \
      "import sentence_transformers, transformers, torch, liteparse, tiktoken, httpx; \
       print('deps verify ok:', sentence_transformers.__version__, transformers.__version__, torch.__version__)"


## ─── Stage 2: production image ───────────────────────────────────────────────
FROM python:3.11-slim

# Runtime system libraries:
#   libgl1, libglib2.0-0  — pillow / opencv for sentence-transformers
#   curl, ca-certificates — Node.js install + general healthchecks
#   tesseract-ocr + eng   — OCR engine used by liteparse for scanned pages
#   libreoffice           — Office-document conversion path inside liteparse
#   imagemagick           — image preprocessing helpers used by liteparse
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       libgl1 \
       libglib2.0-0 \
       curl \
       ca-certificates \
       gnupg \
       tesseract-ocr \
       tesseract-ocr-eng \
       tesseract-ocr-fra \
       tesseract-ocr-spa \
       tesseract-ocr-deu \
       tesseract-ocr-ita \
       tesseract-ocr-por \
       tesseract-ocr-nld \
       tesseract-ocr-osd \
       libreoffice \
       imagemagick \
    && rm -rf /var/lib/apt/lists/*

# ── Install Node.js 20.x + pin LiteParse CLI globally ────────────────────────
# liteparse Python package shells out to `lit` (provided by
# @llamaindex/liteparse). Pin both Python and Node packages to insulate
# against breaking releases.
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g @llamaindex/liteparse@~1.5 \
    && lit --version

# Pre-bake every installed Tesseract traineddata file into a stable path
# so cold starts never need to fetch from a CDN. apt installs traineddata
# under /usr/share/tesseract-ocr/*/tessdata; we mirror them all here.
RUN mkdir -p /opt/tessdata \
    && cp /usr/share/tesseract-ocr/*/tessdata/*.traineddata /opt/tessdata/
ENV TESSDATA_PREFIX=/opt/tessdata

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

# Default command: API server.
# --workers 4: spawns 4 independent processes each with their own event loop,
#   so one blocking Supabase/OpenAI call can't stall requests in other workers.
# --loop uvloop: 2-4x faster event loop (already installed via uvicorn[standard]).
# For the PGMQ worker, override this CMD in Coolify:
#   python -m backend.worker
CMD ["uvicorn", "backend.app:app", "--host", "0.0.0.0", "--port", "8000", \
     "--workers", "4", "--loop", "uvloop", "--timeout-graceful-shutdown", "10"]
