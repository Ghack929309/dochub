# DocHub Deployment Guide

This guide explains how to deploy the full DocHub application on Hetzner in a way that is understandable even if you are not a DevOps engineer.

The guide assumes this target architecture:

- Frontend SSR app on one public domain, such as `https://example.com`
- FastAPI backend on a separate API subdomain, such as `https://api.example.com`
- Better Auth running inside the frontend app
- PostgreSQL with `pgvector` running on the Hetzner server
- Redis running on the Hetzner server
- ARQ worker running on the Hetzner server
- Tigris kept as the object storage provider
- OpenAI kept as the AI provider
- Caddy used as the reverse proxy and HTTPS terminator
- Docker Compose used to run everything

If you follow this document from top to bottom, you will end up with a production deployment that is understandable, repeatable, and reasonably safe for an early-stage product.

## Read This First

This repository is not fully ready for the final Hetzner target yet.

At the time this guide was written, the codebase still contains Supabase-specific code in both the frontend and backend.

That means there are two parts to the work:

1. Prepare the app so it no longer depends on Supabase Auth or Supabase PostgREST.
2. Deploy the prepared app on Hetzner.

Do not skip the preparation section. If you try to deploy first and migrate later, you will create a confusing half-migrated environment.

## Why The Frontend And API Should Use Different Domains

The development setup currently uses `/api` as a frontend proxy prefix.

That is fine in local development, but it is not the best production layout once you move to Better Auth.

Better Auth typically wants frontend-owned routes such as `/api/auth/*`.

If you also send all `/api/*` traffic to FastAPI, those routes will collide.

The clean production setup is:

- `example.com` -> React Router SSR frontend + Better Auth routes
- `api.example.com` -> FastAPI backend

That keeps responsibilities clear:

- the browser talks to Better Auth on the frontend domain
- the browser talks to FastAPI on the API subdomain
- internal server-to-server calls stay simple

## What Runs On The Server

You will run six services on the Hetzner server:

| Service    | Purpose                                      | Public?            |
| ---------- | -------------------------------------------- | ------------------ |
| `caddy`    | HTTPS, reverse proxy, automatic certificates | Yes                |
| `frontend` | React Router SSR app and Better Auth         | Yes                |
| `backend`  | FastAPI application                          | Yes, through Caddy |
| `worker`   | ARQ background worker for ingestion jobs     | No                 |
| `postgres` | PostgreSQL + `pgvector`                      | No                 |
| `redis`    | Job queue backing store                      | No                 |

Important clarification:

- `No` in the `Public?` column does not mean these services run somewhere else.
- It means they still run on the Hetzner server, but they are private internal services.
- In practice, `worker`, `postgres`, and `redis` should run on the same Hetzner machine through Docker Compose, but they should not be exposed directly to the public internet.
- Only Caddy and the application entrypoints should be reachable from outside the server.

You will keep these external services:

- Tigris for uploaded file storage
- OpenAI for classification and embeddings
- Your domain registrar and DNS provider

## Recommended Starter Server

For an initial production deployment on Hetzner Cloud:

- Start with `CX22` if you want the cheapest workable setup
- Use `CX32` if you expect heavier ingestion, reranking, or multiple concurrent users early

Practical recommendation:

- `CX22`: good for first production launch, light traffic, one small team
- `CX32`: safer if you want more memory headroom for Python workers and search-related services

Because file uploads are stored in Tigris, local disk is mostly used for:

- PostgreSQL data
- Redis append-only storage
- Docker images and container layers
- logs and backups

That means the default SSD on the server is usually enough to start.

## Prerequisites

Before you begin, make sure you have:

- A Hetzner Cloud account
- A domain name
- DNS access for that domain
- Tigris credentials
- OpenAI API key
- OAuth credentials for Better Auth if you want Google or Apple login
- SSH key pair for the server
- GitHub repository access

You should also have these tools installed locally:

- Git
- SSH
- Docker
- Node.js 20+
- Python 3.11+
- `uv`

## Secrets You Will Need

Prepare these values before the first deployment.

### App secrets

