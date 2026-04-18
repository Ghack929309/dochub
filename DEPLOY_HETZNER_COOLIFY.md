# DocHub: Deploy on Hetzner with Coolify + Self-Hosted Supabase

This guide walks you through deploying the full DocHub stack on a Hetzner Cloud server using Coolify as the deployment platform, with Supabase self-hosted on the same server.

Because you are keeping Supabase (not migrating to Better Auth), the existing auth code in the frontend and backend works as-is once the self-hosted Supabase URL and keys replace the cloud ones.

---

## Architecture Overview

```
Internet
   │
   ▼
Hetzner Server (Ubuntu 22.04 / 24.04 LTS)
├── Coolify (reverse proxy + deployment UI)
│   ├── Supabase stack (self-hosted)
│   │   ├── PostgreSQL 15 (pgvector required)
│   │   ├── GoTrue (auth service)
│   │   ├── PostgREST (database API)
│   │   ├── Kong (API gateway)
│   │   ├── Supabase Studio (dashboard)
│   │   └── Realtime, Storage, Meta, Imgproxy
│   ├── Frontend (React Router SSR on Node)
│   ├── Backend (FastAPI / Uvicorn)
│   └── Worker (PGMQ background worker, same image as backend)
│
├── External: Tigris (object storage for document files)
└── External: OpenAI (embeddings, classification, chat)
```

**Domain layout:**

| Service             | Domain                             |
| ------------------- | ---------------------------------- |
| Frontend            | `https://app.example.com`          |
| Backend API         | `https://api.example.com`          |
| Supabase Studio     | `https://supabase.example.com`     |
| Supabase API (Kong) | `https://supabase-api.example.com` |

---

## Pre-Deployment Code Fixes (Do These First)

**These changes are required. The app will not work in production without them.**

### Fix 1: Add CORS Middleware to Backend

The backend defines `cors_origins` in config but never applies it. Without this, all browser API calls from the frontend domain to the API domain will be blocked.

Open `backend/app.py` and add CORS middleware:

```python
from fastapi.middleware.cors import CORSMiddleware
from backend.config import get_settings

settings = get_settings()

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins.split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

Make sure this is added **before** route registration. The `cors_origins` field already exists in `backend/config.py`.

### Fix 2: Create Backend Dockerfile

The backend has no Dockerfile. Create `backend/Dockerfile`:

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

The same image is used for the PGMQ worker — only the CMD changes in deployment.

### Fix 3: Fix Frontend Dockerfile Build Args

The current frontend `Dockerfile` does not accept `VITE_API_URL` at build time. Vite bakes this value into the browser bundle when `npm run build` runs. If it is not set then, the browser falls back to `/api`, which is only valid in local development.

Update the build stage in `frontend/Dockerfile`:

```dockerfile
FROM node:20-alpine AS build-env

# Accept build-time variables
ARG VITE_API_URL
ARG VITE_SCANBOT_LICENSE_KEY

# Make them available during npm run build
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SCANBOT_LICENSE_KEY=$VITE_SCANBOT_LICENSE_KEY

