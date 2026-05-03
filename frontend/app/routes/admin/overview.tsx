import { Link, redirect } from "react-router";
import { Icon } from "~/components/Icon";
import { prisma } from "~/services/db.server";
import { createSupabaseClient, supabaseAdmin } from "~/services/supabase.server";
import type { Route } from "./+types/overview";

export function meta() {
  return [{ title: "Admin — Overview" }];
}

// ── helpers ──────────────────────────────────────────────────────────────────

function fmtBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

function timeAgo(iso: string) {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60) return `${secs}s ago`;
  const m = Math.floor(secs / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ── loader ────────────────────────────────────────────────────────────────────

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.app_metadata?.is_admin) throw redirect("/dashboard", { headers });

  const now = new Date();
  const ago24h = new Date(now.getTime() - 86_400_000);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  // All queries in parallel. Enum-filtered queries use status::text = 'VALUE'
  // to avoid the "operator does not exist: text = JobStatus" error that occurs
  // when @prisma/adapter-pg binds enum values as pg text OID.
  const [
    totalDocs,
    sourceBreakdown,
    apiCostRaw,
    totalStorageRaw,
    jobStatsRaw,
    recentFailedRaw,
  ] = await Promise.all([
    prisma.document.count(),
    prisma.document.groupBy({ by: ["source"], _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
    prisma.ingestionJob.aggregate({ _sum: { estimatedCost: true }, where: { createdAt: { gte: startOfMonth } } }),
    prisma.document.aggregate({ _sum: { fileSize: true } }),
    // Single raw query for all job counters — no enum binding issues
    prisma.$queryRaw<[{
      queue_depth: bigint;
      failed_24h: bigint;
      completed_24h: bigint;
      ready_docs: bigint;
    }]>`
      SELECT
        COUNT(*) FILTER (WHERE status::text IN ('QUEUED','PROCESSING'))        AS queue_depth,
        COUNT(*) FILTER (WHERE status::text = 'FAILED'
          AND created_at > ${ago24h})                                          AS failed_24h,
        COUNT(*) FILTER (WHERE status::text = 'COMPLETED'
          AND completed_at > ${ago24h})                                        AS completed_24h,
        (SELECT COUNT(*) FROM documents WHERE status::text = 'READY')         AS ready_docs
      FROM ingestion_jobs
    `,
    prisma.$queryRaw<Array<{
      id: string; error: string | null; stage: string | null;
      created_at: Date; doc_id: string; doc_title: string;
      doc_filename: string | null;
    }>>`
      SELECT
        j.id::text,
        j.error,
        j.stage::text,
        j.created_at,
        d.id::text     AS doc_id,
        d.title        AS doc_title,
        d.filename     AS doc_filename
      FROM ingestion_jobs j
      JOIN documents d ON d.id = j.document_id
      WHERE j.status::text = 'FAILED'
      ORDER BY j.created_at DESC
      LIMIT 8
    `,
  ]);

  const jobStats = jobStatsRaw[0];
  const queueDepth   = Number(jobStats.queue_depth);
  const failed24h    = Number(jobStats.failed_24h);
  const completed24h = Number(jobStats.completed_24h);
  const readyDocs    = Number(jobStats.ready_docs);
  const recentFailedJobs = recentFailedRaw.map((r) => ({
    id: r.id,
    docTitle: r.doc_title,
    docFilename: r.doc_filename ?? "",
    stage: r.stage ?? "",
    error: (r.error ?? "").slice(0, 80),
    createdAt: r.created_at.toISOString(),
  }));

  // Daily volume — last 14 days (raw query for date grouping)
  const dailyVolume = await prisma.$queryRaw<{ day: Date; count: bigint }[]>`
    SELECT DATE(created_at) AS day, COUNT(*) AS count
    FROM ingestion_jobs
    WHERE created_at > NOW() - INTERVAL '14 days'
    GROUP BY DATE(created_at)
    ORDER BY day ASC
  `;

  // Recent users from Supabase admin (last 8 registered)
  let recentUsers: { id: string; email: string; displayName: string; avatarUrl?: string; createdAt: string }[] = [];
  try {
    const { data } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 100 });
    const sorted = [...(data.users ?? [])].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    recentUsers = sorted.slice(0, 8).map((u) => ({
      id: u.id,
      email: u.email ?? "",
      displayName: (u.user_metadata?.full_name ?? u.user_metadata?.name ?? u.email ?? u.id).slice(0, 30),
      avatarUrl: u.user_metadata?.avatar_url ?? undefined,
      createdAt: u.created_at,
    }));
  } catch {
    // supabaseAdmin may not be configured — graceful fallback
  }

  // User count heuristic (distinct userIds in documents)
  const distinctUsers = await prisma.document.groupBy({ by: ["userId"] }).then((r) => r.length);

  return {
    stats: {
      totalUsers: distinctUsers,
      totalDocs,
      readyDocs,
      queueDepth,
      failed24h,
      completed24h,
      apiCostMtd: apiCostRaw._sum.estimatedCost ?? 0,
      totalStorage: Number(totalStorageRaw._sum.fileSize ?? 0),
    },
    sourceBreakdown: sourceBreakdown.map((s) => ({
      source: s.source,
      count: s._count.id,
    })),
    dailyVolume: dailyVolume.map((d) => ({
      day: d.day.toISOString().slice(0, 10),
      count: Number(d.count),
    })),
    recentUsers,
    recentFailedJobs,
  };
}

