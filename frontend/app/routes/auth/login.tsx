import { useState } from "react";
import {
  data,
  Form,
  redirect,
  useActionData,
  useFetcher,
  useNavigation,
  useSearchParams,
} from "react-router";
import { Icon } from "~/components/Icon";
import { createSupabaseClient } from "~/services/supabase.server";
import { loginSchema, signupSchema } from "~/schemas/auth";
import { env } from "~/utils/env.server";
import type { Route } from "./+types/login";

export function meta() {
  return [
    { title: "Sign In - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    throw redirect("/dashboard", { headers });
  }

  return data(null, { headers });
}

export async function action({ request }: Route.ActionArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "oauth") {
    const provider = formData.get("provider") as "google" | "apple";
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${env.APP_URL}/auth/callback`,
      },
    });

    if (error) {
      return { error: error.message };
    }

    throw redirect(data.url, { headers });
  }

  if (intent === "forgot-password") {
    const email = formData.get("email") as string;
    if (!email) {
      return { error: "Enter your email first" };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${env.APP_URL}/auth/reset-password`,
    });
    if (error) {
      return { error: error.message };
    }
    return {
      message: "Password reset link sent to your email",
    };
  }

  if (intent === "signup") {
    const raw = Object.fromEntries(formData);
    const parsed = signupSchema.safeParse(raw);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      return {
        error:
          flat.name?.[0] ??
          flat.email?.[0] ??
          flat.password?.[0] ??
          "Invalid input",
      };
    }
    const { name, email, password } = parsed.data;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo: `${env.APP_URL}/auth/callback`,
      },
    });
    if (error) {
      return { error: error.message };
    }
    if (data.session === null) {
      return {
        message: "Check your email to verify your account",
      };
    }
    throw redirect("/dashboard", { headers });
  }

  // Default: login
  const raw = Object.fromEntries(formData);
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = parsed.error.flatten().fieldErrors;
    return {
      error: flat.email?.[0] ?? flat.password?.[0] ?? "Invalid input",
    };
  }

  const { email, password } = parsed.data;
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: error.message };
  }

  throw redirect("/dashboard", { headers });
}