COPY . /app/
COPY --from=development-dependencies-env /app/node_modules /app/node_modules
WORKDIR /app
RUN npm run build
```

Also expose PORT at the end of the file:

```dockerfile
FROM node:20-alpine
COPY ./package.json package-lock.json /app/
COPY --from=production-dependencies-env /app/node_modules /app/node_modules
COPY --from=build-env /app/build /app/build
WORKDIR /app
EXPOSE 3000
ENV PORT=3000
CMD ["npm", "run", "start"]
```

### Fix 4: Remove Hardcoded ngrok Host from vite.config.ts

`frontend/vite.config.ts` has a hardcoded ngrok tunnel in the `allowedHosts` list. This is not a production blocker but should be cleaned up before pushing:

```ts
// Remove or keep only what you use in development
allowedHosts: ["localhost"],
```

### Summary of Required Changes

| File                  | Change                                | Impact if Skipped                                 |
| --------------------- | ------------------------------------- | ------------------------------------------------- |
| `backend/app.py`      | Add CORSMiddleware                    | All browser → API calls fail (CORS error)         |
| `backend/Dockerfile`  | Create file                           | Backend cannot be containerized                   |
| `frontend/Dockerfile` | Add `ARG VITE_API_URL` to build stage | Browser always calls `/api` instead of API domain |

Commit and push these changes to your repository before continuing.

---

## Phase 1: Provision the Hetzner Server

### 1.1 Create the Server

In [Hetzner Cloud Console](https://console.hetzner.cloud):

- **Region:** Choose closest to your users
- **OS:** Ubuntu 22.04 or 24.04 LTS
- **Type:** `CX32` minimum (Supabase is resource-hungry; `CX22` will struggle under load)
- **Authentication:** SSH key only — never password
- **Backups:** Enable Hetzner backups

Minimum recommendation:

| Server Type | vCPU | RAM   | Notes                      |
| ----------- | ---- | ----- | -------------------------- |
| CX32        | 4    | 8 GB  | Minimum for Supabase + app |
| CX42        | 8    | 16 GB | Comfortable for production |

### 1.2 Configure Hetzner Firewall

Allow inbound traffic only for:

| Port | Source         | Purpose                                                        |
| ---- | -------------- | -------------------------------------------------------------- |
| 22   | Your IP only   | SSH                                                            |
| 80   | Anywhere       | HTTP (redirected to HTTPS by Coolify/Caddy)                    |
| 443  | Anywhere       | HTTPS                                                          |
| 8000 | Nowhere public | Coolify management port (accessed via tunnel or restricted IP) |

Block all others. PostgreSQL (5432) and internal app ports must not be public.

### 1.3 Create DNS Records

At your DNS provider, add A records pointing to your server IP:

```
app.example.com         → <server-ip>
api.example.com         → <server-ip>
supabase.example.com    → <server-ip>
supabase-api.example.com → <server-ip>
```

Wait for propagation before expecting HTTPS to work.

---

## Phase 2: Install Coolify

### 2.1 SSH Into the Server

```bash
ssh root@<server-ip>
```

### 2.2 Install Coolify

```bash
curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash
```

This installs Docker, Docker Compose, and Coolify, then starts it on port 8000.

### 2.3 Access Coolify UI

Open a tunnel or access via IP:

```
http://<server-ip>:8000
```

Complete the initial setup wizard:

- Create admin account
- Register the server (localhost) as the deployment target

After initial setup, configure your domain so Coolify gets HTTPS:

- In Coolify Settings → General: set your instance URL to `https://coolify.example.com` (or manage it via restricted IP if you prefer not to expose the UI publicly)

---

## Phase 3: Deploy Self-Hosted Supabase via Coolify

Coolify includes a Supabase template in its Services marketplace.

### 3.1 Deploy Supabase Service

1. In Coolify, go to **Services → New Service**
2. Find **Supabase** in the template list
3. Click Deploy

Coolify will prompt for configuration values. Fill these in:

| Variable                   | Value                                            |
| -------------------------- | ------------------------------------------------ |
| `POSTGRES_PASSWORD`        | Strong random password (`openssl rand -hex 32`)  |
| `JWT_SECRET`               | Random 32+ char string (`openssl rand -hex 32`)  |
| `ANON_KEY`                 | Generated JWT — see below                        |
| `SERVICE_ROLE_KEY`         | Generated JWT — see below                        |
| `DASHBOARD_USERNAME`       | Your Supabase Studio login                       |
| `DASHBOARD_PASSWORD`       | Strong password for Supabase Studio              |
| `SITE_URL`                 | `https://app.example.com`                        |
| `ADDITIONAL_REDIRECT_URLS` | `https://app.example.com/auth/callback`          |
| `SMTP_*`                   | Your SMTP provider credentials (for auth emails) |

**Generating ANON_KEY and SERVICE_ROLE_KEY:**

You need to sign JWTs using `JWT_SECRET`. Use this approach locally or in any JWT tool:

```bash
# Install jwt-cli or use Node.js
node -e "
const jwt = require('jsonwebtoken');
const secret = 'YOUR_JWT_SECRET_HERE';

const anon = jwt.sign({ role: 'anon', iss: 'supabase' }, secret, { expiresIn: '10y' });
const service = jwt.sign({ role: 'service_role', iss: 'supabase' }, secret, { expiresIn: '10y' });

console.log('ANON_KEY:', anon);
console.log('SERVICE_ROLE_KEY:', service);
"
```

Or use Supabase's official tool: https://supabase.com/docs/guides/self-hosting/docker#generate-api-keys

### 3.2 Set Domain for Supabase Services

In Coolify, after deploying Supabase, configure the exposed services:

- **Supabase Studio:** `https://supabase.example.com`
- **Supabase API (Kong):** `https://supabase-api.example.com`