// ── components ────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  accent,
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: "danger" | "warning" | "success";
  icon: string;
}) {
  const accentColor =
    accent === "danger" ? "#F87171" : accent === "warning" ? "#FBBF24" : accent === "success" ? "#34D399" : "#A78BFA";
  return (
    <div
      className="flex flex-col gap-2.5 rounded-xl p-5"
      style={{ background: "#111118", border: "1px solid #1E1E2E" }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "#64748B" }}>
          {label}
        </span>
        <Icon name={icon} size={15} color={accentColor} />
      </div>
      <span
        className="text-[26px] font-bold leading-none"
        style={{ color: accent === "danger" ? "#F87171" : "#F1F5F9" }}
      >
        {value}
      </span>
      {sub && (
        <span className="text-[11px]" style={{ color: "#64748B" }}>
          {sub}
        </span>
      )}
    </div>
  );
}

function BarChart({ data }: { data: { day: string; count: number }[] }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <div className="flex h-28 items-end gap-1.5">
      {data.map((d, i) => (
        <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
          <div
            className="w-full rounded-t-sm transition-all"
            style={{
              height: `${Math.max((d.count / max) * 100, 4)}%`,
              background: i === data.length - 1 ? "#6366F1" : "#6366F166",
            }}
            title={`${d.day}: ${d.count}`}
          />
        </div>
      ))}
    </div>
  );
}

