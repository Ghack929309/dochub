import { data, Outlet, redirect } from "react-router";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/admin-guard";

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw redirect("/auth/login", { headers });
  }

  // app_metadata.is_admin is set server-side by Supabase — users cannot
  // self-elevate. Non-admins are silently redirected to the dashboard.
  if (!user.app_metadata?.is_admin) {
    throw redirect("/dashboard", { headers });
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  return data(
    { user, accessToken: session?.access_token ?? null },
    { headers },
  );
}

export default function AdminGuardLayout({ loaderData }: Route.ComponentProps) {
  return <Outlet context={loaderData} />;
}