Coolify will handle SSL termination via Let's Encrypt automatically.

### 3.3 Enable pgvector on the Database

After Supabase is running, connect to the PostgreSQL container and enable the extension:

```bash
# From Coolify UI: go to Supabase service → Terminal on postgres container
# Or SSH into server and exec:
docker exec -it <supabase-postgres-container> psql -U postgres -d postgres

-- Inside psql:
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
\q
```

**This is required before running any migrations.** The backend search service depends on both extensions.

### 3.4 Configure OAuth Providers in Supabase Studio

Go to `https://supabase.example.com` → Authentication → Providers.

For **Google OAuth:**

1. Enable Google provider
2. Paste your Google OAuth Client ID and Secret
3. In Google Cloud Console, add authorized redirect URI: `https://supabase-api.example.com/auth/v1/callback`

For **Apple OAuth:**

1. Enable Apple provider
2. Paste Apple credentials
3. Add redirect URI: `https://supabase-api.example.com/auth/v1/callback`

Set Site URL to `https://app.example.com` and add `https://app.example.com/auth/callback` to the redirect allowlist.

### 3.5 Configure SMTP in Supabase Studio

Go to Authentication → SMTP Settings and configure your email provider. Without SMTP, email confirmation and password reset links will not be delivered.

Recommended providers: Resend, Postmark, SendGrid, AWS SES.

---

## Phase 4: Run Database Migrations

The database has two sets of migrations that must both be applied in order:

1. **Prisma migrations** — create the base tables (documents, document_chunks, ingestion_jobs, etc.)
2. **Backend SQL migrations** — add search columns, indexes, pg_trgm, analytics tables, and functions

### 4.1 Get Your Database Connection String

From Supabase Studio → Settings → Database, copy:

- **Connection string (pooled):** for `DATABASE_URL` (used by Prisma and the app)
- **Connection string (direct):** for `DIRECT_URL` (used by Prisma migrations and backend SQL)

Format:

```
postgresql://postgres:<password>@supabase-api.example.com:5432/postgres
```

If Supabase is on the same Docker network as your services, use the internal hostname instead.

### 4.2 Run Prisma Migrations

From your local machine with the repo cloned:

```bash
cd frontend
DATABASE_URL="postgresql://postgres:<pw>@supabase-api.example.com:5432/postgres?pgbouncer=true" \
DIRECT_URL="postgresql://postgres:<pw>@supabase-api.example.com:5432/postgres" \
npx prisma migrate deploy
```

Or on the server (if you have Node.js installed):

```bash
cd /path/to/app/frontend
DATABASE_URL="..." DIRECT_URL="..." npx prisma migrate deploy
```

### 4.3 Run Backend SQL Migrations

The safest approach is to run them via psql against the Supabase PostgreSQL:

```bash
# Use the DIRECT_URL (not pooled) for migrations
export DIRECT_URL="postgresql://postgres:<pw>@supabase-api.example.com:5432/postgres"

psql "$DIRECT_URL" -f backend/migrations/001_ingestion_pipeline.sql
psql "$DIRECT_URL" -f backend/migrations/002_search_function.sql
psql "$DIRECT_URL" -f backend/migrations/003_search_performance.sql
psql "$DIRECT_URL" -f backend/migrations/004_search_tags_trgm_analytics.sql

# Also run 005 if it exists — it is idempotent and safe to run anytime
psql "$DIRECT_URL" -f backend/migrations/005_fix_all.sql
```

Run these in order. Each file depends on objects created by the previous one.

**Alternatively** from the Supabase Studio SQL editor: paste and run each migration file directly.

### 4.4 Verify Migrations

In the Supabase Studio SQL editor, run:

```sql
-- Should return: documents, document_chunks, ingestion_jobs, user_usage, search_analytics
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

-- Should include vector and pg_trgm
SELECT extname FROM pg_extension;

-- Should show the search_vector column
SELECT column_name FROM information_schema.columns
WHERE table_name = 'documents' AND column_name = 'search_vector';
```

---

## Phase 5: Deploy the Backend

### 5.1 Create a New Application in Coolify

1. Go to **Applications → New Application**
2. Select **GitHub** as the source (connect your GitHub account if not already done)
3. Select your repository and branch (`main`)
4. Set **Dockerfile location:** `backend/Dockerfile`
5. Set **Build context:** `/` (repository root — the Dockerfile copies from root)

