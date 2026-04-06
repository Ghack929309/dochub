import { useState } from "react";
import { useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import { triggerReindex } from "~/services/api";
import type { User } from "@supabase/supabase-js";

export function meta() {
  return [{ title: "Settings - DocOrganizer" }];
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
    <div className="flex items-center gap-3 h-[52px] px-4">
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
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-border" />;
}

export default function Settings() {
  const { user, accessToken } = useOutletContext<{
    user: User;
    accessToken: string | null;
  }>();
  const [isReindexing, setIsReindexing] = useState(false);
  const [reindexMessage, setReindexMessage] = useState<string | null>(null);
  const [reindexError, setReindexError] = useState(false);

  const displayName =
    user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "User";
  const initials = displayName
    .split(" ")
    .map((w: string) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  async function handleReindex() {
    if (!accessToken) {
      setReindexError(true);
      setReindexMessage(
        "You need to sign in again before reprocessing documents.",
      );
      return;
    }

    setIsReindexing(true);
    setReindexError(false);
    setReindexMessage(null);

    try {
      const job = await triggerReindex(accessToken);
      setReindexMessage(
        `Reprocessing started. Job ${job.job_id.slice(0, 8)} is queued.`,
      );
    } catch (error) {
      setReindexError(true);
      setReindexMessage(
        error instanceof Error
          ? error.message
          : "Failed to start reprocessing.",
      );
    } finally {
      setIsReindexing(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between px-5 h-12">
        <span className="text-[22px] font-bold text-text-primary">
          Settings
        </span>
      </div>

      {/* Scroll Content */}
      <div className="overflow-y-auto pb-32 scrollbar-hide">
        <div className="flex flex-col gap-6 px-5 py-4">
          {/* Profile Header */}
          <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-surface to-bg rounded-2xl p-5">
            <div className="flex items-center justify-center w-14 h-14 rounded-full bg-accent">
              <span className="text-xl font-bold text-white">{initials}</span>
            </div>
            <span className="text-lg font-semibold text-text-primary">
              {displayName}
            </span>
            <span className="text-[13px] text-text-secondary">
              {user.email ?? ""}
            </span>
          </div>

          {/* Account */}
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-medium text-text-muted tracking-[1.2px]">
              ACCOUNT
            </span>
            <div className="bg-surface rounded-2xl overflow-hidden">
              <SettingsRow
                icon="user"
                iconColor="#94A3B8"
                label="Edit Profile"
              />
              <Divider />
              <SettingsRow
                icon="bell"
                iconColor="#94A3B8"
                label="Notifications"
              />
              <Divider />
              <div className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center gap-3">
                  <Icon name="hard-drive" size={20} color="#94A3B8" />
                  <span className="flex-1 text-sm font-medium text-text-primary">
                    Storage
                  </span>
                  <span className="text-sm text-text-secondary">
                    1.2 GB / 5 GB
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: "24%" }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Connected Sources */}
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-medium text-text-muted tracking-[1.2px]">
              CONNECTED SOURCES
            </span>
            <div className="bg-surface rounded-2xl overflow-hidden">
              <div className="flex items-center gap-3 h-14 px-4">
                <Icon name="mail" size={20} color="#F87171" />
                <span className="flex-1 text-sm font-medium text-text-primary">
                  Gmail
                </span>
                <span className="text-xs font-medium text-success">
                  Connected
                </span>
                <Icon name="chevron-right" size={18} color="#94A3B8" />
              </div>
              <Divider />
              <div className="flex items-center gap-3 h-14 px-4">
                <Icon name="mail" size={20} color="#60A5FA" />
                <span className="flex-1 text-sm font-medium text-text-primary">
                  Outlook
                </span>
                <span className="text-xs font-medium text-text-secondary">
                  Not connected
                </span>
                <Icon name="chevron-right" size={18} color="#94A3B8" />
              </div>
              <Divider />
              <div className="flex items-center gap-3 h-14 px-4">
                <Icon name="cloud" size={20} color="#60A5FA" />
                <span className="flex-1 text-sm font-medium text-text-primary">
                  Dropbox
                </span>
                <span className="text-xs font-medium text-warning">
                  Reconnect
                </span>
                <Icon name="chevron-right" size={18} color="#94A3B8" />
              </div>
              <Divider />
              <div className="flex items-center gap-3 h-14 px-4">
                <Icon name="cloud" size={20} color="#60A5FA" />
                <span className="flex-1 text-sm font-medium text-text-primary">
                  OneDrive
                </span>
                <span className="text-xs font-medium text-text-secondary">
                  Not connected
                </span>
                <Icon name="chevron-right" size={18} color="#94A3B8" />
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
              <div className="flex items-center gap-3 h-[52px] px-4">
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
                value={isReindexing ? "Starting..." : undefined}
                onClick={handleReindex}
                disabled={isReindexing}
              />
              {reindexMessage && (
                <div
                  className={`px-4 pb-3 text-xs ${
                    reindexError ? "text-danger" : "text-success"
                  }`}
                >
                  {reindexMessage}
                </div>
              )}
              <Divider />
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
          <p className="text-xs text-text-muted text-center">
            DocOrganizer v1.0.0 · Made with ✦ AI
          </p>

          {/* Log Out */}
          <button className="flex items-center justify-center h-[52px] rounded-xl border-[1.5px] border-danger">
            <span className="text-base font-semibold text-danger">Log Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