- `BETTER_AUTH_SECRET`
- `APP_URL`
- `API_URL`
- `VITE_API_URL`

Generate a strong secret like this:

```bash
openssl rand -hex 32
```

### Database secrets

- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `DATABASE_URL`
- `DIRECT_URL`

### Redis

- `REDIS_URL`

### Tigris

- `TIGRIS_ACCESS_KEY_ID`
- `TIGRIS_SECRET_ACCESS_KEY`
- `TIGRIS_ENDPOINT_URL`
- `TIGRIS_BUCKET_NAME`

### OpenAI

- `OPENAI_API_KEY`
- `OPENAI_CHAT_MODEL`
- `OPENAI_EMBEDDING_MODEL`
- `OPENAI_EMBEDDING_DIMENSIONS` if you expose it in config

### Optional login providers

- Google OAuth client ID and secret
- Apple Sign In credentials if you support Apple login

### Optional connector credentials

If you also support Gmail, Drive, Dropbox, or OneDrive imports, keep those credentials separate from login-provider credentials when possible.

## Phase 1: Prepare The Application For Hetzner

This is the most important phase. If the app is not prepared properly, the deployment itself will be painful.

### 1. Remove Supabase Auth Dependency

The codebase currently uses Supabase Auth in both frontend and backend.

Before production on Hetzner, you should:

- Replace frontend Supabase auth flows with Better Auth
- Replace backend token validation logic with Better Auth-compatible JWT or session verification
- Remove Supabase-specific environment variables from frontend and backend configs

Files that currently need migration include, at minimum:

- `frontend/app/services/supabase.server.ts`
- `frontend/app/utils/env.server.ts`
- `frontend/app/routes/auth/login.tsx`
- `frontend/app/routes/auth/callback.tsx`
- `frontend/app/routes/auth/reset-password.tsx`
- `frontend/app/routes/layouts/auth-guard.tsx`
- `backend/auth.py`

### 2. Remove Supabase PostgREST Usage In The Backend

The backend still uses the Python Supabase client for document and usage queries.

To be truly independent from Supabase, replace those calls with direct PostgreSQL access.

Files that currently need migration include:

- `backend/services/document_service.py`
- `backend/routers/usage.py`
- any upload or job services that still depend on `get_supabase_client()`

The good news is that the backend already uses direct PostgreSQL in the search service, so you already have a working pattern to copy.

### 3. Add Production Environment Variables For Better Auth And API Separation

The frontend currently reads:

- `APP_URL`
- `API_URL`

The client-side API helpers also read:

- `VITE_API_URL`

Important detail:

`VITE_API_URL` is a Vite build-time variable. It must exist when the frontend image is built, not only when the container starts.

For production, use:

- `APP_URL=https://example.com`
- `API_URL=http://backend:8000` for internal SSR server-to-server calls inside Docker
- `VITE_API_URL=https://api.example.com` for browser-side API calls

### 4. Add A Backend Dockerfile

The frontend already has a Dockerfile. The backend does not.

Add one before deployment.

Example:

```dockerfile
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl build-essential \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir uv

WORKDIR /app

COPY backend/pyproject.toml backend/uv.lock /app/backend/
RUN cd /app/backend && uv sync --frozen

COPY . /app

ENV PATH="/app/backend/.venv/bin:$PATH"
ENV PYTHONPATH=/app

EXPOSE 8000

CMD ["uv", "run", "--directory", "backend", "uvicorn", "backend.app:app", "--host", "0.0.0.0", "--port", "8000", "--app-dir", ".."]
```

Use the same image for the worker and override the command in Docker Compose.

### 5. Update The Frontend Dockerfile For Build-Time Environment Variables

The current frontend Dockerfile builds the app, but it does not explicitly expose build arguments for public Vite variables.

Before production, update it so variables like `VITE_API_URL` and `VITE_SCANBOT_LICENSE_KEY` can be injected at image build time.

Conceptually, you want the build stage to include something like:

```dockerfile
ARG VITE_API_URL
ARG VITE_SCANBOT_LICENSE_KEY

ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SCANBOT_LICENSE_KEY=$VITE_SCANBOT_LICENSE_KEY
```