### 5.2 Set Environment Variables

In the Coolify application settings for the backend, add all environment variables:

```env
# App
APP_ENV=production
APP_DEBUG=false
APP_VERSION=0.1.0

# CORS — must include your frontend domain
CORS_ORIGINS=https://app.example.com

# Supabase (self-hosted)
SUPABASE_URL=https://supabase-api.example.com
SUPABASE_PUBLISHABLE_KEY=<anon-key>
SUPABASE_SECRET_KEY=<service-role-key>

# Database
DATABASE_URL=postgresql://postgres:<pw>@<supabase-postgres-internal>:5432/postgres

# Tigris
TIGRIS_ACCESS_KEY_ID=<your-key>
TIGRIS_SECRET_ACCESS_KEY=<your-secret>
TIGRIS_ENDPOINT_URL=https://fly.storage.tigris.dev
TIGRIS_BUCKET_NAME=<your-bucket>

# OpenAI
OPENAI_API_KEY=<your-key>
OPENAI_CHAT_MODEL=gpt-4o-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-large
OPENAI_EMBEDDING_DIMENSIONS=1536
```

### 5.3 Configure Domain

Set the backend domain to `https://api.example.com`. Coolify handles HTTPS automatically.

### 5.4 Set Port

Set the exposed port to `8000`.

### 5.5 Health Check

Add a health check path: `/health` (the backend has this route).

### 5.6 Deploy

Click Deploy. Coolify will:

1. Clone the repository
2. Build the Docker image using `backend/Dockerfile`
3. Start the container
4. Configure the reverse proxy

---

## Phase 6: Deploy the Worker

The PGMQ worker uses the **same Docker image** as the backend but with a different command.

### 6.1 Create Another Application

1. Go to **Applications → New Application**
2. Same repository and branch
3. Same Dockerfile: `backend/Dockerfile`
4. Same build context: `/`

### 6.2 Override the Start Command

In Coolify application settings, override the CMD:

```
uv run --directory backend python -m backend.worker
```

### 6.3 Set Environment Variables

Use the **same environment variables as the backend** — the worker needs the same database, Tigris, and OpenAI credentials.

### 6.4 No Domain Needed

The worker does not serve HTTP traffic. Do not configure a domain for it.

### 6.5 Deploy

Deploy the worker. Watch its logs to confirm it connects to the PGMQ queues and is ready to pick up jobs.

---

## Phase 7: Deploy the Frontend

### 7.1 Create a New Application in Coolify

1. Go to **Applications → New Application**
2. Select your GitHub repository and branch
3. Set **Dockerfile location:** `frontend/Dockerfile`
4. Set **Build context:** `frontend/` (the frontend Dockerfile expects to be built from the frontend directory)

### 7.2 Set Build Arguments (Critical)

In Coolify, in the application settings under **Build Arguments**, add:

```
VITE_API_URL=https://api.example.com
VITE_SCANBOT_LICENSE_KEY=<your-key-or-leave-empty>
```

**This is different from runtime environment variables.** Build arguments are injected during `docker build` (at image build time) and get baked into the JavaScript bundle. Runtime environment variables are injected when the container starts.

If you put `VITE_API_URL` in the wrong place (environment variables instead of build arguments), the browser bundle will default to `/api` and all API calls will fail.

### 7.3 Set Runtime Environment Variables

```env
# App URLs
APP_URL=https://app.example.com
API_URL=https://api.example.com

# Supabase (self-hosted)
SUPABASE_URL=https://supabase-api.example.com
SUPABASE_PUBLISHABLE_KEY=<anon-key>
SUPABASE_SECRET_KEY=<service-role-key>

# Database (for Prisma in SSR loaders)
DATABASE_URL=postgresql://postgres:<pw>@<supabase-postgres-internal>:5432/postgres?pgbouncer=true
DIRECT_URL=postgresql://postgres:<pw>@<supabase-postgres-internal>:5432/postgres

# App mode
NODE_ENV=production
PORT=3000
```

### 7.4 Configure Domain

Set domain to `https://app.example.com`. Coolify handles HTTPS.

### 7.5 Set Port

Set exposed port to `3000`.

### 7.6 Deploy

Click Deploy. After deployment, the frontend SSR server starts. Coolify routes HTTPS traffic to it.

---

## Phase 8: Post-Deployment Verification

Work through these checks in order.

### Infrastructure checks

