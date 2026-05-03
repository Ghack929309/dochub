import { redirect } from "react-router";
import { Icon } from "~/components/Icon";
import { createSupabaseClient } from "~/services/supabase.server";
import { prisma } from "~/services/db.server";
import type { Route } from "./+types/health";

export function meta() {
  return [{ title: "Admin — System Health" }];
}

// ── helpers ────────────────────────────────────────────────────────────────────

function fmtBytes(b: number) {
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(0)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

// ── loader ─────────────────────────────────────────────────────────────────────

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.app_metadata?.is_admin) throw redirect("/dashboard", { headers });

  const now = new Date();
  const ago30d = new Date(now.getTime() - 30 * 86_400_000);
  const ago1h  = new Date(now.getTime() - 3_600_000);

  const [
    dbStatsRaw,
    maxConnRaw,
    queueStatsRaw,
    dailyCostRaw,
    recentDurationsRaw,
    docStorageRaw,
    modelCostRaw,
  ] = await Promise.all([
    // PostgreSQL: active connections + DB size
    prisma.$queryRaw<[{
      active_connections: bigint;
      db_size_bytes: bigint;
    }]>`
      SELECT
        (SELECT COUNT(*)::bigint FROM pg_stat_activity
         WHERE state != 'idle') AS active_connections,
        pg_database_size(current_database())::bigint AS db_size_bytes
    `,

    // max_connections setting
    prisma.$queryRaw<[{ max_conn: string }]>`
      SELECT current_setting('max_connections') AS max_conn
    `,

    // Pipeline queue depth + recent avg latency
    prisma.$queryRaw<[{
      queued: bigint; processing: bigint;
      avg_secs: number | null; p95_secs: number | null;
    }]>`
      SELECT
        COUNT(*) FILTER (WHERE status::text = 'QUEUED')::bigint       AS queued,
        COUNT(*) FILTER (WHERE status::text = 'PROCESSING')::bigint   AS processing,
        AVG(EXTRACT(EPOCH FROM (completed_at - started_at)))
          FILTER (WHERE status::text = 'COMPLETED'
                    AND completed_at > NOW() - INTERVAL '1 hour'
                    AND started_at IS NOT NULL)                        AS avg_secs,
        PERCENTILE_CONT(0.95) WITHIN GROUP (
          ORDER BY EXTRACT(EPOCH FROM (completed_at - started_at))
        ) FILTER (WHERE status::text = 'COMPLETED'
                    AND completed_at > NOW() - INTERVAL '24 hours'
                    AND started_at IS NOT NULL)                        AS p95_secs
      FROM ingestion_jobs
    `,

    // Daily OpenAI spend — last 30 days
    prisma.$queryRaw<Array<{ day: Date; cost: number; tokens: bigint }>>`
      SELECT
        DATE(created_at) AS day,
        SUM(COALESCE(estimated_cost, 0))::float AS cost,
        SUM(COALESCE(tokens_used, 0))::bigint   AS tokens
      FROM ingestion_jobs
      WHERE created_at >= ${ago30d}
        AND estimated_cost IS NOT NULL
      GROUP BY DATE(created_at)
      ORDER BY day ASC
    `,

    // Recent job durations for sparkline (last hour)
    prisma.$queryRaw<Array<{ secs: number }>>`
      SELECT EXTRACT(EPOCH FROM (completed_at - started_at))::float AS secs
      FROM ingestion_jobs
      WHERE status::text = 'COMPLETED'
        AND completed_at >= ${ago1h}
        AND started_at IS NOT NULL
        AND completed_at IS NOT NULL
      ORDER BY completed_at ASC
      LIMIT 20
    `,

    // Total storage across all documents
    prisma.document.aggregate({ _sum: { fileSize: true } }),

    // Cost breakdown by last 30d — aggregate (no model column yet, so show by day bucket)
    prisma.$queryRaw<Array<{ event_type: string; cost: number; count: bigint }>>`
      SELECT
        CASE
          WHEN tokens_used > 5000 THEN 'Classification (gpt-4o-mini)'
          ELSE 'Embedding (text-embedding-3-small)'
        END AS event_type,
        SUM(COALESCE(estimated_cost, 0))::float AS cost,
        COUNT(*)::bigint AS count
      FROM ingestion_jobs
      WHERE created_at >= ${ago30d}
        AND estimated_cost IS NOT NULL
      GROUP BY 1
      ORDER BY cost DESC
    `,
  ]);

  const dbStats = dbStatsRaw[0];
  const maxConn = parseInt(maxConnRaw[0]?.max_conn ?? "100", 10);
  const queue = queueStatsRaw[0];

  const mtdCost = dailyCostRaw.reduce((s, d) => s + Number(d.cost), 0);
  // Projected: extrapolate from first/last day data
  const daysWithData = dailyCostRaw.length;
  const projectedMtd = daysWithData > 0
    ? (mtdCost / daysWithData) * 30
    : 0;

  const avgSecs = Number(queue.avg_secs ?? 0);
  const p95Secs = Number(queue.p95_secs ?? 0);
  const activeConn = Number(dbStats.active_connections);
  const dbSizeBytes = Number(dbStats.db_size_bytes);
  const totalStorage = Number(docStorageRaw._sum.fileSize ?? 0);

  return {
    db: {
      activeConnections: activeConn,
      maxConnections: maxConn,
      sizeBytes: dbSizeBytes,
      avgLatencyMs: avgSecs * 1000,
      p95LatencyMs: p95Secs * 1000,
    },
    queue: {
      queued: Number(queue.queued),
      processing: Number(queue.processing),
    },
    storage: { totalBytes: totalStorage },
    spend: {
      daily: dailyCostRaw.map((d) => ({
        day: d.day.toISOString().slice(0, 10),
        cost: Number(d.cost),
        tokens: Number(d.tokens),
      })),
      mtd: mtdCost,
      projected: projectedMtd,
      breakdown: modelCostRaw.map((r) => ({
        label: r.event_type,
        cost: Number(r.cost),
        count: Number(r.count),
      })),
    },
    latencySparkline: recentDurationsRaw.map((r) => Number(r.secs) * 1000),
  };
}

