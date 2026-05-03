import { Form, Link, useLocation } from "react-router";
import type { User } from "@supabase/supabase-js";
import { Icon } from "./Icon";

const NAV_ITEMS = [
  { label: "Home", icon: "house", path: "/dashboard" },
  { label: "Documents", icon: "file-text", path: "/documents" },
  { label: "Search", icon: "search", path: "/search" },
  { label: "Activity", icon: "activity", path: "/notifications" },
  { label: "Settings", icon: "settings", path: "/settings" },
];

interface DesktopSidebarProps {
  user: User;
  onUpload: () => void;
}

export function DesktopSidebar({ user, onUpload }: DesktopSidebarProps) {
  const location = useLocation();

  const displayName =
    user.user_metadata?.full_name ??
    user.user_metadata?.name ??
    user.email?.split("@")[0] ??
    "User";

  const initials = (displayName as string)
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const avatarUrl: string | undefined =
    user.user_metadata?.avatar_url ?? user.user_metadata?.picture;

  return (
    <aside className="hidden lg:flex h-dvh w-56 shrink-0 flex-col border-r border-border bg-surface/40 backdrop-blur-sm">
      <Link
        to="/dashboard"
        className="flex items-center gap-2.5 h-16 px-5 shrink-0 border-b border-border/60"
      >
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-linear-to-br from-accent to-accent-light shadow-md shadow-accent/30">
          <Icon name="file-text" size={16} color="#FFFFFF" />
        </div>
        <span className="text-[15px] font-semibold text-text-primary tracking-tight">
          DocSavvy
        </span>
      </Link>

      <nav className="flex-1 overflow-y-auto px-3 py-5">
        <ul className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.path === "/"
                ? location.pathname === "/"
                : location.pathname.startsWith(item.path);

            return (
              <li key={item.path}>
                <Link
                  to={item.path}
                  className={`flex items-center gap-3 h-10 px-3 rounded-lg text-[13px] font-medium transition-colors ${
                    isActive
                      ? "bg-accent/15 text-text-primary"
                      : "text-text-secondary hover:bg-surface hover:text-text-primary"
                  }`}
                >
                  <Icon
                    name={item.icon}
                    size={18}
                    color={isActive ? "#A78BFA" : "#94A3B8"}
                  />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="px-3 pb-3 shrink-0">
        <button
          onClick={onUpload}
          className="flex items-center justify-center gap-2 w-full h-10 rounded-lg bg-accent text-white text-[13px] font-semibold shadow-md shadow-accent/30 hover:bg-accent/90 transition-colors"
        >
          <Icon name="upload" size={16} color="#FFFFFF" />
          Upload Document
        </button>
      </div>

      {/* Admin link — only visible to users with is_admin in app_metadata */}
      {user.app_metadata?.is_admin && (
        <div className="px-3 pb-2 shrink-0">
          <Link
            to="/admin"
            className="flex items-center gap-2.5 h-9 px-3 rounded-lg text-[12px] font-medium text-text-muted hover:text-text-primary hover:bg-surface-2 transition-colors border border-border/50"
          >
            <Icon name="layout-dashboard" size={14} color="#A78BFA" />
            Admin Panel
          </Link>
        </div>
      )}

      <div className="flex items-center gap-3 px-4 py-3 border-t border-border/60 shrink-0">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName as string}
            className="w-9 h-9 rounded-full object-cover ring-1 ring-border shrink-0"
          />
        ) : (
          <div className="flex items-center justify-center w-9 h-9 rounded-full bg-accent shrink-0">
            <span className="text-[13px] font-bold text-white">{initials}</span>
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold text-text-primary truncate">
            {displayName as string}
          </p>
          <p className="text-[11px] text-text-secondary truncate">
            {user.email ?? ""}
          </p>
        </div>
        <Form method="post" action="/auth/logout">
          <button
            type="submit"
            className="w-7 h-7 flex items-center justify-center rounded-md text-text-muted hover:text-text-primary hover:bg-surface transition-colors"
            aria-label="Log out"
          >
            <Icon name="log-out" size={14} color="currentColor" />
          </button>
        </Form>
      </div>
    </aside>
  );
}