```bash
# SSH into server
# Verify all containers are running
docker ps

# Check logs for each service
docker logs <backend-container-id> --tail 50
docker logs <worker-container-id> --tail 50
docker logs <frontend-container-id> --tail 50
```

### HTTP checks

| URL                                  | Expected Response         |
| ------------------------------------ | ------------------------- |
| `https://api.example.com/health`     | `{"status":"ok", ...}`    |
| `https://app.example.com`            | Landing page loads        |
| `https://app.example.com/auth/login` | Login form renders        |
| `https://supabase.example.com`       | Supabase Studio dashboard |

### Functional checks

1. **Sign up** with a new email address
2. Check the Supabase Studio (Authentication → Users) to confirm the user was created
3. Check your email for the confirmation link (requires SMTP)
4. **Log in** with that account
5. Navigate to `/documents` — list should load (empty is fine)
6. **Upload a document** — the presigned URL request should succeed and the file should appear in Tigris
7. **Check the worker logs** — after upload confirmation, you should see the ingestion job start (FETCH → EXTRACT → CLASSIFY → EMBED stages)
8. Once processing completes, the document status should change to READY
9. **Search** for content from that document — results should appear

### CORS verification

Open browser DevTools → Network tab. Make an API call (loading documents). Confirm:

- No CORS errors in the console
- `Access-Control-Allow-Origin: https://app.example.com` header is in the response

---

## Phase 9: CI/CD with Coolify

Coolify supports webhook-based auto-deploy on push.

### 9.1 Enable Auto-Deploy

In each Coolify application:

1. Go to **Deployments → Settings**
2. Enable **Auto Deploy on Git Push**
3. Copy the **Webhook URL**

### 9.2 Add Webhook to GitHub

In your GitHub repository:

1. Go to **Settings → Webhooks → Add webhook**
2. Paste the Coolify webhook URL
3. Set content type to `application/json`
4. Trigger on `push` events to your branch
5. Save

Now every push to `main` will trigger a rebuild and redeploy in Coolify.

### 9.3 Database Migration on Deploy

**Coolify does not automatically run migrations.** You must handle this manually or via a pre-deploy hook.

**Safe approach:** Run migrations manually before each deployment that includes schema changes:

```bash
# From local machine
cd frontend
DIRECT_URL="..." npx prisma migrate deploy

# Backend SQL migrations (only when files change)
psql "$DIRECT_URL" -f backend/migrations/<new-file>.sql
```

**Automated approach (optional):** Add a migration step to a GitHub Actions workflow that runs before Coolify deploys. In GitHub Actions:

```yaml
- name: Run Prisma migrations
  working-directory: frontend
  run: npx prisma migrate deploy
  env:
    DIRECT_URL: ${{ secrets.DIRECT_URL }}
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
```

---

## Secrets Reference

Prepare these before starting deployment.

### Generate Strong Secrets

```bash
openssl rand -hex 32   # For JWT_SECRET, POSTGRES_PASSWORD, BETTER_AUTH_SECRET
```

### Complete Environment Variable List

**Backend + Worker:**

| Variable                   | Source               | Notes                              |
| -------------------------- | -------------------- | ---------------------------------- |
| `APP_ENV`                  | You                  | `production`                       |
| `APP_DEBUG`                | You                  | `false`                            |
| `APP_VERSION`              | You                  | e.g. `0.1.0`                       |
| `CORS_ORIGINS`             | You                  | `https://app.example.com`          |
| `SUPABASE_URL`             | Supabase self-hosted | `https://supabase-api.example.com` |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase             | Anon JWT                           |
| `SUPABASE_SECRET_KEY`      | Supabase             | Service role JWT                   |
| `DATABASE_URL`             | Supabase             | PostgreSQL connection string       |

| `TIGRIS_ACCESS_KEY_ID` | Tigris dashboard | |
| `TIGRIS_SECRET_ACCESS_KEY` | Tigris dashboard | |
| `TIGRIS_ENDPOINT_URL` | Tigris | `https://fly.storage.tigris.dev` |
| `TIGRIS_BUCKET_NAME` | Tigris | Your bucket name |
| `OPENAI_API_KEY` | OpenAI | |
| `OPENAI_CHAT_MODEL` | You | `gpt-4o-mini` |
| `OPENAI_EMBEDDING_MODEL` | You | `text-embedding-3-large` |
| `OPENAI_EMBEDDING_DIMENSIONS` | You | `1536` |

