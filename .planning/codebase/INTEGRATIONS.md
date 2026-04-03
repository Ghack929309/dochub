# External Integrations

**Analysis Date:** 2026-04-03

## APIs & External Services

**Implemented external services:**

- Google Fonts - the only first-party external network dependency found in application code
  - Usage: preconnect and stylesheet links in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx)
  - Endpoints: `https://fonts.googleapis.com` and `https://fonts.gstatic.com`
  - Auth: none

**Application APIs:**

- Not detected. There is no frontend `fetch()` usage, no API client library, and no backend HTTP server implementation in first-party code under [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app) or [/Users/jonathancalixte/Desktop/collab/document-organizer/backend](/Users/jonathancalixte/Desktop/collab/document-organizer/backend)

**Implied but not implemented:**

- OAuth/auth flows are hinted by the design artifact [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/design.pen](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/design.pen), which contains auth-related labels, but there is no matching runtime code, SDK, or provider configuration in frontend, backend, desktop, or mobile source files

## Data Storage

**Databases:**

- None implemented
  - No ORM, no SQL client, no NoSQL client, and no connection string handling in first-party code
  - Backend dependency metadata in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml) does not declare any database driver

**File Storage:**

- Local static assets only
  - Frontend favicon exists at [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/public/favicon.ico](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/public/favicon.ico)
  - No S3, Cloudinary, Firebase Storage, Supabase Storage, or local upload flow is implemented

**Caching:**

- None detected

## Authentication & Identity

**Auth Provider:**

- None implemented
  - No Auth0, Clerk, Firebase Auth, Supabase Auth, OAuth client, session store, or JWT handling found in first-party source files
  - No auth middleware or user model exists in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py)

## Monitoring & Observability

**Error Tracking:**

- None detected
  - No Sentry, Bugsnag, Rollbar, Datadog, or similar package is declared in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json) or [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml)

**Logs:**

- Minimal local logging only
  - Backend prints to stdout in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py)
  - Frontend error boundary exposes stack traces only in development via `import.meta.env.DEV` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx)

## CI/CD & Deployment

**Hosting:**

- Frontend is containerizable for generic Node hosting through [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile)
- The scaffold README at [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/README.md](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/README.md) mentions platforms such as AWS ECS, Google Cloud Run, Azure Container Apps, Fly.io, Railway, and DigitalOcean App Platform, but those are documentation examples rather than implemented deployment integrations

**CI Pipeline:**

- None detected in the scanned folders. No GitHub Actions, CircleCI, or other CI configuration was found as part of this tech-focused review of backend, frontend, desktop, and mobile

## Environment Configuration

**Required env vars:**

- None required by current first-party application code
- Frontend only consumes the built-in Vite dev flag `import.meta.env.DEV` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx)
- No custom secrets, tokens, API base URLs, or database DSNs are referenced in first-party source

**Secrets location:**

- Not implemented
  - No `.env` files were detected at the repository root during this scan
  - No secret-management integration is configured in source files

## Webhooks & Callbacks

**Incoming:**

- None implemented
  - No webhook endpoints, action handlers, or server routes exist in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend](/Users/jonathancalixte/Desktop/collab/document-organizer/backend)

**Outgoing:**

- None implemented
  - No HTTP client calls, webhook emitters, or third-party callback registrations were found in first-party source files

## Folder-Specific Integration State

**Frontend:**

- Has one external asset integration: Google Fonts in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx)
- Has no backend API integration, no auth integration, and no persistence integration

**Backend:**

- Has no external service integration, no database integration, and no API surface beyond a local print statement in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py)
- Uses locked Python dependencies in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/uv.lock](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/uv.lock), but those are package sources rather than runtime integrations

**Desktop:**

- Directory exists at [/Users/jonathancalixte/Desktop/collab/document-organizer/desktop](/Users/jonathancalixte/Desktop/collab/document-organizer/desktop) with no first-party files; no desktop runtime or native integrations are implemented

**Mobile:**

- Directory exists at [/Users/jonathancalixte/Desktop/collab/document-organizer/mobile](/Users/jonathancalixte/Desktop/collab/document-organizer/mobile) with no first-party files; no mobile runtime or device integrations are implemented

---

_Integration audit: 2026-04-03_
