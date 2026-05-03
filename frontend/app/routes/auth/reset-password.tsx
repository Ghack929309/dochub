import { Form, redirect, useActionData, useNavigation } from "react-router";
import { Icon } from "~/components/Icon";
import { createSupabaseClient } from "~/services/supabase.server";
import { resetPasswordSchema } from "~/schemas/auth";
import type { Route } from "./+types/reset-password";

export function meta() {
  return [
    { title: "Reset Password - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export async function action({ request }: Route.ActionArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const formData = await request.formData();
  const raw = Object.fromEntries(formData);
  const parsed = resetPasswordSchema.safeParse(raw);

  if (!parsed.success) {
    const flat = parsed.error.flatten().fieldErrors;
    return Response.json(
      {
        error:
          flat.password?.[0] ?? flat.confirmPassword?.[0] ?? "Invalid input",
      },
      { headers },
    );
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return Response.json({ error: error.message }, { headers });
  }

  throw redirect("/documents", { headers });
}

export default function ResetPassword() {
  const actionData = useActionData() as { error?: string } | undefined;
  const navigation = useNavigation();
  const loading = navigation.state === "submitting";

  const error = actionData?.error ?? null;

  return (
    <div className="min-h-screen bg-bg flex flex-col">
      {/* Logo Section */}
      <div className="flex flex-col items-center gap-2 px-6 pt-6 pb-8">
        <div className="w-10 h-10 relative">
          <div className="absolute inset-0 bg-gradient-to-br from-accent to-accent-light rounded-lg" />
        </div>
        <span className="text-lg font-semibold text-text-primary">
          DocSavvy
        </span>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col gap-6 px-6 pb-6">
        <div className="flex flex-col items-center gap-1">
          <h1 className="text-xl font-semibold text-text-primary">
            Set New Password
          </h1>
          <p className="text-sm text-text-secondary">
            Enter your new password below
          </p>
        </div>

        <Form method="post" className="flex flex-col gap-6">
          {/* Form Fields */}
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
              <Icon name="lock" size={20} color="#475569" />
              <input
                type="password"
                name="password"
                placeholder="New Password"
                className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
              />
            </div>
            <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
              <Icon name="lock" size={20} color="#475569" />
              <input
                type="password"
                name="confirmPassword"
                placeholder="Confirm Password"
                className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
              />
            </div>
          </div>

          {/* Error Display */}
          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/20 px-4 py-3">
              <span className="text-sm text-red-400">{error}</span>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="flex items-center justify-center h-[52px] rounded-xl bg-accent shadow-lg shadow-accent/20 disabled:opacity-50"
          >
            <span className="text-base font-semibold text-white">
              {loading ? "Updating..." : "Update Password"}
            </span>
          </button>
        </Form>
      </div>
    </div>
  );
}