function DonutChart({ data }: { data: { source: string; count: number }[] }) {
  const COLORS = ["#6366F1", "#A78BFA", "#34D399", "#F59E0B", "#60A5FA", "#F87171", "#94A3B8"];
  const total = data.reduce((s, d) => s + d.count, 0) || 1;
  let prev = 0;
  const stops = data.map((d, i) => {
    const pct = (d.count / total) * 100;
    const s = `${COLORS[i % COLORS.length]} ${prev.toFixed(1)}% ${(prev + pct).toFixed(1)}%`;
    prev += pct;
    return s;
  });

  return (
    <div className="flex items-center gap-6">
      <div className="relative h-28 w-28 shrink-0">
        <div
          className="h-full w-full rounded-full"
          style={{ background: `conic-gradient(${stops.join(", ")})` }}
        />
        <div
          className="absolute inset-[22%] flex flex-col items-center justify-center rounded-full"
          style={{ background: "#111118" }}
        >
          <span className="text-[14px] font-bold text-white">{total.toLocaleString()}</span>
          <span className="text-[9px]" style={{ color: "#64748B" }}>Total</span>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {data.slice(0, 6).map((d, i) => (
          <div key={d.source} className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="text-[11px]" style={{ color: "#94A3B8" }}>
              {d.source}
            </span>
            <span className="text-[11px] font-semibold" style={{ color: "#F1F5F9" }}>
              {Math.round((d.count / total) * 100)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── page ──────────────────────────────────────────────────────────────────────

export default function AdminOverview({ loaderData }: Route.ComponentProps) {
  const { stats, sourceBreakdown, dailyVolume, recentUsers, recentFailedJobs } = loaderData;

  return (
    <div className="flex flex-col gap-6 p-8" style={{ color: "#F1F5F9" }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-semibold">Overview</h1>
        <div className="flex items-center gap-3">
          <span className="text-[12px]" style={{ color: "#64748B" }}>
            {new Date().toLocaleString()}
          </span>
        </div>
      </div>

      {/* Health banner */}
      <div
        className="flex h-12 items-center justify-between rounded-xl px-5"
        style={{ background: "#111118", border: "1px solid #1E1E2E" }}
      >
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#34D399]" />
          <span className="text-[13px] font-medium" style={{ color: "#34D399" }}>
            All systems operational
          </span>
        </div>
        <div className="flex items-center gap-6 text-[11px]" style={{ color: "#64748B" }}>
          <span>Queue depth: {stats.queueDepth}</span>
          <span>Ready: {stats.readyDocs.toLocaleString()} docs</span>
          <span>Failed 24h: {stats.failed24h}</span>
        </div>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-3 gap-4 xl:grid-cols-6">
        <StatCard label="Total Accounts" value={stats.totalUsers.toLocaleString()} icon="users" />
        <StatCard label="Total Docs" value={stats.totalDocs.toLocaleString()} icon="file-text" />
        <StatCard label="Ready Docs" value={stats.readyDocs.toLocaleString()} icon="circle-check" accent="success" />
        <StatCard label="Queue Depth" value={stats.queueDepth} icon="list-checks"
          sub={stats.queueDepth === 0 ? "Normal" : "Active"} />
        <StatCard label="Failed 24h" value={stats.failed24h}
          accent={stats.failed24h > 0 ? "danger" : undefined} icon="circle-x" />
        <StatCard
          label="API Cost MTD"
          value={`$${(stats.apiCostMtd ?? 0).toFixed(2)}`}
          icon="dollar-sign"
          sub={fmtBytes(stats.totalStorage) + " stored"}
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-[1fr_400px] gap-4">
        {/* Bar chart */}
        <div
          className="rounded-xl p-5"
          style={{ background: "#111118", border: "1px solid #1E1E2E" }}
        >
          <div className="mb-4 flex items-center justify-between">
            <span className="text-[13px] font-semibold">Processing Volume — Last 14 Days</span>
            <span className="text-[11px]" style={{ color: "#64748B" }}>
              {stats.completed24h} completed today
            </span>
          </div>
          {dailyVolume.length > 0 ? (
            <BarChart data={dailyVolume} />
          ) : (
            <div className="flex h-28 items-center justify-center text-[12px]" style={{ color: "#64748B" }}>
              No data yet
            </div>
          )}
          <div className="mt-2 flex justify-between text-[10px]" style={{ color: "#64748B" }}>
            {dailyVolume.length > 0 && (
              <>
                <span>{dailyVolume[0]?.day?.slice(5)}</span>
                <span>{dailyVolume[dailyVolume.length - 1]?.day?.slice(5)}</span>
              </>
            )}
          </div>
        </div>

        {/* Donut chart */}
        <div
          className="rounded-xl p-5"
          style={{ background: "#111118", border: "1px solid #1E1E2E" }}
        >
          <span className="mb-4 block text-[13px] font-semibold">Source Breakdown</span>
          {sourceBreakdown.length > 0 ? (
            <DonutChart data={sourceBreakdown} />
          ) : (
            <div className="flex h-28 items-center justify-center text-[12px]" style={{ color: "#64748B" }}>
              No data yet
            </div>
          )}
        </div>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-2 gap-4">
        {/* Recently Registered */}
        <div
          className="flex flex-col gap-3 rounded-xl p-5"
          style={{ background: "#111118", border: "1px solid #1E1E2E" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold">Recently Registered</span>
            <Link to="/admin/accounts" className="text-[11px]" style={{ color: "#6366F1" }}>
              View all
            </Link>
          </div>
          {recentUsers.length === 0 ? (
            <span className="text-[12px]" style={{ color: "#64748B" }}>No users yet</span>
          ) : (
            <div className="flex flex-col">
              {/* thead */}
              <div
                className="grid grid-cols-[1fr_60px_80px] gap-3 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "#64748B", background: "#0A0A0F" }}
              >
                <span>User</span><span>Docs</span><span>Joined</span>
              </div>
              {recentUsers.map((u) => (
                <div
                  key={u.id}
                  className="grid grid-cols-[1fr_60px_80px] items-center gap-3 border-t px-3 py-2.5"
                  style={{ borderColor: "#1E1E2E" }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {u.avatarUrl ? (
                      <img src={u.avatarUrl} className="h-7 w-7 rounded-full shrink-0" alt="" />
                    ) : (
                      <div
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                        style={{ background: "#6366F1" }}
                      >
                        {u.displayName[0]?.toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-medium">{u.displayName}</p>
                      <p className="truncate text-[10px]" style={{ color: "#64748B" }}>{u.email}</p>
                    </div>
                  </div>
                  <span className="text-[12px]" style={{ color: "#94A3B8" }}>—</span>
                  <span className="text-[11px]" style={{ color: "#64748B" }}>
                    {timeAgo(u.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Failed Jobs */}
        <div
          className="flex flex-col gap-3 rounded-xl p-5"
          style={{ background: "#111118", border: "1px solid #1E1E2E" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold">Recent Failed Jobs</span>
            <Link to="/admin/pipeline?status=FAILED" className="text-[11px]" style={{ color: "#F87171" }}>
              Retry all
            </Link>
          </div>
          {recentFailedJobs.length === 0 ? (
            <div className="flex h-20 items-center justify-center gap-2">
              <Icon name="circle-check" size={16} color="#34D399" />
              <span className="text-[12px]" style={{ color: "#64748B" }}>No failed jobs</span>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {recentFailedJobs.map((j) => (
                <div
                  key={j.id}
                  className="flex items-start justify-between gap-3 rounded-lg px-3 py-2.5"
                  style={{ background: "#0A0A0F", border: "1px solid #F8717118" }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium">{j.docTitle || j.docFilename}</p>
                    {j.error && (
                      <p className="truncate text-[10px] mt-0.5" style={{ color: "#F87171" }}>
                        {j.error}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[10px]" style={{ color: "#64748B" }}>
                    {timeAgo(j.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
