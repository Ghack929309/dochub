import { Outlet, redirect, data } from "react-router";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/auth-guard";

/**
 * Decode the JWT exp claim locally (no network) and return true if the token
 * expires within `bufferSeconds` from now (default 60 s).
 *
 * @supabase/ssr sets autoRefreshToken:false on the server client, so
 * getSession() never refreshes an expired token automatically. We handle
 * that explicitly here to avoid sending a stale access_token to the browser,
 * which would cause every client-side API call to return 401 after 1 hour.
 */
function isExpiringSoon(accessToken: string, bufferSeconds = 60): boolean {
  try {
    const parts = accessToken.split(".");
    if (parts.length !== 3) return true;
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64").toString("utf8"),
    );
    return (payload.exp - bufferSeconds) * 1000 < Date.now();
  } catch {
    return true; // malformed JWT — treat as expired to force refresh
  }
}

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);

  // Fast path: read session from cookies — no network call.
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    throw redirect("/auth/login", { headers });
  }

  let accessToken = session.access_token;

  // If the token expires within 60 s, proactively refresh it.
  // One network call here prevents the client-side from immediately receiving
  // a near-expired token and hitting 401s on the first API request.
  if (isExpiringSoon(accessToken)) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    if (!refreshed.session) {
      // Refresh token expired or revoked — force re-login.
      throw redirect("/auth/login", { headers });
    }
    accessToken = refreshed.session.access_token;
  }

  // Always include headers: if a refresh happened, Set-Cookie headers are in
  // `headers` and must be forwarded so the browser stores the new tokens.
  return data({ user: session.user, accessToken }, { headers });
}

export default function AuthGuardLayout({ loaderData }: Route.ComponentProps) {
  const { user, accessToken } = loaderData;
  return <Outlet context={{ user, accessToken }} />;
}