Without this, the browser bundle may still point to local-development defaults.

### 6. Add A Root Docker Compose File

This repository does not currently include a production `docker-compose.yml` or `compose.yaml` at the root.

You should add one.

Example starter file:

```yaml
services:
  caddy:
    image: caddy:2.10-alpine
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    depends_on:
      - frontend
      - backend
    volumes:
      - ./deploy/Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config

  frontend:
    build:
      context: ./frontend
      args:
        VITE_API_URL: ${VITE_API_URL}
        VITE_SCANBOT_LICENSE_KEY: ${VITE_SCANBOT_LICENSE_KEY:-}
    restart: unless-stopped
    expose:
      - "3000"
    env_file:
      - .env.production
    environment:
      NODE_ENV: production
      PORT: 3000

  backend:
    build:
      context: .
      dockerfile: backend/Dockerfile
    restart: unless-stopped
    expose:
      - "8000"
    env_file:
      - .env.production
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    healthcheck:
      test:
        [
          "CMD-SHELL",
          "wget -qO- http://127.0.0.1:8000/health >/dev/null || exit 1",
        ]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 15s

  worker:
    build:
      context: .
      dockerfile: backend/Dockerfile
    restart: unless-stopped
    command:
      [
        "uv",
        "run",
        "--directory",
        "backend",
        "arq",
        "backend.worker.WorkerSettings",
      ]
    env_file:
      - .env.production
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy

  postgres:
    image: pgvector/pgvector:pg16
    restart: unless-stopped
    env_file:
      - .env.production
    environment:
      POSTGRES_DB: ${POSTGRES_DB}
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 20s

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    command: ["redis-server", "--appendonly", "yes"]
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s

volumes:
  caddy_data:
  caddy_config:
  postgres_data:
  redis_data:
```

### 7. Add A Caddyfile

Create `deploy/Caddyfile`.

Example:

```caddy
example.com {
    encode gzip zstd
    reverse_proxy frontend:3000
}

api.example.com {
    encode gzip zstd
    reverse_proxy backend:8000
}
```

Why Caddy is a good choice here:

- it automatically provisions HTTPS certificates
- it automatically renews them
- it automatically redirects HTTP to HTTPS
- it is simpler than manually managing Nginx certificates

For automatic HTTPS to work, make sure:

- your DNS records already point to the server
- ports `80` and `443` are open to the public
- Caddy can write to its persistent data volume

### 8. Add A Production Environment File Template

Create `.env.production` on the server. Do not commit the real one to Git.

Example:

