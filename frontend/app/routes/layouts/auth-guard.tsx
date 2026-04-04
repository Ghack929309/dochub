import { Outlet, redirect } from "react-router";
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

  return Response.json(
    { user, accessToken: session?.access_token ?? null },
    { headers },
  );
}

export default function AuthGuardLayout({
  loaderData,
}: Route.ComponentProps) {
  return <Outlet context={loaderData} />;
}
