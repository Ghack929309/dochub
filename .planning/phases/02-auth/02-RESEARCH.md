# Phase 02: Auth — Research

**Completed:** 2026-04-03
**Discovery Level:** 1 (Quick Verification)

---

## Frontend: @supabase/supabase-js

**Package:** `@supabase/supabase-js`

### Client Init

```ts
import { createClient } from "@supabase/supabase-js";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
```

Session persisted to `localStorage` by default (`persistSession: true`). Auto-refreshes tokens.

### Auth API Surface

| Method                                                       | Use                                                                                                                              |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `supabase.auth.signUp({ email, password })`                  | Creates user. Returns `{ data: { user, session }, error }`. Session is null if "Confirm Email" is enabled in Supabase Dashboard. |
| `supabase.auth.signInWithPassword({ email, password })`      | Standard login. Returns `{ data: { user, session }, error }`.                                                                    |
| `supabase.auth.signInWithOAuth({ provider: 'google' })`      | Redirects to Google. Supports PKCE. Returns `{ data: { url }, error }`.                                                          |
| `supabase.auth.signOut()`                                    | Clears localStorage, fires SIGNED_OUT event.                                                                                     |
| `supabase.auth.resetPasswordForEmail(email, { redirectTo })` | Sends password reset email. `redirectTo` is the URL the user lands on after clicking the link.                                   |
| `supabase.auth.updateUser({ password })`                     | Sets new password. Use after PASSWORD_RECOVERY event.                                                                            |
| `supabase.auth.getSession()`                                 | Returns current session from localStorage (no network call).                                                                     |
| `supabase.auth.getUser()`                                    | Validates JWT against Supabase Auth server (network call, authoritative).                                                        |
| `supabase.auth.verifyOtp({ email, token, type: 'email' })`   | Verify email with OTP code.                                                                                                      |

### Auth State Events

```ts
supabase.auth.onAuthStateChange((event, session) => { ... });
```

Events: `INITIAL_SESSION`, `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`, `USER_UPDATED`, `PASSWORD_RECOVERY`

- `INITIAL_SESSION` fires on page load with existing session or null
- `PASSWORD_RECOVERY` fires when user arrives via reset link — use this to show the "set new password" form

### SSR Package

`@supabase/ssr` exists for server-side rendering. **Not needed** — this app uses client-side auth with Supabase JS managing tokens in localStorage. React Router loaders can use `getSession()` but auth is client-side.

---

## Backend: supabase-py JWT Verification

**Package:** `supabase` (already installed, v2.28.3)

### Two Verification Methods

1. **`supabase.auth.get_user(jwt)`** — Validates JWT by calling Supabase Auth server (network roundtrip every request). Authoritative but slower.

2. **`supabase.auth.get_claims(jwt)`** — Verifies JWT signature against JWKS endpoint (`/.well-known/jwks.json`). JWKS is cached by Supabase Edge for ~10 minutes. **Faster, preferred for middleware.**

**Recommended approach:** Use `get_user(jwt)` for now (simpler, authoritative). Switch to `get_claims` optimization later if latency matters.

### JWT Structure

```
header.payload.signature
```

Payload claims:

- `sub` — User ID (UUID)
- `role` — `"authenticated"` for logged-in users
- `exp` — Expiration timestamp
- `iss` — `https://<project>.supabase.co/auth/v1`

### Admin Client (for server-side operations)

```python
from supabase import create_client
from supabase.lib.client_options import ClientOptions

admin = create_client(
    url, service_role_key,
    options=ClientOptions(auto_refresh_token=False, persist_session=False)
)
```

### FastAPI Dependency Pattern

```python
from fastapi import Depends, HTTPException, Request

async def get_current_user(request: Request):
    auth_header = request.headers.get("authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing token")
    token = auth_header.split(" ", 1)[1]
    response = supabase.auth.get_user(token)
    if response.user is None:
        raise HTTPException(status_code=401, detail="Invalid token")
    return response.user
```

---

## OAuth Flow (Google / Apple)

1. Frontend calls `supabase.auth.signInWithOAuth({ provider: 'google' })`
2. Supabase redirects user to Google consent screen (PKCE flow)
3. Google redirects back to Supabase, Supabase redirects to app's `redirectTo` URL
4. App receives session via URL hash params — Supabase JS client picks it up automatically
5. `onAuthStateChange` fires `SIGNED_IN` event

**Callback handling:** When Supabase redirects back, the URL contains `#access_token=...&refresh_token=...`. The Supabase JS client detects these on any page load and establishes the session. A dedicated `/auth/callback` route provides a clean landing point.

**Dashboard setup (user action):** Enable Google and Apple providers in Supabase Dashboard → Authentication → Providers. Requires OAuth client IDs/secrets from Google Cloud Console and Apple Developer Portal.

---

## Password Reset Flow

1. User clicks "Forgot password?" → frontend calls `resetPasswordForEmail(email, { redirectTo: '/auth/reset-password' })`
2. Supabase sends email with magic link
3. User clicks link → lands on `/auth/reset-password` with hash params
4. Supabase JS client detects params, fires `PASSWORD_RECOVERY` event
5. Frontend shows new password form
6. User submits → `updateUser({ password: newPassword })`

---

## Email Verification

- Enable "Confirm email" in Supabase Dashboard → Authentication → Settings
- On `signUp()`, Supabase sends verification email automatically
- `signUp()` returns `user` with `email_confirmed_at: null`
- After clicking verification link, `email_confirmed_at` populates
- Frontend should show "Check your email" message after signup when session is null

---

## Key Pitfalls

1. **Don't use jsonwebtoken** on frontend — it's CommonJS and doesn't tree-shake well with Vite
2. **Don't roll custom JWT verification** — use Supabase client methods
3. **PKCE flow handling** — The Supabase JS client handles token exchange automatically; don't manually parse URL params
4. **Service role key** — NEVER expose in frontend; only use on backend with `auto_refresh_token=False, persist_session=False`
5. **Email rate limits** — Supabase free tier limits to 4 emails/hour for auth emails (signup, reset, etc.)