```env
COMPOSE_PROJECT_NAME=dochub

# Public URLs
APP_URL=https://example.com
API_URL=http://backend:8000
VITE_API_URL=https://api.example.com
BETTER_AUTH_URL=https://example.com

# Better Auth
BETTER_AUTH_SECRET=replace_me

# App mode
APP_ENV=production
APP_DEBUG=false
APP_VERSION=0.1.0
CORS_ORIGINS=https://example.com,https://www.example.com

# Postgres
POSTGRES_DB=dochub
POSTGRES_USER=dochub
POSTGRES_PASSWORD=replace_me
DATABASE_URL=postgresql://dochub:replace_me@postgres:5432/dochub
DIRECT_URL=postgresql://dochub:replace_me@postgres:5432/dochub

# Redis
REDIS_URL=redis://redis:6379/0

# Tigris
TIGRIS_ACCESS_KEY_ID=replace_me
TIGRIS_SECRET_ACCESS_KEY=replace_me
TIGRIS_ENDPOINT_URL=https://fly.storage.tigris.dev
TIGRIS_BUCKET_NAME=docorganizer-docs

# OpenAI
OPENAI_API_KEY=replace_me
OPENAI_CHAT_MODEL=gpt-4o-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-large
OPENAI_EMBEDDING_DIMENSIONS=1536

# Optional public build-time values
VITE_SCANBOT_LICENSE_KEY=

# Optional login providers
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Important:

- `API_URL` is for server-side code inside the frontend container
- `VITE_API_URL` is for browser-side code and must be available during frontend image build
- `DIRECT_URL` is used by Prisma config for migrations

### 9. Test The Docker Setup Locally Before Touching Hetzner

Do a local dry run first. This saves a lot of server debugging later.

Recommended local checks:

```bash
docker compose --env-file .env.production config
docker compose --env-file .env.production up -d postgres redis
docker compose --env-file .env.production run --rm frontend npx prisma migrate deploy
docker compose --env-file .env.production exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backend/migrations/001_ingestion_pipeline.sql
docker compose --env-file .env.production exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backend/migrations/002_search_function.sql
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production logs -f
```

Only move to the server once this works locally.

## Phase 2: Create And Prepare The Hetzner Server

### 1. Create The Server In Hetzner Cloud

Recommended settings:

- Region: choose the one closest to your main users
- OS: Ubuntu 24.04 LTS
- Type: `CX22` or `CX32`
- Authentication: SSH key, not password
- Backups: enable Hetzner backups if budget allows

### 2. Configure The Hetzner Firewall

Allow inbound traffic only for:

- `22` from your IP or a restricted IP range
- `80` from anywhere
- `443` from anywhere

Do not expose these ports publicly:

- `5432` PostgreSQL
- `6379` Redis
- internal app ports like `3000` and `8000`

### 3. Create DNS Records

At your DNS provider, add:

- `A` record for `example.com` -> your server IP
- `A` record for `api.example.com` -> your server IP
- optionally `A` record for `www.example.com` -> your server IP

Wait for DNS to propagate before expecting HTTPS to work.

### 4. SSH Into The Server

Example:

```bash
ssh root@YOUR_SERVER_IP
```

### 5. Install Basic Packages And Docker

Run:

```bash
apt update && apt upgrade -y
apt install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sh
systemctl enable docker
systemctl start docker
```

### 6. Create A Dedicated Deploy User

Do not keep deploying as `root` if you can avoid it.

Run:

```bash
adduser deploy
usermod -aG sudo,docker deploy
mkdir -p /opt/dochub
chown -R deploy:deploy /opt/dochub
```

Then copy your SSH public key into that user.

Example from your local machine:

```bash
ssh-copy-id deploy@YOUR_SERVER_IP
```

After that, test login as the deploy user:

```bash
ssh deploy@YOUR_SERVER_IP
```

Only after key-based login works should you consider tightening SSH settings further.

## Phase 3: Put The App On The Server

### 1. Clone The Repository

SSH in as the deploy user and run:

```bash
cd /opt/dochub
git clone https://github.com/Ghack929309/dochub.git app
cd app
```

If the repository is private, use a deploy key or an access token.

### 2. Create The Production Environment File

On the server:

```bash
cd /opt/dochub/app
nano .env.production
chmod 600 .env.production
```

Paste the values you prepared earlier.

### 3. Make Sure The Deploy Files Exist

Before the first deployment, the repository should contain:

- `backend/Dockerfile`
- `docker-compose.yml` or `compose.yaml`
- `deploy/Caddyfile`

If they do not exist yet, add them locally, commit them, and push them before continuing.

## Phase 4: First Deployment

### 1. Start Infrastructure Services First

Run:

```bash
docker compose --env-file .env.production up -d postgres redis
```

This gives PostgreSQL and Redis time to initialize before the app starts.

### 2. Run Prisma Migrations

The frontend uses Prisma and its config reads `DIRECT_URL`.

Run:

```bash
docker compose --env-file .env.production run --rm frontend npx prisma migrate deploy
```

If Better Auth uses Prisma tables in the same schema, this step should create those too, as long as you already added them to your Prisma schema and migrations.

### 3. Run Backend SQL Migrations

The backend also has SQL migration files that must be applied.

Run:

```bash
docker compose --env-file .env.production exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backend/migrations/001_ingestion_pipeline.sql
docker compose --env-file .env.production exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backend/migrations/002_search_function.sql
```

If a migration has already been applied, `psql` may report an error depending on how the SQL is written. For a clean production process, make sure your SQL files are idempotent or maintain a migration history.

### 4. Start The Full Stack

Run:

```bash
docker compose --env-file .env.production up -d --build
```

### 5. Watch Logs

Run:

```bash
docker compose --env-file .env.production logs -f
```

Look for:

- frontend server started successfully
- backend server started successfully
- worker connected to Redis
- Caddy obtained certificates
- PostgreSQL accepted connections

## Phase 5: Verify The Deployment

Check these in order.

### Browser checks

- `https://example.com` loads
- `https://api.example.com/health` returns `{"status":"ok"...}`
- HTTPS certificate is valid
- login page loads
- Better Auth callbacks work

