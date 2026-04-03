import { useState } from "react";
import { Icon } from "~/components/Icon";

export function meta() {
  return [{ title: "Sign In - DocOrganizer" }];
}

export default function Auth() {
  const [tab, setTab] = useState<"login" | "signup">("signup");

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

        {/* Form Fields */}
        <div className="flex flex-col gap-3.5">
          {tab === "signup" && (
            <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
              <Icon name="user" size={20} color="#475569" />
              <input
                type="text"
                placeholder="Full Name"
                className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
              />
            </div>
          )}
          <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
            <Icon name="mail" size={20} color="#475569" />
            <input
              type="email"
              placeholder="Email"
              className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
            />
          </div>
          <div className="flex items-center gap-3 h-14 rounded-xl bg-surface border border-border px-4">
            <Icon name="lock" size={20} color="#475569" />
            <input
              type="password"
              placeholder="Password"
              className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
            />
            <Icon name="eye-off" size={20} color="#475569" />
          </div>
        </div>

        {/* Forgot Password */}
        {tab === "login" && (
          <div className="flex justify-end">
            <span className="text-[13px] font-medium text-accent">
              Forgot password?
            </span>
          </div>
        )}

        {/* Continue Button */}
        <button className="flex items-center justify-center h-[52px] rounded-xl bg-accent shadow-lg shadow-accent/20">
          <span className="text-base font-semibold text-white">Continue</span>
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
          <button className="flex-1 flex items-center justify-center gap-2.5 h-[52px] rounded-xl bg-surface border border-border">
            <span className="text-lg font-bold text-text-primary">G</span>
            <span className="text-sm font-medium text-text-primary">
              Google
            </span>
          </button>
          <button className="flex-1 flex items-center justify-center gap-2.5 h-[52px] rounded-xl bg-surface border border-border">
            <Icon name="grid-2x2" size={18} color="#F1F5F9" />
            <span className="text-sm font-medium text-text-primary">
              Microsoft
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