**Frontend (runtime env vars):**

| Variable                   | Value                              |
| -------------------------- | ---------------------------------- |
| `APP_URL`                  | `https://app.example.com`          |
| `API_URL`                  | `https://api.example.com`          |
| `SUPABASE_URL`             | `https://supabase-api.example.com` |
| `SUPABASE_PUBLISHABLE_KEY` | Anon JWT                           |
| `SUPABASE_SECRET_KEY`      | Service role JWT                   |
| `DATABASE_URL`             | PostgreSQL URL (pooled)            |
| `DIRECT_URL`               | PostgreSQL URL (direct)            |
| `NODE_ENV`                 | `production`                       |
| `PORT`                     | `3000`                             |

**Frontend (build arguments — not env vars):**

| Argument                   | Value                     |
| -------------------------- | ------------------------- |
| `VITE_API_URL`             | `https://api.example.com` |
| `VITE_SCANBOT_LICENSE_KEY` | Your key or empty string  |

---

## Known Issues and Potential Problems

These are real issues in the current codebase that will cause problems in production. Each one is documented here so you know what to expect.

### Issue 1: Backend Has No CORS Middleware (Critical)

**What happens:** Every API call from the frontend browser (running on `app.example.com`) to the backend (`api.example.com`) will fail with a CORS error. The page loads but nothing works.

**Root cause:** `backend/app.py` does not register `CORSMiddleware`. The `cors_origins` setting exists in `backend/config.py` but is never used.

**Fix:** Apply Fix 1 from the pre-deployment section above.

### Issue 2: Frontend Dockerfile Ignores VITE_API_URL (Critical)

**What happens:** All browser-side API calls go to `/api` instead of `https://api.example.com`. The browser tries to call `https://app.example.com/api/documents` — which returns a 404.

**Root cause:** The Dockerfile does not declare `ARG VITE_API_URL` in the build stage, so the env var set in Coolify is not visible when Vite bundles the code.

**Fix:** Apply Fix 3 from the pre-deployment section above.

### Issue 3: Backend Dockerfile Does Not Exist

**What happens:** Coolify cannot build the backend container.

**Fix:** Apply Fix 2 from the pre-deployment section above.

### Issue 4: Database Migration Order Is Important

**What happens:** If you run backend SQL migrations before Prisma migrations, the SQL files may fail because the base tables don't exist yet.

**Required order:**

1. `npx prisma migrate deploy` (creates all base tables)
2. `backend/migrations/001_ingestion_pipeline.sql`
3. `backend/migrations/002_search_function.sql`
4. `backend/migrations/003_search_performance.sql`
5. `backend/migrations/004_search_tags_trgm_analytics.sql`
6. `backend/migrations/005_fix_all.sql` (if it exists — idempotent, safe to run last)

**Symptom if missed:** Backend search returns 500 errors; ingestion jobs fail at EMBED or PERSIST stage.

### Issue 5: pgvector and pg_trgm Must Be Enabled First

**What happens:** Migration `001_ingestion_pipeline.sql` creates a column of type `vector(1536)`. If the `vector` extension is not enabled first, the migration fails.

**Fix:** Connect to the PostgreSQL container and run:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

Before running any migrations. Supabase self-hosted ships with pgvector support in `pgvector/pgvector` images, but you must enable the extension in the database.

### Issue 6: Supabase JWT Secret Must Match the Keys You Generate

**What happens:** The backend validates incoming JWTs using the JWKS endpoint at `{SUPABASE_URL}/auth/v1/.well-known/jwks.json`. If the JWT secret used to generate ANON_KEY and SERVICE_ROLE_KEY does not match what Supabase's GoTrue is using, all authentication will fail with 401 errors.

**Fix:** Use the same `JWT_SECRET` value when generating ANON_KEY/SERVICE_ROLE_KEY and when configuring Supabase. Do not change the JWT secret after setup — it invalidates all existing sessions.

### Issue 7: Worker Shares Nothing with the Web Process

**What happens:** The PGMQ worker runs ingestion tasks (FETCH → EXTRACT → CLASSIFY → EMBED → PERSIST) independently from the backend API. If the worker container is not running, new documents will stay in `QUEUED` status forever and never become `READY`.

**Symptom:** User uploads a document, waits on the processing page, document never completes.

**Fix:** Make sure the worker application is deployed and running in Coolify. Check its logs regularly. It should print messages like `Starting job ingest_document for document_id=...`.