### Functional checks

- user can sign in
- protected routes load
- document list loads
- upload flow can request a presigned URL
- file upload reaches Tigris
- confirm-upload creates a document record
- ARQ worker picks up the ingestion job
- search works

### Container checks

```bash
docker compose ps
docker compose logs backend --tail 100
docker compose logs worker --tail 100
docker compose logs caddy --tail 100
```

## Backups

Do not skip backups.

The most important thing to back up is PostgreSQL.

### Recommended minimum backup setup

- enable Hetzner server backups or snapshots
- run a nightly PostgreSQL dump
- store dumps outside the running containers
- ideally also copy dumps off the server

### Manual backup command

From `/opt/dochub/app`:

```bash
mkdir -p /opt/dochub/backups
docker compose --env-file .env.production exec -T postgres pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > /opt/dochub/backups/dochub-$(date +%F-%H%M).sql.gz
```

### Manual restore command

```bash
gunzip -c /opt/dochub/backups/dochub-YYYY-MM-DD-HHMM.sql.gz | docker compose --env-file .env.production exec -T postgres psql -U "$POSTGRES_USER" "$POSTGRES_DB"
```

### Optional improvement

Push backups to another location such as:

- a second storage provider
- another server
- a secure object-storage bucket

Never rely on a single VPS disk as your only copy of production data.

## Basic Security Checklist

Before going live, confirm all of these are true:

- SSH login uses keys, not passwords
- PostgreSQL is not exposed publicly
- Redis is not exposed publicly
- only ports `80`, `443`, and controlled `22` are open
- `.env.production` exists only on the server and is not committed to Git
- Better Auth secret is strong and unique
- Tigris and OpenAI keys are not logged or printed in production
- TLS is working on both domains
- the server receives OS security updates regularly

## Operations After Launch

Once production is live, your regular maintenance loop should be simple.

### Common commands

Restart everything:

```bash
docker compose --env-file .env.production restart
```

Rebuild and redeploy:

```bash
docker compose --env-file .env.production up -d --build
```

See all logs:

```bash
docker compose --env-file .env.production logs -f
```

See one service:

```bash
docker compose --env-file .env.production logs -f backend
```

Check resolved configuration:

```bash
docker compose --env-file .env.production config
```

Open a shell in the backend container:

```bash
docker compose --env-file .env.production exec backend sh
```

Open a PostgreSQL shell:

```bash
docker compose --env-file .env.production exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

## Troubleshooting

### The site does not get HTTPS certificates

Check:

- DNS points to the correct server IP
- ports `80` and `443` are open in the Hetzner firewall
- Caddy container is running
- Caddy data volume is writable

### The frontend loads but API calls fail

Check:

- `VITE_API_URL` points to `https://api.example.com`
- browser console for CORS errors
- backend CORS origins include your frontend domain
- `api.example.com/health` works directly

### Prisma migrations fail

Check:

- `DIRECT_URL` is present in `.env.production`
- Prisma schema includes the latest migration files
- PostgreSQL is healthy before the migration command runs

### Worker is not processing jobs

Check:

- Redis is healthy
- worker container is running
- backend can connect to Redis
- logs from `worker` and `backend`

### Upload succeeds but ingestion fails

Check:

- Tigris credentials
- OpenAI API key
- backend worker logs
- object key exists in Tigris

### Search fails

Check:

- pgvector extension exists
- backend SQL migrations have been applied
- PostgreSQL connection string is correct
- embeddings are being stored successfully

## CI/CD Setup

