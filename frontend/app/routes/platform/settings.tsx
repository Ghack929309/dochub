import { useState, useEffect, useRef } from "react";
import { useOutletContext, Form, Link } from "react-router";
import { Icon } from "~/components/Icon";
import {
  triggerReindex,
  fetchReindexStatus,
  cancelReindexJob,
  fetchUsage,
  type UsageStats,
  type ReindexJobStatusResponse,
} from "~/services/api";
import { formatDateTime } from "~/utils/date";
import type { User } from "@supabase/supabase-js";
import type { Route } from "./+types/settings";
import { authService } from "~/services/auth";

export function meta() {
  return [
    { title: "Settings - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  await authService.requireAuth(request);
  return null;
}

const STORAGE_LIMIT_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

function SettingsRow({
  icon,
  iconColor,
  label,
  value,
  danger,
  onClick,
  disabled,
}: {
  icon: string;
  iconColor: string;
  label: string;
  value?: string;
  danger?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="flex w-full items-center gap-3 h-13 px-4 text-left disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Icon name={icon} size={20} color={iconColor} />
        <span
          className={`flex-1 text-sm font-medium ${
            danger ? "text-danger" : "text-text-primary"
          }`}
        >
          {label}
        </span>
        {value && <span className="text-sm text-text-secondary">{value}</span>}
        <Icon
          name="chevron-right"
          size={18}
          color={danger ? "#F87171" : "#94A3B8"}
        />
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3 h-13 px-4">
      <Icon name={icon} size={20} color={iconColor} />
      <span
        className={`flex-1 text-sm font-medium ${
          danger ? "text-danger" : "text-text-primary"
        }`}
      >
        {label}
      </span>
      {value && <span className="text-sm text-text-secondary">{value}</span>}
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-border" />;
}

function StatPill({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: string;
  icon: string;
  color: string;
}) {
  return (
    <div className="flex-1 flex flex-col items-center gap-1 bg-surface-2 rounded-xl py-3 px-2">
      <Icon name={icon} size={16} color={color} />
      <span className="text-[15px] font-bold text-text-primary">{value}</span>
      <span className="text-[10px] text-text-muted text-center leading-tight">
        {label}
      </span>
    </div>
  );
}

function ReindexProgressPanel({
  job,
  onCancel,
}: {
  job: ReindexJobStatusResponse;
  onCancel: () => void;
}) {
  const total = job.total_docs ?? 0;
  const processed = job.processed_docs ?? 0;
  const pct = total > 0 ? Math.round((processed / total) * 100) : 0;
  const isActive = ["PENDING", "RUNNING"].includes(job.status);
  const isPaused = job.status === "PAUSED";

  const statusColor: Record<string, string> = {
    PENDING: "#94A3B8",
    RUNNING: "#6366F1",
    PAUSED: "#FBBF24",
    CANCELLED: "#F87171",
    COMPLETED: "#34D399",
    FAILED: "#F87171",
  };

  const statusLabel: Record<string, string> = {
    PENDING: "Queued",
    RUNNING: "Running",
    PAUSED: "Paused",
    CANCELLED: "Cancelled",
    COMPLETED: "Completed",
    FAILED: "Failed",
  };

  const color = statusColor[job.status] ?? "#94A3B8";

  return (
    <div
      className="mt-2 rounded-xl p-3 flex flex-col gap-2"
      style={{
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.07)",
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold" style={{ color }}>
          ● {statusLabel[job.status] ?? job.status}
        </span>
        {(isActive || isPaused) && (
          <button
            type="button"
            onClick={onCancel}
            className="text-[11px] font-medium px-2 py-0.5 rounded"
            style={{ color: "#F87171", background: "rgba(248,113,113,0.1)" }}
          >
            Cancel
          </button>
        )}
      </div>

      {/* Progress bar */}
      {total > 0 && (
        <>
          <div
            className="w-full h-1.5 rounded-full overflow-hidden"
            style={{ background: "rgba(255,255,255,0.08)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${pct}%`, background: color }}
            />
          </div>
          <div
            className="flex justify-between text-[11px]"
            style={{ color: "#64748B" }}
          >
            <span>
              {processed} / {total} documents
            </span>
            <span>{pct}%</span>
          </div>
        </>
      )}

      {total === 0 && isActive && (
        <div className="text-[11px]" style={{ color: "#64748B" }}>
          Counting documents…
        </div>
      )}

      {job.status === "FAILED" && job.error_message && (
        <div className="text-[11px] text-danger">{job.error_message}</div>
      )}
    </div>
  );
}

export default function Settings() {
  const { user, accessToken } = useOutletContext<{
    user: User;
    accessToken: string | null;
  }>();

  const [reindexJob, setReindexJob] = useState<ReindexJobStatusResponse | null>(
    null,
  );
  const [reindexError, setReindexError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [usage, setUsage] = useState<UsageStats | null>(null);

  // Poll reindex status on mount and keep polling while active
  useEffect(() => {
    if (!accessToken) return;
    function poll() {
      fetchReindexStatus(accessToken!)
        .then((job) => {
          setReindexJob(job.status === "idle" ? null : job);
        })
        .catch(() => {});
    }
    poll();
    pollRef.current = setInterval(poll, 3000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [accessToken]);

  // Stop polling when job is terminal
  useEffect(() => {
    const terminal = ["COMPLETED", "FAILED", "CANCELLED"];
    if (reindexJob && terminal.includes(reindexJob.status)) {
      if (pollRef.current) clearInterval(pollRef.current);
    }
  }, [reindexJob]);

  const isJobActive =
    reindexJob && ["PENDING", "RUNNING", "PAUSED"].includes(reindexJob.status);

  useEffect(() => {
    if (!accessToken) return;
    fetchUsage(accessToken)
      .then(setUsage)
      .catch(() => {});
  }, [accessToken]);

  const displayName =
    user.user_metadata?.name ?? user.email?.split("@")[0] ?? "User";

  const initials = displayName
    .split(" ")
    .map((w: string) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const avatarUrl: string | undefined =
    user.user_metadata?.avatar_url ?? user.user_metadata?.picture;

  const provider: string =
    user.app_metadata?.provider ?? user.identities?.[0]?.provider ?? "email";

  const providerLabel =
    provider === "google"
      ? "Google"
      : provider === "apple"
        ? "Apple"
        : provider === "github"
          ? "GitHub"
          : "Email";

  const providerIcon =
    provider === "google"
      ? "globe"
      : provider === "apple"
        ? "apple"
        : provider === "github"
          ? "files"
          : "mail";

  const storageUsed = usage?.storage_used ?? 0;
  const storagePct = Math.min((storageUsed / STORAGE_LIMIT_BYTES) * 100, 100);
  const storageColor =
    storagePct > 80 ? "#F87171" : storagePct > 60 ? "#FBBF24" : "#6366F1";

  const memberSince = formatDateTime(user.created_at);
  const lastSignIn = formatDateTime(
    user.last_sign_in_at ?? user.confirmed_at ?? undefined,
  );

  async function handleReindex() {
    if (!accessToken) {
      setReindexError(
        "You need to sign in again before reprocessing documents.",
      );
      return;
    }
    setReindexError(null);
    try {
      await triggerReindex(accessToken);
      // Kick off a fresh poll immediately
      const job = await fetchReindexStatus(accessToken);
      setReindexJob(job.status === "idle" ? null : job);
      // Restart polling
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(() => {
        fetchReindexStatus(accessToken!)
          .then((j) => setReindexJob(j.status === "idle" ? null : j))
          .catch(() => {});
      }, 3000);
    } catch (error) {
      setReindexError(
        error instanceof Error
          ? error.message
          : "Failed to start reprocessing.",
      );
    }
  }

  async function handleCancelReindex() {
    if (!accessToken || !reindexJob?.id) return;
    setReindexError(null);
    // Optimistically show cancellation in progress while the request flies
    setReindexJob((prev) => (prev ? { ...prev, status: "CANCELLED" } : prev));
    try {
      await cancelReindexJob(accessToken, reindexJob.id);
    } catch (error) {
      // Revert optimistic update on failure
      setReindexJob((prev) =>
        prev ? { ...prev, status: reindexJob.status } : prev,
      );
      setReindexError(
        error instanceof Error ? error.message : "Failed to cancel job.",
      );
    }
  }

  return (
    <div className="min-h-screen lg:min-h-0 lg:h-dvh bg-bg flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 lg:px-10 h-12 lg:h-20 lg:max-w-7xl lg:mx-auto lg:w-full lg:border-b lg:border-border/50 shrink-0">
        <span className="text-[22px] lg:text-[26px] font-bold text-text-primary">
          Settings
        </span>
      </div>

      <div className="overflow-y-auto pb-32 lg:pb-10 scrollbar-hide flex-1">
        <div className="flex flex-col gap-6 px-5 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full py-4 lg:py-8 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-6">
          {/* Profile Header */}
          <div className="lg:col-span-2 flex flex-col items-center gap-3 bg-linear-to-b from-surface to-bg rounded-2xl p-5 lg:border lg:border-border/60">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="w-16 h-16 rounded-full object-cover ring-2 ring-accent/30"
              />
            ) : (
              <div className="flex items-center justify-center w-16 h-16 rounded-full bg-accent">
                <span className="text-xl font-bold text-white">{initials}</span>
              </div>
            )}
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-lg font-semibold text-text-primary">
                {displayName}
              </span>
              <span className="text-[13px] text-text-secondary">
                {user.email ?? ""}
              </span>
              <div className="flex items-center gap-1.5 mt-1">
                <Icon name={providerIcon} size={12} color="#94A3B8" />
                <span className="text-[11px] text-text-muted">
                  via {providerLabel}
                </span>
              </div>
            </div>

            {/* Stats row */}
            <div className="flex gap-2 w-full mt-1">
              <StatPill
                label="Documents"
                value={usage ? String(usage.document_count) : "—"}
                icon="files"
                color="#6366F1"
              />
              <StatPill
                label="AI Tokens"
                value={usage ? formatTokens(usage.total_tokens_used) : "—"}
                icon="sparkles"
                color="#A78BFA"
              />
              <StatPill
                label="AI Cost"
                value={usage ? `$${usage.total_cost.toFixed(2)}` : "—"}
                icon="dollar-sign"
                color="#34D399"
              />
            </div>
          </div>

          {/* Account */}
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-medium text-text-muted tracking-[1.2px]">
              ACCOUNT
            </span>
            <div className="bg-surface rounded-2xl overflow-hidden">
              {/* Member since */}
              <div className="flex items-center gap-3 h-13 px-4">
                <Icon name="calendar" size={20} color="#94A3B8" />
                <span className="flex-1 text-sm font-medium text-text-primary">
                  Member since
                </span>
                <span className="text-sm text-text-secondary">
                  {memberSince}
                </span>
              </div>
              <Divider />
              {/* Last sign-in */}
              <div className="flex items-center gap-3 h-13 px-4">
                <Icon name="log-in" size={20} color="#94A3B8" />
                <span className="flex-1 text-sm font-medium text-text-primary">
                  Last sign-in
                </span>
                <span className="text-sm text-text-secondary">
                  {lastSignIn}
                </span>
              </div>
              <Divider />
              {/* Email verified */}
              <div className="flex items-center gap-3 h-13 px-4">
                <Icon name="shield-check" size={20} color="#34D399" />
                <span className="flex-1 text-sm font-medium text-text-primary">
                  Email verified
                </span>
                <span className="text-sm text-success">
                  {user.email_confirmed_at ? "Verified" : "Unverified"}
                </span>
              </div>
              <Divider />
              {/* Storage */}
              <div className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center gap-3">
                  <Icon name="hard-drive" size={20} color="#94A3B8" />
                  <span className="flex-1 text-sm font-medium text-text-primary">
                    Storage
                  </span>
                  <span className="text-sm text-text-secondary">
                    {usage ? `${formatBytes(storageUsed)} / 5 GB` : "— / 5 GB"}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-2 overflow-hidden ml-8">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${storagePct.toFixed(1)}%`,
                      backgroundColor: storageColor,
                    }}
                  />
                </div>
                {storagePct > 80 && (
                  <p className="text-[11px] text-red-400 ml-8">
                    Storage almost full — consider deleting old documents.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Preferences */}
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-medium text-text-muted tracking-[1.2px]">
              PREFERENCES
            </span>
            <div className="bg-surface rounded-2xl overflow-hidden">
              <div className="flex flex-col gap-2.5 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Icon name="moon" size={20} color="#94A3B8" />
                  <span className="flex-1 text-sm font-medium text-text-primary">
                    Appearance
                  </span>
                </div>
                <div className="flex gap-2 ml-8">
                  <span className="px-3 py-1.5 rounded-full bg-accent text-xs font-medium text-white">
                    Dark
                  </span>
                  <span className="px-3 py-1.5 rounded-full bg-surface-2 text-xs font-medium text-text-secondary">
                    Light
                  </span>
                  <span className="px-3 py-1.5 rounded-full bg-surface-2 text-xs font-medium text-text-secondary">
                    System
                  </span>
                </div>
              </div>
              <Divider />
              <SettingsRow
                icon="layout-list"
                iconColor="#94A3B8"
                label="Default View"
                value="List"
              />
              <Divider />
              <div className="flex items-center gap-3 h-13 px-4">
                <Icon name="refresh-cw" size={20} color="#94A3B8" />
                <span className="flex-1 text-sm font-medium text-text-primary">
                  Auto-Sync
                </span>
                <div className="w-11 h-6 rounded-full bg-accent flex items-center px-0.5">
                  <div className="w-5 h-5 rounded-full bg-white ml-auto" />
                </div>
              </div>
            </div>
          </div>

          {/* AI Settings */}
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-medium text-text-muted tracking-[1.2px]">
              AI SETTINGS
            </span>
            <div className="bg-surface rounded-2xl overflow-hidden">
              <SettingsRow
                icon="sparkles"
                iconColor="#A78BFA"
                label="Reprocess All Documents"
                onClick={handleReindex}
                disabled={!!isJobActive}
              />

              {/* Live reindex progress panel */}
              {reindexJob && (
                <div className="px-4 pb-4">
                  <ReindexProgressPanel
                    job={reindexJob}
                    onCancel={handleCancelReindex}
                  />
                </div>
              )}

              {reindexError && (
                <div className="px-4 pb-3 text-xs text-danger">
                  {reindexError}
                </div>
              )}

              <Divider />
              {usage && (
                <>
                  <div className="flex items-center gap-3 h-13 px-4">
                    <Icon name="zap" size={20} color="#FBBF24" />
                    <span className="flex-1 text-sm font-medium text-text-primary">
                      Tokens used
                    </span>
                    <span className="text-sm text-text-secondary">
                      {formatTokens(usage.total_tokens_used)}
                    </span>
                  </div>
                  <Divider />
                  <div className="flex items-center gap-3 h-13 px-4">
                    <Icon name="receipt" size={20} color="#34D399" />
                    <span className="flex-1 text-sm font-medium text-text-primary">
                      Total AI cost
                    </span>
                    <span className="text-sm text-text-secondary">
                      ${usage.total_cost.toFixed(4)}
                    </span>
                  </div>
                  <Divider />
                </>
              )}
              <SettingsRow
                icon="globe"
                iconColor="#94A3B8"
                label="AI Language"
                value="English"
              />
            </div>
          </div>

          {/* Data & Privacy */}
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-medium text-text-muted tracking-[1.2px]">
              DATA & PRIVACY
            </span>
            <div className="bg-surface rounded-2xl overflow-hidden">
              <SettingsRow
                icon="download"
                iconColor="#94A3B8"
                label="Export All Data"
              />
              <Divider />
              <SettingsRow
                icon="trash-2"
                iconColor="#F87171"
                label="Delete Account"
                danger
              />
            </div>
          </div>

          {/* Support */}
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-medium text-text-muted tracking-[1.2px]">
              SUPPORT
            </span>
            <div className="bg-surface rounded-2xl overflow-hidden">
              <SettingsRow
                icon="help-circle"
                iconColor="#94A3B8"
                label="Help Center"
              />
              <Divider />
              <SettingsRow
                icon="message-square"
                iconColor="#94A3B8"
                label="Send Feedback"
              />
              <Divider />
              <SettingsRow
                icon="shield"
                iconColor="#94A3B8"
                label="Privacy Policy"
              />
              <Divider />
              <SettingsRow
                icon="file-text"
                iconColor="#94A3B8"
                label="Terms of Service"
              />
            </div>
          </div>

          {/* Version */}
          <p className="lg:col-span-2 text-xs text-text-muted text-center">
            DocSavvy v1.0.0 · {user.email ?? ""}
          </p>

          {/* Log Out */}
          <Form
            method="post"
            action="/auth/logout"
            className="lg:col-span-2 lg:hidden"
          >
            <button
              type="submit"
              className="flex w-full items-center justify-center h-13 rounded-xl border-[1.5px] border-danger"
            >
              <span className="text-base font-semibold text-danger">
                Log Out
              </span>
            </button>
          </Form>
        </div>
      </div>
    </div>
  );
}