export default function Auth() {
  const fetcher = useFetcher<{ error?: string; message?: string }>();
  const actionData = useActionData() as
    | { error?: string; message?: string }
    | undefined;
  const navigation = useNavigation();
  const data = fetcher.data ?? actionData;
  const loading =
    navigation.state === "submitting" || fetcher.state === "submitting";
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") === "login" ? "login" : "signup";
  const [tab, setTab] = useState<"login" | "signup">(initialTab);

  const error = data?.error ?? null;
  const message = data?.message ?? null;

  return (
    <div className="min-h-screen bg-bg flex flex-col lg:flex-row lg:h-dvh lg:overflow-hidden">
      {/* Desktop hero panel */}
      <div className="hidden lg:flex lg:w-1/2 lg:flex-col lg:items-center lg:justify-center lg:gap-4 lg:bg-surface/40 lg:border-r lg:border-border lg:relative lg:overflow-hidden">
        <div className="absolute inset-0 bg-linear-to-br from-accent/15 via-transparent to-accent-light/10 pointer-events-none" />
        <div className="relative flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-2xl bg-linear-to-br from-accent to-accent-light shadow-lg shadow-accent/30 flex items-center justify-center">
            <Icon name="file-text" size={32} color="#FFFFFF" />
          </div>
          <span className="text-3xl font-bold text-text-primary tracking-tight">
            DocSavvy
          </span>
          <span className="text-[15px] text-text-secondary">
            Organize your documents with AI
          </span>
        </div>
      </div>

      {/* Mobile-only Logo Section */}
      <div className="flex flex-col items-center gap-2 px-6 pt-6 pb-8 lg:hidden">
        <div className="w-10 h-10 rounded-lg bg-linear-to-br from-accent to-accent-light flex items-center justify-center">
          <Icon name="file-text" size={20} color="#FFFFFF" />
        </div>
        <span className="text-lg font-semibold text-text-primary">
          DocSavvy
        </span>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col gap-6 px-6 pb-6 lg:max-w-md lg:w-full lg:mx-auto lg:justify-center lg:py-10">
        {/* Tab Toggle */}
        <div className="flex w-full">
          <button
            type="button"
            onClick={() => setTab("login")}
            className="flex-1 flex flex-col items-center gap-2.5 pb-2.5"
          >
            <span
              className={`text-[15px] ${
                tab === "login"
                  ? "font-semibold text-text-primary"
                  : "font-medium text-text-secondary"
              }`}
            >
              Log In
            </span>
            <div
              className={`h-0.5 w-full ${
                tab === "login" ? "bg-accent" : "bg-border"
              }`}
            />
          </button>
          <button
            type="button"
            onClick={() => setTab("signup")}
            className="flex-1 flex flex-col items-center gap-2.5 pb-2.5"
          >
            <span
              className={`text-[15px] ${
                tab === "signup"
                  ? "font-semibold text-text-primary"
                  : "font-medium text-text-secondary"
              }`}
            >
              Sign Up
            </span>
            <div
              className={`h-0.5 w-full ${
                tab === "signup" ? "bg-accent" : "bg-border"
              }`}
            />
          </button>
        </div>

        <fetcher.Form action="" method="post" className="flex flex-col gap-6">
          <input type="hidden" name="intent" value={tab} />

          {/* Form Fields */}
          <div className="flex flex-col gap-3.5">
            {tab === "signup" && (
              <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
                <Icon name="user" size={20} color="#475569" />
                <input
                  type="text"
                  name="name"
                  placeholder="Full Name"
                  className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
                />
              </div>
            )}
            <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
              <Icon name="mail" size={20} color="#475569" />
              <input
                type="email"
                name="email"
                placeholder="Email"
                className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
              />
            </div>
            <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
              <Icon name="lock" size={20} color="#475569" />
              <input
                type="password"
                name="password"
                placeholder="Password"
                className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
              />
              <Icon name="eye-off" size={20} color="#475569" />
            </div>
          </div>

          {/* Forgot Password */}
          {tab === "login" && (
            <div className="flex justify-end">
              <button
                type="submit"
                name="intent"
                value="forgot-password"
                disabled={loading}
                className="text-[13px] font-medium text-accent disabled:opacity-50"
              >
                Forgot password?
              </button>
            </div>
          )}

          {/* Error/Message Display */}
          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/20 px-4 py-3">
              <span className="text-sm text-red-400">{error}</span>
            </div>
          )}
          {message && (
            <div className="rounded-lg bg-accent/10 border border-accent/20 px-4 py-3">
              <span className="text-sm text-accent-light">{message}</span>
            </div>
          )}

          {/* Continue Button */}
          <button
            type="submit"
            disabled={loading}
            className="flex items-center justify-center h-13 rounded-xl bg-accent shadow-lg shadow-accent/20 disabled:opacity-50"
          >
            <span className="text-base font-semibold text-white">
              {loading ? "Loading..." : "Continue"}
            </span>
          </button>
        </fetcher.Form>

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-border" />
          <span className="text-xs font-medium text-text-muted">
            or continue with
          </span>
          <div className="flex-1 h-px bg-border" />
        </div>

        {/* Social Buttons */}
        <div className="flex gap-3">
          <fetcher.Form method="post" className="flex-1">
            <input type="hidden" name="intent" value="oauth" />
            <input type="hidden" name="provider" value="google" />
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2.5 h-13 rounded-xl bg-surface border border-border disabled:opacity-50"
            >
              <span className="text-lg font-bold text-text-primary">G</span>
              <span className="text-sm font-medium text-text-primary">
                Google
              </span>
            </button>
          </fetcher.Form>
          <fetcher.Form method="post" className="flex-1">
            <input type="hidden" name="intent" value="oauth" />
            <input type="hidden" name="provider" value="apple" />
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2.5 h-13 rounded-xl bg-surface border border-border disabled:opacity-50"
            >
              <Icon name="apple" size={18} color="#F1F5F9" />
              <span className="text-sm font-medium text-text-primary">
                Apple
              </span>
            </button>
          </fetcher.Form>
        </div>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Terms */}
        <div className="flex flex-col items-center gap-1">
          <span className="text-xs text-text-muted text-center">
            By continuing, you agree to our
          </span>
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-accent-light">
              Terms of Service
            </span>
            <span className="text-xs text-text-muted">and</span>
            <span className="text-xs font-medium text-accent-light">
              Privacy Policy
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