The simplest production CI/CD for this stack is:

1. Push code to `main`
2. GitHub Actions runs tests
3. GitHub Actions SSHes into Hetzner
4. The server pulls the latest code
5. The server runs migrations
6. The server rebuilds and restarts containers

This is not the most advanced pipeline, but it is a good fit for a small team and much easier to understand than a full image-registry promotion pipeline.

### What You Need For CI/CD

Create these GitHub repository secrets:

- `HETZNER_HOST`
- `HETZNER_USER`
- `HETZNER_PORT`
- `HETZNER_SSH_KEY`

Recommended values:

- `HETZNER_HOST`: your server IP or hostname
- `HETZNER_USER`: `deploy`
- `HETZNER_PORT`: `22`
- `HETZNER_SSH_KEY`: private key contents for deployment

### Create A Dedicated Deploy Key

On your local machine:

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f github-actions-hetzner
```

Then:

- append the public key to `/home/deploy/.ssh/authorized_keys` on the server
- store the private key content in GitHub secret `HETZNER_SSH_KEY`

### Example GitHub Actions Workflow

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Hetzner

on:
  push:
    branches:
      - main
  workflow_dispatch:

jobs:
  deploy:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
          cache-dependency-path: frontend/package-lock.json

      - name: Install frontend dependencies
        working-directory: frontend
        run: npm ci

      - name: Typecheck frontend
        working-directory: frontend
        run: npm run typecheck

      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: "3.11"

      - name: Setup uv
        uses: astral-sh/setup-uv@v4

      - name: Install backend dependencies
        working-directory: backend
        run: uv sync --all-extras

      - name: Run backend tests
        working-directory: backend
        run: uv run pytest tests/ -v

      - name: Deploy over SSH
        uses: appleboy/ssh-action@v1.2.0
        with:
          host: ${{ secrets.HETZNER_HOST }}
          username: ${{ secrets.HETZNER_USER }}
          key: ${{ secrets.HETZNER_SSH_KEY }}
          port: ${{ secrets.HETZNER_PORT }}
          script: |
            set -e
            cd /opt/dochub/app
            git pull --ff-only
            docker compose --env-file .env.production up -d postgres redis
            docker compose --env-file .env.production run --rm frontend npx prisma migrate deploy
            docker compose --env-file .env.production exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backend/migrations/001_ingestion_pipeline.sql
            docker compose --env-file .env.production exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backend/migrations/002_search_function.sql
            docker compose --env-file .env.production up -d --build
            docker image prune -f
```

### Important CI/CD Notes

- This workflow assumes the server already has the repository cloned in `/opt/dochub/app`
- If the repository is private, the server must have a deploy key or token so `git pull` works
- If you do not want Git access on the server, use a container registry or an SCP-based deploy instead
- `prisma migrate deploy` should run before the new app version starts serving traffic if the release depends on new tables or columns

### Recommended CI/CD Improvement Later

Once the first deployment is stable, consider moving to this model:

- GitHub Actions builds frontend and backend images
- images are pushed to GHCR
- the Hetzner server runs `docker compose pull && docker compose up -d`

That model is more robust, but it is not the easiest starting point for a non-DevOps workflow.

## Final Go-Live Checklist

Before announcing the app publicly, verify all of these:

- Better Auth migration is complete
- Supabase dependencies are removed from runtime paths
- frontend, backend, worker, postgres, redis, and caddy all run in Docker Compose
- DNS is correct for frontend and API domains
- HTTPS works on both domains
- database migrations run cleanly
- uploads reach Tigris
- worker processes ingestion jobs successfully
- search works with live data
- backups exist and restore has been tested at least once
- GitHub Actions deployment works from `main`

## Suggested Next Steps

After this document is in place, the best order of execution is:

1. Finish the Better Auth and direct-Postgres migration in the codebase.
2. Add the backend Dockerfile, root compose file, and Caddyfile.
3. Do a full local Docker dry run.
4. Provision the Hetzner server.
5. Do the first manual deployment.
6. Only after the manual deployment is stable, turn on GitHub Actions auto-deploy.
