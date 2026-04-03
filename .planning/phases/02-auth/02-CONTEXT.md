# Phase 2: Auth - Context

**Gathered:** 2026-04-03
**Status:** Ready for planning

<domain>
## Phase Boundary

Wire Supabase Auth into both the frontend (React Router 7) and backend (FastAPI). Users can sign up with email/password, sign in with Google or Apple OAuth, persist sessions across refresh/devices, reset passwords, and verify email addresses.

**What is already done (do NOT rebuild):**

- Frontend `auth/login.tsx` — login/signup tab toggle, email + password fields, Google + Microsoft social buttons, "forgot password" link, terms/privacy placeholder
- Backend `config.py` — already has `supabase_url`, `supabase_anon_key`, `supabase_service_role_key` settings
- Backend `supabase>=2.0` — already installed in pyproject.toml
- Frontend routes: all platform routes registered (documents, search, upload, settings, notifications)

**What this phase delivers:**

- Supabase Auth integration for email/password signup + signin
- Google OAuth flow (Supabase handles the redirect)
- Apple OAuth flow (Supabase handles the redirect) — NOTE: login.tsx currently shows "Microsoft" button; change to Apple per roadmap AUTH-02
- Session persistence via Supabase tokens (access + refresh tokens stored in cookies or localStorage)
- Password reset via Supabase Auth (sends email, user clicks link)
- Email verification on signup (Supabase sends verification email)
- Backend auth middleware that validates Supabase JWT on protected endpoints
- Frontend route protection — redirect unauthenticated users to /auth/login

</domain>

<decisions>
## Implementation Decisions

### Auth Provider

- **D-01:** Use Supabase Auth for all authentication — no custom JWT or bcrypt. Supabase handles user management, token issuance, email sending, and OAuth provider integration.

### Frontend Auth Client

- **D-02:** Use `@supabase/supabase-js` on the frontend to call `supabase.auth.signUp()`, `supabase.auth.signInWithPassword()`, `supabase.auth.signInWithOAuth()`, etc. Session is managed by the Supabase JS client's built-in token refresh.

### Backend JWT Verification

- **D-03:** Backend verifies Supabase JWTs on protected routes using `python-jose` or Supabase's own JWT verification. Extract `user_id` from the JWT `sub` claim. Use a FastAPI dependency (`get_current_user`) that reads the `Authorization: Bearer <token>` header.

### Session Persistence

- **D-04:** Frontend stores the Supabase session (access + refresh token) in localStorage (Supabase JS default). The Supabase client auto-refreshes tokens. Session survives browser refresh and works across devices by nature of stored tokens.

### OAuth Providers

- **D-05:** Configure Google OAuth and Apple OAuth in Supabase Dashboard (user does this manually). Frontend calls `supabase.auth.signInWithOAuth({ provider: 'google' })` and `supabase.auth.signInWithOAuth({ provider: 'apple' })`. Update login.tsx: change "Microsoft" button to "Apple".

### Password Reset

- **D-06:** Frontend calls `supabase.auth.resetPasswordForEmail(email)`. Supabase sends the reset email. User clicks the link which redirects to a reset-password page on the frontend. Frontend then calls `supabase.auth.updateUser({ password: newPassword })`.

### Email Verification

- **D-07:** Enable email verification in Supabase Dashboard settings. Supabase sends verification email on signup automatically. Frontend confirms verification status via `user.email_confirmed_at`.

### Route Protection

- **D-08:** Create a frontend auth guard — a layout route or utility that checks `supabase.auth.getSession()`. If no session, redirect to `/auth/login`. Protect all `/platform/*` routes.

### Claude's Discretion

- Whether to use React Router loaders or a React context provider for the auth state
- Whether to add a `/auth/callback` route for OAuth redirect handling
- Whether to add a `/auth/reset-password` route for the reset flow
- Exact Supabase client initialization pattern (singleton, context, or per-request)
- Whether to add signup name field to Supabase user metadata

</decisions>

<specifics>
## Specific Ideas

- The existing login.tsx already has the visual layout — just needs wiring to Supabase Auth APIs
- Backend already has `supabase` in config.py — just needs a `get_supabase_client()` utility and auth middleware
- All platform routes (`/documents`, `/search`, `/upload`, `/settings`, `/notifications`) need auth protection
- The frontend currently uses mock data everywhere — auth should be functional even though document APIs are stubs
- Consider a `/auth/callback` catch route for OAuth redirects from Supabase

</specifics>

<deferred>
## Deferred Ideas

- Apple OAuth provider setup in Supabase Dashboard (requires Apple Developer account — checkpoint for user)
- Google OAuth provider setup in Supabase Dashboard (requires Google Cloud Console — checkpoint for user)

</deferred>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Context

- `.planning/PROJECT.md` — Core value, tech decisions, Supabase as auth+database provider
- `.planning/ROADMAP.md` §Phase 2 — Success criteria (6 items including OAuth, sessions, reset, verification)
- `.planning/REQUIREMENTS.md` — AUTH-01 through AUTH-05

### Existing Code

- `frontend/app/routes/auth/login.tsx` — Existing login/signup UI (158 lines, needs wiring)
- `frontend/app/routes.ts` — Route registry (auth/login, all platform routes)
- `backend/config.py` — Settings with supabase_url, supabase_anon_key, supabase_service_role_key
- `backend/app.py` — FastAPI factory (add auth middleware here)
- `backend/routers/__init__.py` — Router registry (add auth router)

### Research

- `.planning/research/ARCHITECTURE.md` — Session management pattern: httpOnly cookies + Supabase Auth JWT, `requireSession()` pattern, `Authorization: Bearer {JWT}` header
- `.planning/research/STACK.md` — Fixed stack table confirms Supabase Auth

</canonical_refs>

---

_Phase: 02-auth_
_Context gathered: 2026-04-03 from user direction_
