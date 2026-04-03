# Plan 02-03 Summary: Auth UI Wiring + Route Protection

**Status:** Complete
**Completed:** 2026-04-03

## What Was Built

### Task 1: Wired login.tsx with Supabase Auth

- Rewrote `frontend/app/routes/auth/login.tsx` with full Supabase integration
- Controlled inputs: email, password, name (signup), loading, error, message state
- Signup: `supabase.auth.signUp()` with `full_name` metadata, "Check your email" on success
- Login: `supabase.auth.signInWithPassword()`, navigates to `/documents` on success
- Google OAuth: `supabase.auth.signInWithOAuth({ provider: 'google' })`
- Apple OAuth: replaced Microsoft button with Apple per D-05
- Forgot password: `supabase.auth.resetPasswordForEmail()` with email validation
- Error/message display with styled alert boxes, loading states on all buttons

### Task 2: Callback, Reset-Password Routes + Route Protection

- Created `frontend/app/routes/auth/callback.tsx` — OAuth redirect handler with spinner, redirects to `/documents` on session
- Created `frontend/app/routes/auth/reset-password.tsx` — new password form with validation (min 8 chars, match confirmation), calls `supabase.auth.updateUser()`
- Created `frontend/app/services/auth-guard-layout.tsx` — thin layout wrapper rendering `AuthGuard`
- Updated `frontend/app/routes.ts` — added `layout()` import, wrapped all platform routes in `auth-guard-layout.tsx`, added callback + reset-password routes
- Updated `frontend/app/routes/site/home.tsx` — redirects authenticated users to `/documents`

### Task 3: Human Verification Checkpoint

- Approved by user

### Fix: Renamed SUPABASE_ANON_KEY → SUPABASE_PUBLISHABLE_KEY

- Updated `frontend/app/services/supabase.ts`, `frontend/.env.example`, `backend/config.py`, `backend/.env.example`

## Files Created/Modified

- `frontend/app/routes/auth/login.tsx` (modified — full Supabase wiring)
- `frontend/app/routes/auth/callback.tsx` (new)
- `frontend/app/routes/auth/reset-password.tsx` (new)
- `frontend/app/services/auth-guard-layout.tsx` (new)
- `frontend/app/routes.ts` (modified — layout + new routes)
- `frontend/app/routes/site/home.tsx` (modified — auth redirect)
- `frontend/app/services/supabase.ts` (modified — publishable key rename)
- `frontend/.env.example` (modified — publishable key rename)
- `backend/config.py` (modified — publishable key rename)
- `backend/.env.example` (modified — publishable key rename)

## Key Patterns

- All auth flows go through `@supabase/supabase-js` client — no custom auth logic
- Route protection via React Router 7 `layout()` with `AuthGuard` component
- OAuth redirectTo uses `window.location.origin + '/auth/callback'`
- Password reset redirectTo uses `window.location.origin + '/auth/reset-password'`

## Verification

- TypeScript compiles clean (`npx tsc --noEmit`)
- Human verified and approved checkpoint
