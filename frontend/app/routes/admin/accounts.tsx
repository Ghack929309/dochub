import { useState } from "react";
import { Link, redirect, useLoaderData, useSearchParams } from "react-router";
import { Icon } from "~/components/Icon";
import { createSupabaseClient, supabaseAdmin } from "~/services/supabase.server";
import { prisma } from "~/services/db.server";
import type { Route } from "./+types/accounts";

export function meta() {
  return [{ title: "Admin — Accounts" }];
}

function fmtBytes(b: number) {
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

function timeAgo(iso: string | null) {
  if (!iso) return "—";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.app_metadata?.is_admin) throw redirect("/dashboard", { headers });

  const url = new URL(request.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
  const perPage = 25;
  const q = url.searchParams.get("q") ?? "";

  // Aggregate doc stats per user from our DB
  const docStats = await prisma.document.groupBy({
    by: ["userId"],
    _count: { id: true },
    _sum: { fileSize: true },
  });
  // status::text cast avoids "operator does not exist: text = DocumentStatus"
  const failStats = await prisma.$queryRaw<Array<{ user_id: string; count: bigint }>>`
    SELECT user_id::text, COUNT(*)::bigint AS count
    FROM documents
    WHERE status::text = 'FAILED'
    GROUP BY user_id
  `;
  const failByUid = new Map(failStats.map((r) => [r.user_id, Number(r.count)]));

  const statsByUid = new Map(
    docStats.map((r) => [
      r.userId,
      {
        docCount: r._count.id,
        storage: Number(r._sum.fileSize ?? 0),
        failCount: failByUid.get(r.userId) ?? 0,
      },
    ]),
  );

  // Fetch users from Supabase admin
  let allUsers: {
    id: string; email: string; displayName: string; avatarUrl?: string;
    createdAt: string; lastSignIn: string | null; isAdmin: boolean;
  }[] = [];

  try {
    const { data } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    allUsers = (data.users ?? []).map((u) => ({
      id: u.id,
      email: u.email ?? "",
      displayName: (u.user_metadata?.full_name ?? u.user_metadata?.name ?? u.email ?? u.id),
      avatarUrl: u.user_metadata?.avatar_url ?? undefined,
      createdAt: u.created_at,
      lastSignIn: u.last_sign_in_at ?? null,
      isAdmin: !!(u.app_metadata?.is_admin),
    }));
  } catch {
    // graceful fallback
  }

  // Filter by query
  const filtered = q
    ? allUsers.filter(
        (u) =>
          u.email.toLowerCase().includes(q.toLowerCase()) ||
          u.displayName.toLowerCase().includes(q.toLowerCase()),
      )
    : allUsers;

  // Sort by createdAt desc
  filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const total = filtered.length;
  const offset = (page - 1) * perPage;
  const paginated = filtered.slice(offset, offset + perPage);

  // Enrich with doc stats
  const accounts = paginated.map((u) => {
    const s = statsByUid.get(u.id) ?? { docCount: 0, storage: 0, failCount: 0 };
    return { ...u, ...s };
  });

  return { accounts, total, page, perPage, q };
}

// ── Drawer ────────────────────────────────────────────────────────────────────

function AccountDrawer({
  account,
  onClose,
}: {
  account: {
    id: string; email: string; displayName: string; avatarUrl?: string;
    createdAt: string; lastSignIn: string | null; docCount: number;
    storage: number; failCount: number; isAdmin: boolean;
  };
  onClose: () => void;
}) {
  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-30"
        style={{ background: "#0A0A0F88" }}
        onClick={onClose}
      />
      {/* Drawer */}
      <div
        className="fixed right-0 top-0 z-40 flex h-full w-[440px] flex-col"
        style={{ background: "#111118", borderLeft: "1px solid #1E1E2E" }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: "1px solid #1E1E2E" }}
        >
          <div className="flex items-center gap-3">
            {account.avatarUrl ? (
              <img src={account.avatarUrl} className="h-10 w-10 rounded-full" alt="" />
            ) : (
              <div
                className="flex h-10 w-10 items-center justify-center rounded-full text-[14px] font-bold text-white"
                style={{ background: "#6366F1" }}
              >
                {account.displayName[0]?.toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-[14px] font-semibold text-white">{account.displayName}</p>
              <p className="text-[11px]" style={{ color: "#64748B" }}>{account.email}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-white/10">
            <Icon name="x" size={16} color="#94A3B8" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
          {/* Badges */}
          <div className="flex items-center gap-2">
            {account.isAdmin && (
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ background: "#6366F120", color: "#A78BFA" }}
              >
                Admin
              </span>
            )}
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{ background: "#34D39915", color: "#34D399" }}
            >
              Active
            </span>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Total Docs", value: account.docCount },
              { label: "Storage", value: fmtBytes(account.storage) },
              { label: "Failed Jobs", value: account.failCount },
            ].map((s) => (
              <div
                key={s.label}
                className="flex flex-col gap-1.5 rounded-lg p-3"
                style={{ background: "#0A0A0F", border: "1px solid #1E1E2E" }}
              >
                <span className="text-[10px] font-medium uppercase tracking-wider" style={{ color: "#64748B" }}>
                  {s.label}
                </span>
                <span className="text-[18px] font-bold text-white">{s.value}</span>
              </div>
            ))}
          </div>

          {/* Account details */}
          <div
            className="rounded-xl p-4 flex flex-col gap-3"
            style={{ background: "#0A0A0F", border: "1px solid #1E1E2E" }}
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "#64748B" }}>
              Account Details
            </span>
            {[
              { label: "User ID", value: account.id.slice(0, 13) + "…" },
              { label: "Joined", value: new Date(account.createdAt).toLocaleDateString() },
              { label: "Last Sign In", value: account.lastSignIn ? timeAgo(account.lastSignIn) : "—" },
            ].map((r) => (
              <div key={r.label} className="flex items-center justify-between">
                <span className="text-[12px]" style={{ color: "#64748B" }}>{r.label}</span>
                <span className="text-[12px] font-medium text-white">{r.value}</span>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "#64748B" }}>
              Quick Actions
            </span>
            <Link
              to={`/admin/documents?userId=${account.id}`}
              className="flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors hover:bg-white/5"
              style={{ color: "#F1F5F9", border: "1px solid #1E1E2E" }}
            >
              <Icon name="file-text" size={14} color="#6366F1" />
              View Documents
            </Link>
            <Link
              to={`/admin/pipeline?userId=${account.id}`}
              className="flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors hover:bg-white/5"
              style={{ color: "#F1F5F9", border: "1px solid #1E1E2E" }}
            >
              <Icon name="list-checks" size={14} color="#6366F1" />
              View Jobs
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function AdminAccounts({ loaderData }: Route.ComponentProps) {
  const { accounts, total, page, perPage, q } = loaderData;
  const [searchParams, setSearchParams] = useSearchParams();
  const [selected, setSelected] = useState<(typeof accounts)[0] | null>(null);

  const totalPages = Math.ceil(total / perPage);

  function navigate(newPage: number) {
    const p = new URLSearchParams(searchParams);
    p.set("page", String(newPage));
    setSearchParams(p);
  }

  const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
    active:    { bg: "#34D39915", color: "#34D399" },
    suspended: { bg: "#F8717115", color: "#F87171" },
  };

  return (
    <div className="flex flex-col gap-5 p-7" style={{ color: "#F1F5F9" }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-semibold">Accounts</h1>
        <div className="flex items-center gap-3">
          {/* Search */}
          <div
            className="flex h-9 w-64 items-center gap-2 rounded-lg px-3"
            style={{ background: "#111118", border: "1px solid #1E1E2E" }}
          >
            <Icon name="search" size={14} color="#64748B" />
            <input
              type="text"
              placeholder="Search by name or email…"
              defaultValue={q}
              onChange={(e) => {
                const p = new URLSearchParams(searchParams);
                p.set("q", e.target.value);
                p.set("page", "1");
                setSearchParams(p);
              }}
              className="flex-1 bg-transparent text-[13px] text-white outline-none placeholder:text-[#475569]"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="flex flex-col rounded-xl overflow-hidden" style={{ border: "1px solid #1E1E2E" }}>
        {/* thead */}
        <div
          className="grid items-center gap-4 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider"
          style={{
            gridTemplateColumns: "2fr 80px 80px 100px 80px 120px 120px",
            background: "#0A0A0F",
            color: "#64748B",
          }}
        >
          <span>Account</span>
          <span>Docs</span>
          <span>Storage</span>
          <span>Status</span>
          <span>Admin</span>
          <span>Joined</span>
          <span>Last Active</span>
        </div>

        {/* rows */}
        {accounts.length === 0 ? (
          <div
            className="flex h-24 items-center justify-center text-[13px]"
            style={{ color: "#64748B", background: "#111118" }}
          >
            No accounts found
          </div>
        ) : (
          accounts.map((acc, i) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => setSelected(acc)}
              className="grid w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-white/5"
              style={{
                gridTemplateColumns: "2fr 80px 80px 100px 80px 120px 120px",
                background: "#111118",
                borderTop: i > 0 ? "1px solid #1E1E2E" : undefined,
              }}
            >
              {/* Account cell */}
              <div className="flex items-center gap-3 min-w-0">
                {acc.avatarUrl ? (
                  <img src={acc.avatarUrl} className="h-8 w-8 shrink-0 rounded-full object-cover" alt="" />
                ) : (
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                    style={{ background: "#6366F1" }}
                  >
                    {acc.displayName[0]?.toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium">{acc.displayName}</p>
                  <p className="truncate text-[11px]" style={{ color: "#64748B" }}>{acc.email}</p>
                </div>
              </div>
              <span className="text-[13px]" style={{ color: "#94A3B8" }}>{acc.docCount}</span>
              <span className="text-[13px]" style={{ color: "#94A3B8" }}>{fmtBytes(acc.storage)}</span>
              <span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{ background: "#34D39915", color: "#34D399" }}
                >
                  Active
                </span>
              </span>
              <span className="text-[12px]" style={{ color: acc.isAdmin ? "#A78BFA" : "#64748B" }}>
                {acc.isAdmin ? "Yes" : "—"}
              </span>
              <span className="text-[12px]" style={{ color: "#94A3B8" }}>
                {new Date(acc.createdAt).toLocaleDateString()}
              </span>
              <span className="text-[12px]" style={{ color: "#94A3B8" }}>
                {timeAgo(acc.lastSignIn)}
              </span>
            </button>
          ))
        )}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-[12px]" style={{ color: "#64748B" }}>
        <span>
          Showing {Math.min((page - 1) * perPage + 1, total)}–{Math.min(page * perPage, total)} of {total} accounts
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => navigate(page - 1)}
            className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-white/10 disabled:opacity-30"
            style={{ border: "1px solid #1E1E2E" }}
          >
            <Icon name="chevron-left" size={13} color="#94A3B8" />
          </button>
          {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => navigate(p)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[12px] font-medium transition-colors"
              style={{
                background: p === page ? "#6366F1" : "transparent",
                color: p === page ? "#fff" : "#94A3B8",
                border: p === page ? "none" : "1px solid #1E1E2E",
              }}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => navigate(page + 1)}
            className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-white/10 disabled:opacity-30"
            style={{ border: "1px solid #1E1E2E" }}
          >
            <Icon name="chevron-right" size={13} color="#94A3B8" />
          </button>
        </div>
      </div>

      {/* Drawer */}
      {selected && <AccountDrawer account={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
