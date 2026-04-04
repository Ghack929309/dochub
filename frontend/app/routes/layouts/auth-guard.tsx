import { Outlet, redirect, data } from "react-router";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/auth-guard";

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw redirect("/auth/login", { headers });
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  return { user, accessToken: session?.access_token ?? null };
}

export default function AuthGuardLayout({ loaderData }: Route.ComponentProps) {
  const { user, accessToken } = loaderData;
  return <Outlet context={{ user, accessToken }} />;
}
