import { useState } from "react";
import { useNavigate } from "react-router";
import { Icon } from "~/components/Icon";
import { supabase } from "~/services/supabase";

export function meta() {
  return [{ title: "Sign In - DocOrganizer" }];
}

export default function Auth() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"login" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const switchTab = (newTab: "login" | "signup") => {
    setTab(newTab);
    setError(null);
    setMessage(null);
  };

  const handleSubmit = async () => {
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      if (tab === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name } },
        });
        if (signUpError) {
          setError(signUpError.message);
        } else if (data.session === null) {
          setMessage("Check your email to verify your account");
        } else {
          navigate("/documents");
        }
      } else {
        const { error: signInError } =
          await supabase.auth.signInWithPassword({ email, password });
        if (signInError) {
          setError(signInError.message);
        } else {
          navigate("/documents");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: "google" | "apple") => {
    setError(null);
    setMessage(null);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin + "/auth/callback" },
    });
    if (oauthError) {
      setError(oauthError.message);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setMessage(null);
    if (!email) {
      setError("Enter your email first");
      return;
    }
    setLoading(true);
    try {
      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/auth/reset-password",
        });
      if (resetError) {
        setError(resetError.message);
      } else {
        setMessage("Password reset link sent to your email");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg flex flex-col">
      {/* Logo Section */}
      <div className="flex flex-col items-center gap-2 px-6 pt-6 pb-8">
        <div className="w-10 h-10 relative">
          <div className="absolute inset-0 bg-gradient-to-br from-accent to-accent-light rounded-lg" />
        </div>
        <span className="text-lg font-semibold text-text-primary">
          DocOrganizer
        </span>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col gap-6 px-6 pb-6">
        {/* Tab Toggle */}
        <div className="flex w-full">
          <button
            onClick={() => switchTab("login")}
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
            onClick={() => switchTab("signup")}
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

        {/* Form Fields */}
        <div className="flex flex-col gap-3.5">
          {tab === "signup" && (
            <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
              <Icon name="user" size={20} color="#475569" />
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
              />
            </div>
          )}
          <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
            <Icon name="mail" size={20} color="#475569" />
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
            />
          </div>
          <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
            <Icon name="lock" size={20} color="#475569" />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
            />
            <Icon name="eye-off" size={20} color="#475569" />
          </div>
        </div>

        {/* Forgot Password */}
        {tab === "login" && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleForgotPassword}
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
          onClick={handleSubmit}
          disabled={loading}
          className="flex items-center justify-center h-[52px] rounded-xl bg-accent shadow-lg shadow-accent/20 disabled:opacity-50"
        >
          <span className="text-base font-semibold text-white">
            {loading ? "Loading..." : "Continue"}
          </span>
        </button>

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
          <button
            onClick={() => handleOAuth("google")}
            disabled={loading}
            className="flex-1 flex items-center justify-center gap-2.5 h-[52px] rounded-xl bg-surface border border-border disabled:opacity-50"
          >
            <span className="text-lg font-bold text-text-primary">G</span>
            <span className="text-sm font-medium text-text-primary">
              Google
            </span>
          </button>
          <button
            onClick={() => handleOAuth("apple")}
            disabled={loading}
            className="flex-1 flex items-center justify-center gap-2.5 h-[52px] rounded-xl bg-surface border border-border disabled:opacity-50"
          >
            <Icon name="apple" size={18} color="#F1F5F9" />
            <span className="text-sm font-medium text-text-primary">
              Apple
            </span>
          </button>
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
