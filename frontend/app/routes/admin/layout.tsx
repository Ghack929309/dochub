import { Form, Link, Outlet, useLocation, useOutletContext } from "react-router";
import type { User } from "@supabase/supabase-js";
import { Icon } from "~/components/Icon";

const NAV = [
  { label: "Overview",       icon: "layout-dashboard", path: "/admin" },
  { label: "Accounts",       icon: "users",            path: "/admin/accounts" },
  { label: "Documents",      icon: "file-text",        path: "/admin/documents" },
  { label: "Pipeline Queue", icon: "list-checks",      path: "/admin/pipeline" },
  { label: "Integrations",   icon: "plug",             path: "/admin/integrations" },
  { label: "AI Settings",    icon: "sparkles",         path: "/admin/ai-settings" },
  { label: "Audit Log",      icon: "scroll",           path: "/admin/audit" },
  { label: "System Health",  icon: "heart-pulse",      path: "/admin/health" },
];

function AdminSidebar({ user }: { user: User }) {
  const location = useLocation();

  const displayName =
    user.user_metadata?.full_name ??
    user.user_metadata?.name ??
    user.email?.split("@")[0] ??
    "Admin";

  const initials = (displayName as string)
    .split(" ")
    .map((w: string) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const avatarUrl: string | undefined =
    user.user_metadata?.avatar_url ?? user.user_metadata?.picture;

  return (
    <aside
      className="flex h-dvh w-60 shrink-0 flex-col"
      style={{
        background: "#111118",
        borderRight: "1px solid #1E1E2E",
      }}
    >
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 pt-5 pb-1">
        <div
          className="flex h-7 w-7 items-center justify-center rounded-md"
          style={{ background: "#6366F1" }}
        >
          <Icon name="file-text" size={14} color="#FFFFFF" />
        </div>
        <span className="text-[15px] font-semibold text-white">DocSavvy</span>
        <span
          className="rounded-sm px-1.5 py-0.5 text-[10px] font-semibold"
          style={{ background: "#6366F120", color: "#A78BFA" }}
        >
          Admin
        </span>
      </div>

      {/* Environment badge */}
      <div className="px-4 pb-3 pt-0.5">
        <span
          className="text-[11px] font-medium"
          style={{ color: "#34D399" }}
        >
          ● Production
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-2">
        <ul className="flex flex-col gap-0.5">
          {NAV.map((item) => {
            const isActive =
              item.path === "/admin"
                ? location.pathname === "/admin"
                : location.pathname.startsWith(item.path);
            return (
              <li key={item.path}>
                <Link
                  to={item.path}
                  className="flex h-10 items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium transition-colors"
                  style={
                    isActive
                      ? {
                          background: "#6366F11A",
                          color: "#F1F5F9",
                          borderLeft: "2px solid #6366F1",
                          paddingLeft: "10px",
                        }
                      : { color: "#94A3B8" }
                  }
                >
                  <Icon
                    name={item.icon}
                    size={16}
                    color={isActive ? "#A78BFA" : "#64748B"}
                  />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Divider */}
      <div style={{ height: 1, background: "#1E1E2E" }} />

      {/* Bottom */}
      <div className="flex flex-col gap-2 p-3">
        <Link
          to="/admin/settings"
          className="flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium transition-colors"
          style={{ color: "#94A3B8" }}
        >
          <Icon name="settings" size={16} color="#64748B" />
          Settings
        </Link>

        <div
          className="flex items-center gap-2.5 rounded-lg px-2 py-2"
          style={{ borderTop: "1px solid #1E1E2E" }}
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName as string}
              className="h-8 w-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
              style={{ background: "#6366F1" }}
            >
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-white">
              {displayName as string}
            </p>
            <p className="truncate text-[10px]" style={{ color: "#64748B" }}>
              {user.email ?? ""}
            </p>
          </div>
          <Form method="post" action="/auth/logout">
            <button
              type="submit"
              aria-label="Log out"
              className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-white/10"
            >
              <Icon name="log-out" size={13} color="#64748B" />
            </button>
          </Form>
        </div>
      </div>
    </aside>
  );
}

export default function AdminLayout() {
  const { user } = useOutletContext<{ user: User; accessToken: string | null }>();

  return (
    <div
      className="flex h-dvh overflow-hidden"
      style={{ background: "#0A0A0F" }}
    >
      <AdminSidebar user={user} />
      <main className="flex-1 overflow-y-auto">
        <Outlet context={useOutletContext()} />
      </main>
    </div>
  );
}
