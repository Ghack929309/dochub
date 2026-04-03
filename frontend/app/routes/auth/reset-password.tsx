import { useState } from "react";
import { useNavigate } from "react-router";
import { Icon } from "~/components/Icon";
import { supabase } from "~/services/supabase";

export function meta() {
  return [{ title: "Reset Password - DocOrganizer" }];
}

export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async () => {
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });
      if (updateError) {
        setError(updateError.message);
      } else {
        setSuccess(true);
        setTimeout(() => navigate("/documents", { replace: true }), 2000);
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
        <div className="flex flex-col items-center gap-1">
          <h1 className="text-xl font-semibold text-text-primary">
            Set New Password
          </h1>
          <p className="text-sm text-text-secondary">
            Enter your new password below
          </p>
        </div>

        {/* Form Fields */}
        <div className="flex flex-col gap-3.5">
          <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
            <Icon name="lock" size={20} color="#475569" />
            <input
              type="password"
              placeholder="New Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
            />
          </div>
          <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
            <Icon name="lock" size={20} color="#475569" />
            <input
              type="password"
              placeholder="Confirm Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
            />
          </div>
        </div>

        {/* Error/Success Display */}
        {error && (
          <div className="rounded-lg bg-red-500/10 border border-red-500/20 px-4 py-3">
            <span className="text-sm text-red-400">{error}</span>
          </div>
        )}
        {success && (
          <div className="rounded-lg bg-accent/10 border border-accent/20 px-4 py-3">
            <span className="text-sm text-accent-light">
              Password updated! Redirecting...
            </span>
          </div>
        )}

        {/* Submit Button */}
        <button
          onClick={handleSubmit}
          disabled={loading || success}
          className="flex items-center justify-center h-[52px] rounded-xl bg-accent shadow-lg shadow-accent/20 disabled:opacity-50"
        >
          <span className="text-base font-semibold text-white">
            {loading ? "Updating..." : "Update Password"}
          </span>
        </button>
      </div>
    </div>
  );
}