### Issue 8: The Frontend SSR Server Makes Server-to-Server Calls to the Backend

**What happens:** When a user loads a React Router page, the SSR server (running in the frontend container) calls the backend API to fetch data before rendering HTML. If the frontend container cannot reach the backend container, pages render empty or error.

**What this means for your configuration:**

- In Coolify, both frontend and backend containers run on the same Docker network by default.
- `API_URL` in the frontend runtime env vars should be the **internal** URL of the backend container if both are on the same Coolify project (e.g., `http://backend-container-name:8000`).
- However, if they are in different Coolify projects or on different servers, use the public URL `https://api.example.com`.
- The frontend SSR code reads from `process.env.API_URL` (not VITE). Keep `API_URL` as the server-to-server URL.

### Issue 9: Docling Downloads ML Models on First Run

**What happens:** The `docling` Python library downloads large machine learning models on first document ingestion. On a fresh container start, the first ingestion job will take significantly longer (several minutes) while the model downloads.

**How to handle:**

- The first job after a fresh deploy will be slow — this is expected.
- Subsequent jobs use cached models in the container's filesystem.
- If the worker container restarts frequently, you lose the model cache each time.
- For production: configure Coolify to use a persistent volume for the worker container mounted at `/root/.cache` (or wherever docling stores its cache).

### Issue 10: OAuth Redirect URLs Must Be Configured Everywhere

For Google and Apple OAuth to work in production, you must update redirect URLs in three places:

1. **Supabase Studio:** Authentication → URL Configuration → Redirect URLs
   - Add: `https://app.example.com/auth/callback`

2. **Google Cloud Console:** APIs & Services → Credentials → OAuth 2.0 Client
   - Add authorized redirect URI: `https://supabase-api.example.com/auth/v1/callback`

3. **Apple Developer Console:**
   - Add redirect URI: `https://supabase-api.example.com/auth/v1/callback`

If any of these do not match, OAuth login will fail with a redirect_uri_mismatch error.

### Issue 11: Email Auth Requires SMTP Configuration

**What happens:** Without SMTP configured in Supabase, signup confirmation emails and password reset links are never sent. Users who sign up with email/password cannot confirm their account.

**Fix:** Configure SMTP in Supabase Studio → Authentication → SMTP Settings before accepting real users.

To test during development, Supabase Studio has an email log under Authentication → Logs that shows emails that would have been sent.

---

## Backups

### PostgreSQL Backup

From the server:

```bash
# Find the Supabase postgres container name
docker ps --format "{{.Names}}" | grep postgres

# Run a backup
docker exec <supabase-postgres-container> pg_dump -U postgres postgres | gzip > /backups/dochub-$(date +%F-%H%M).sql.gz
```

### Restore

```bash
gunzip -c /backups/dochub-<date>.sql.gz | docker exec -i <supabase-postgres-container> psql -U postgres postgres
```

Enable Hetzner server snapshots as a secondary backup mechanism.

---

## Final Go-Live Checklist

- [ ] All three pre-deployment code fixes applied and pushed
- [ ] Hetzner server created with correct firewall rules
- [ ] DNS records created and propagated
- [ ] Coolify installed and accessible
- [ ] Supabase self-hosted deployed and healthy
- [ ] pgvector and pg_trgm extensions enabled
- [ ] ANON_KEY and SERVICE_ROLE_KEY generated correctly using the JWT_SECRET
- [ ] Prisma migrations applied
- [ ] Backend SQL migrations applied (001 through 004, plus 005 if present)
- [ ] Migration verification queries return expected results
- [ ] PGMQ extension enabled (included in Supabase)
- [ ] Backend deployed with correct environment variables and CORS_ORIGINS set
- [ ] Worker deployed with same environment variables, different CMD
- [ ] Frontend deployed with correct runtime env vars AND build arguments (VITE_API_URL)
- [ ] SMTP configured in Supabase Studio
- [ ] OAuth redirect URLs configured in Supabase, Google, and Apple
- [ ] Site URL and redirect allowlist set in Supabase Studio
- [ ] HTTPS working on all domains
- [ ] `/health` endpoint returns `{"status":"ok"}`
- [ ] New user signup works (email delivered)
- [ ] Login works
- [ ] Document upload succeeds (file appears in Tigris)
- [ ] Worker processes document (status reaches READY)
- [ ] Search returns results
- [ ] PostgreSQL backup tested and restorable