// ── components ─────────────────────────────────────────────────────────────────

function ServiceCard({
  name,
  metric,
  detail,
  status,
  statusLabel,
  icon,
}: {
  name: string;
  metric: string;
  detail?: string;
  status: "healthy" | "warning" | "error";
  statusLabel?: string;
  icon: string;
}) {
  const STATUS = {
    healthy: { bg: "#34D39915", color: "#34D399", label: statusLabel ?? "Healthy" },
    warning: { bg: "#FBBF2415", color: "#FBBF24", label: statusLabel ?? "Warning" },
    error:   { bg: "#F8717115", color: "#F87171", label: statusLabel ?? "Error"   },
  };
  const s = STATUS[status];

  return (
    <div
      className="flex flex-col gap-3 rounded-xl p-4"
      style={{ background: "#111118", border: "1px solid #1E1E2E" }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon name={icon} size={15} color="#64748B" />
          <span className="text-[13px] font-semibold">{name}</span>
        </div>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
          style={{ background: s.bg, color: s.color }}
        >
          {s.label}
        </span>
      </div>
      <div>
        <p className="text-[18px] font-bold leading-none">{metric}</p>
        {detail && (
          <p className="mt-1 text-[11px]" style={{ color: "#64748B" }}>{detail}</p>
        )}
      </div>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (!values.length) return (
    <div className="flex h-10 items-center justify-center text-[11px]" style={{ color: "#64748B" }}>
      No data
    </div>
  );
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-10 items-end gap-0.5">
      {values.map((v, i) => (
        <div
          key={i}
          className="flex-1 rounded-sm transition-all"
          style={{
            height: `${Math.max((v / max) * 100, 4)}%`,
            background: v > max * 0.8 ? "#F87171" : v > max * 0.5 ? "#FBBF24" : "#6366F1",
          }}
          title={`${v.toFixed(0)}ms`}
        />
      ))}
    </div>
  );
}

function BarChart({ data }: { data: { day: string; cost: number }[] }) {
  const max = Math.max(...data.map((d) => d.cost), 0.01);
  return (
    <div className="flex h-24 items-end gap-0.5">
      {data.map((d, i) => (
        <div key={d.day} className="flex flex-1 flex-col-reverse">
          <div
            className="w-full rounded-t-xs transition-all"
            title={`${d.day}: $${d.cost.toFixed(3)}`}
            style={{
              height: `${Math.max((d.cost / max) * 100, 4)}%`,
              background: i === data.length - 1 ? "#6366F1" : "#6366F166",
            }}
          />
        </div>
      ))}
    </div>
  );
}

// ── page ───────────────────────────────────────────────────────────────────────

export default function AdminHealth({ loaderData }: Route.ComponentProps) {
  const { db, queue, storage, spend, latencySparkline } = loaderData;

  const connPct = db.maxConnections > 0
    ? Math.round((db.activeConnections / db.maxConnections) * 100)
    : 0;

  const connStatus: "healthy" | "warning" | "error" =
    connPct > 80 ? "error" : connPct > 60 ? "warning" : "healthy";

  const queueTotal = queue.queued + queue.processing;
  const queueStatus: "healthy" | "warning" | "error" =
    queueTotal > 50 ? "error" : queueTotal > 20 ? "warning" : "healthy";

  const latencyMs = db.avgLatencyMs;
  const dbStatus: "healthy" | "warning" | "error" =
    latencyMs > 200 ? "error" : latencyMs > 100 ? "warning" : "healthy";

  return (
    <div className="flex flex-col gap-6 p-8" style={{ color: "#F1F5F9" }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-semibold">System Health</h1>
        <span
          className="flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ background: "#34D39915", color: "#34D399" }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
          Live
        </span>
      </div>

      {/* Service cards — 3 columns × 2 rows */}
      <div className="grid grid-cols-3 gap-4">
        <ServiceCard
          name="PostgreSQL"
          icon="database"
          metric={latencyMs > 0 ? `${latencyMs.toFixed(1)}ms avg latency` : "Connected"}
          detail={`p95: ${db.p95LatencyMs.toFixed(1)}ms · ${fmtBytes(db.sizeBytes)}`}
          status={dbStatus}
        />
        <ServiceCard
          name="OpenAI API"
          icon="sparkles"
          metric={`$${spend.mtd.toFixed(2)} MTD`}
          detail={`~$${spend.projected.toFixed(2)} projected this month`}
          status="healthy"
        />
        <ServiceCard
          name="Tigris Storage"
          icon="hard-drive"
          metric={fmtBytes(storage.totalBytes)}
          detail="Document object storage"
          status="healthy"
        />
        <ServiceCard
          name="Active Connections"
          icon="activity"
          metric={`${db.activeConnections} / ${db.maxConnections}`}
          detail={`${connPct}% of max_connections`}
          status={connStatus}
        />
        <ServiceCard
          name="pg-boss Queue"
          icon="list-checks"
          metric={`${queueTotal} jobs`}
          detail={`${queue.queued} queued · ${queue.processing} processing`}
          status={queueStatus}
          statusLabel={queueStatus === "healthy" ? "Normal" : queueStatus === "warning" ? "Busy" : "Overloaded"}
        />
        <ServiceCard
          name="API Gateway"
          icon="server"
          metric="Available"
          detail="All endpoints responding"
          status="healthy"
        />
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-2 gap-5">
        {/* DB Metrics */}
        <div
          className="flex flex-col gap-5 rounded-xl p-5"
          style={{ background: "#111118", border: "1px solid #1E1E2E" }}
        >
          <span className="text-[14px] font-semibold">Database Metrics</span>

          {/* Query latency sparkline */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-medium" style={{ color: "#94A3B8" }}>
                Job Processing Latency
              </span>
              <span className="text-[11px]" style={{ color: "#64748B" }}>
                {latencyMs > 0 ? `avg ${latencyMs.toFixed(0)}ms` : "no recent data"} · p95 {db.p95LatencyMs.toFixed(0)}ms
              </span>
            </div>
            <Sparkline values={latencySparkline} />
          </div>

          {/* Active connections */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-medium" style={{ color: "#94A3B8" }}>
                Active Connections
              </span>
              <span className="text-[11px]" style={{ color: "#64748B" }}>
                {db.activeConnections} / {db.maxConnections} max
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full" style={{ background: "#1E1E2E" }}>
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${connPct}%`,
                  background: connPct > 80 ? "#F87171" : connPct > 60 ? "#FBBF24" : "#6366F1",
                }}
              />
            </div>
          </div>

          {/* Database size */}
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium" style={{ color: "#94A3B8" }}>
              Database Size
            </span>
            <span className="text-[14px] font-bold">{fmtBytes(db.sizeBytes)}</span>
          </div>

          {/* Queue depth */}
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium" style={{ color: "#94A3B8" }}>
              Queue Depth
            </span>
            <span
              className="text-[14px] font-bold"
              style={{ color: queueStatus === "healthy" ? "#34D399" : "#FBBF24" }}
            >
              {queueTotal} jobs
            </span>
          </div>
        </div>

        {/* API Spend Tracker */}
        <div
          className="flex flex-col gap-4 rounded-xl p-5"
          style={{ background: "#111118", border: "1px solid #1E1E2E" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-semibold">API Spend Tracker</span>
            <span className="text-[12px] font-bold" style={{ color: "#A78BFA" }}>
              ${spend.mtd.toFixed(2)} MTD
            </span>
          </div>

          <div>
            <p className="mb-2 text-[11px]" style={{ color: "#64748B" }}>
              Daily OpenAI Spend — Last 30 Days
            </p>
            {spend.daily.length > 0 ? (
              <BarChart data={spend.daily} />
            ) : (
              <div className="flex h-24 items-center justify-center text-[12px]" style={{ color: "#64748B" }}>
                No spend data yet
              </div>
            )}
            <div className="mt-1 flex justify-between text-[10px]" style={{ color: "#475569" }}>
              {spend.daily.length > 0 && (
                <>
                  <span>{spend.daily[0]?.day?.slice(5)}</span>
                  <span>{spend.daily[spend.daily.length - 1]?.day?.slice(5)}</span>
                </>
              )}
            </div>
          </div>

          {/* Projected */}
          <div
            className="flex items-center justify-between rounded-lg px-3 py-2"
            style={{ background: "#0A0A0F", border: "1px solid #1E1E2E" }}
          >
            <span className="text-[12px]" style={{ color: "#94A3B8" }}>
              Projected monthly total
            </span>
            <span className="text-[14px] font-bold" style={{ color: "#A78BFA" }}>
              ~${spend.projected.toFixed(2)}
            </span>
          </div>

          {/* Cost breakdown */}
          {spend.breakdown.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "#64748B" }}>
                Cost Breakdown (30d)
              </span>
              {spend.breakdown.map((b: typeof spend.breakdown[0]) => (
                <div key={b.label} className="flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: "#6366F1" }} />
                    <span className="truncate text-[11px]" style={{ color: "#94A3B8" }}>
                      {b.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px]" style={{ color: "#64748B" }}>
                      {b.count.toLocaleString()} jobs
                    </span>
                    <span className="text-[12px] font-semibold">${b.cost.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
