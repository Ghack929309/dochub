import { useEffect, useState } from "react";
import {
  redirect,
  useSearchParams,
  useRevalidator,
  useOutletContext,
} from "react-router";
import { Icon } from "~/components/Icon";
import { createSupabaseClient } from "~/services/supabase.server";
import { prisma } from "~/services/db.server";
import type { Route } from "./+types/pipeline";

export function meta() {
  return [{ title: "Admin — Pipeline Queue" }];
}

function timeAgo(iso: string | null) {
  if (!iso) return "—";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function elapsed(startIso: string | null, endIso: string | null): string {
  if (!startIso || !endIso) return "—";
  const secs =
    (new Date(endIso).getTime() - new Date(startIso).getTime()) / 1000;
  if (secs < 60) return `${secs.toFixed(1)}s`;
  return `${Math.floor(secs / 60)}m ${(secs % 60).toFixed(0)}s`;
}

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  QUEUED: { bg: "#6366F115", color: "#6366F1" },
  PROCESSING: { bg: "#FBBF2415", color: "#FBBF24" },
  PAUSED: { bg: "#FBBF2415", color: "#FBBF24" },
  COMPLETED: { bg: "#34D39915", color: "#34D399" },
  FAILED: { bg: "#F8717115", color: "#F87171" },
  CANCELLED: { bg: "#F8717115", color: "#F87171" },
};

const STAGE_COLORS: Record<string, string> = {
  FETCH: "#60A5FA",
  EXTRACT: "#A78BFA",
  CLASSIFY: "#FBBF24",
  EMBED: "#34D399",
};

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.app_metadata?.is_admin) throw redirect("/dashboard", { headers });

  const url = new URL(request.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
  const perPage = 25;
  const statusFilter = url.searchParams.get("status") ?? "";
  const userId = url.searchParams.get("userId") ?? "";
  const now = new Date();
  const ago24h = new Date(now.getTime() - 86_400_000);

  // All enum comparisons use status::text = 'VALUE' to avoid the
  // "@prisma/adapter-pg binds enum as text" error (operator does not exist: text = JobStatus).
  // Dynamic filters use $queryRawUnsafe with $N params so the pg driver
  // binds them as proper typed values.

  const VALID_STATUSES = [
    "QUEUED",
    "PROCESSING",
    "PAUSED",
    "COMPLETED",
    "FAILED",
    "CANCELLED",
  ];
  const safeStatus = VALID_STATUSES.includes(statusFilter.toUpperCase())
    ? statusFilter.toUpperCase()
    : null;
  const offset = (page - 1) * perPage;

  // Stats — single raw query, no dynamic params needed
  const [statsRaw] = await prisma.$queryRaw<
    [
      {
        pending: bigint;
        processing: bigint;
        completed_24h: bigint;
        failed_24h: bigint;
        avg_time_s: number | null;
      },
    ]
  >`
    SELECT
      COUNT(*) FILTER (WHERE status::text = 'QUEUED')::bigint    AS pending,
      COUNT(*) FILTER (WHERE status::text = 'PROCESSING')::bigint AS processing,
      COUNT(*) FILTER (WHERE status::text = 'COMPLETED'
        AND completed_at > ${ago24h})::bigint                    AS completed_24h,
      COUNT(*) FILTER (WHERE status::text = 'FAILED'
        AND created_at   > ${ago24h})::bigint                    AS failed_24h,
      AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) FILTER (
        WHERE status::text = 'COMPLETED'
          AND started_at IS NOT NULL AND completed_at IS NOT NULL
          AND completed_at > ${ago24h}
      )                                                          AS avg_time_s
    FROM ingestion_jobs
  `;

  // Build list queries dynamically using $queryRawUnsafe + $N positional params
  // safeStatus is whitelist-validated; userId is treated as a UUID parameter
  const listBase = `
    FROM ingestion_jobs j
    JOIN documents d ON d.id = j.document_id
    WHERE 1=1`;
  const listParams: unknown[] = [];
  let listWhere = listBase;
  if (safeStatus) {
    listParams.push(safeStatus);
    listWhere += ` AND j.status::text = $${listParams.length}`;
  }
  if (userId) {
    listParams.push(userId);
    listWhere += ` AND d.user_id = $${listParams.length}::uuid`;
  }

  const countParams = [...listParams];
  const countSql = `SELECT COUNT(*)::bigint AS count ${listWhere}`;

  listParams.push(perPage, offset);
  const jobsSql = `
    SELECT
      j.id::text, j.status::text, j.stage::text, j.attempt, j.error,
      j.control_signal::text,
      j.started_at, j.completed_at, j.created_at,
      d.id::text AS doc_id, d.title AS doc_title,
      d.filename AS doc_filename, d.source AS doc_source,
      d.user_id::text
    ${listWhere}
    ORDER BY j.created_at DESC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`;

  type JobRow = {
    id: string;
    status: string;
    stage: string | null;
    attempt: number;
    error: string | null;
    control_signal: string | null;
    started_at: Date | null;
    completed_at: Date | null;
    created_at: Date;
    doc_id: string;
    doc_title: string;
    doc_filename: string | null;
    doc_source: string;
    user_id: string;
  };

  const [countRows, jobsRaw] = await Promise.all([
    prisma.$queryRawUnsafe<[{ count: bigint }]>(countSql, ...countParams),
    prisma.$queryRawUnsafe<JobRow[]>(jobsSql, ...listParams),
  ]);

  const total = Number(countRows[0]?.count ?? 0);

  return {
    stats: {
      pending: Number(statsRaw.pending),
      processing: Number(statsRaw.processing),
      completed24h: Number(statsRaw.completed_24h),
      failed24h: Number(statsRaw.failed_24h),
      avgTimeSecs: Number(statsRaw.avg_time_s ?? 0),
    },
    jobs: jobsRaw.map((j) => ({
      id: j.id,
      status: j.status,
      stage: j.stage ?? "",
      attempt: j.attempt,
      error: (j.error ?? "").slice(0, 100),
      controlSignal: j.control_signal ?? null,
      startedAt: j.started_at?.toISOString() ?? null,
      completedAt: j.completed_at?.toISOString() ?? null,
      createdAt: j.created_at.toISOString(),
      docId: j.doc_id,
      docTitle: j.doc_title,
      docFilename: j.doc_filename ?? "",
      docSource: j.doc_source,
      userId: j.user_id,
    })),
    total,
    page,
    perPage,
    statusFilter,
  };
}

export default function AdminPipeline({ loaderData }: Route.ComponentProps) {
  const { stats, jobs, total, page, perPage, statusFilter } = loaderData;
  const [searchParams, setSearchParams] = useSearchParams();
  const totalPages = Math.ceil(total / perPage);
  const { accessToken } = useOutletContext<{ accessToken: string | null }>();
  const { revalidate } = useRevalidator();
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [queueStats, setQueueStats] = useState<{
    ingestion: { queue_length: number; oldest_msg_age_sec: number | null };
    reindex: { queue_length: number; oldest_msg_age_sec: number | null };
  } | null>(null);

  // Live-poll queue depth every 5s
  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    async function fetchStats() {
      try {
        const res = await fetch("/api/jobs/admin/queue-stats", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setQueueStats(data);
      } catch {
        /* ignore polling errors */
      }
    }
    fetchStats();
    const id = setInterval(fetchStats, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [accessToken]);

  async function sendIngestionSignal(
    jobId: string,
    action: "pause" | "resume" | "cancel",
  ) {
    if (!accessToken) return;
    setLoadingId(jobId);
    setActionError(null);
    try {
      const res = await fetch(`/api/jobs/ingestion/${jobId}/${action}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail ?? `Failed to ${action}`);
      }
      revalidate();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingId(null);
    }
  }

  function setFilter(key: string, val: string) {
    const p = new URLSearchParams(searchParams);
    if (val) p.set(key, val);
    else p.delete(key);
    p.set("page", "1");
    setSearchParams(p);
  }

  const TABS = [
    { label: "All Jobs", value: "", count: null },
    { label: "Pending", value: "QUEUED", count: stats.pending },
    { label: "Processing", value: "PROCESSING", count: stats.processing },
    { label: "Paused", value: "PAUSED", count: null },
    { label: "Completed", value: "COMPLETED", count: null },
    { label: "Failed", value: "FAILED", count: stats.failed24h },
    { label: "Cancelled", value: "CANCELLED", count: null },
  ];

  return (
    <div className="flex flex-col gap-5 p-7" style={{ color: "#F1F5F9" }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-[22px] font-semibold">Pipeline Queue</h1>
          <span
            className="flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{ background: "#34D39915", color: "#34D399" }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            Live
          </span>
        </div>
      </div>

      {/* Queue depth banner (live, polled every 5s) */}
      {queueStats && (
        <div
          className="grid grid-cols-2 gap-4 rounded-xl p-4"
          style={{ background: "#111118", border: "1px solid #1E1E2E" }}
        >
          {[
            {
              label: "Ingestion queue (high priority)",
              q: queueStats.ingestion,
              color: "#34D399",
            },
            {
              label: "Reindex queue (low priority)",
              q: queueStats.reindex,
              color: "#A78BFA",
            },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between">
              <div className="flex flex-col gap-0.5">
                <span
                  className="text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: "#64748B" }}
                >
                  {row.label}
                </span>
                <span
                  className="text-[20px] font-bold leading-none"
                  style={{
                    color: row.q.queue_length > 0 ? row.color : "#64748B",
                  }}
                >
                  {row.q.queue_length} pending
                </span>
              </div>
              <span className="text-[11px]" style={{ color: "#64748B" }}>
                {row.q.oldest_msg_age_sec != null && row.q.queue_length > 0
                  ? `oldest ${Math.floor(row.q.oldest_msg_age_sec / 60)}m ${row.q.oldest_msg_age_sec % 60}s ago`
                  : "—"}
              </span>
            </div>
          ))}
        </div>
      )}

      {actionError && (
        <div
          className="rounded-lg px-4 py-2 text-[13px]"
          style={{
            background: "#F8717115",
            color: "#F87171",
            border: "1px solid #F8717130",
          }}
        >
          {actionError}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-5 gap-4">
        {[
          { label: "Pending", value: stats.pending, color: "#6366F1" },
          { label: "Processing", value: stats.processing, color: "#FBBF24" },
          {
            label: "Completed 24h",
            value: stats.completed24h,
            color: "#34D399",
          },
          {
            label: "Failed 24h",
            value: stats.failed24h,
            color: "#F87171",
            accent: true,
          },
          {
            label: "Avg Time",
            value:
              stats.avgTimeSecs > 0 ? `${stats.avgTimeSecs.toFixed(1)}s` : "—",
            color: "#94A3B8",
          },
        ].map((s) => (
          <div
            key={s.label}
            className="flex flex-col gap-2 rounded-xl p-4"
            style={{
              background: "#111118",
              border: `1px solid ${s.accent ? "#F8717130" : "#1E1E2E"}`,
            }}
          >
            <span
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "#64748B" }}
            >
              {s.label}
            </span>
            <span
              className="text-[24px] font-bold leading-none"
              style={{
                color:
                  s.accent && (s.value as number) > 0 ? "#F87171" : "#F1F5F9",
              }}
            >
              {s.value}
            </span>
          </div>
        ))}
      </div>

      {/* Status tabs */}
      <div
        className="flex items-center gap-1 rounded-lg p-1"
        style={{
          background: "#111118",
          border: "1px solid #1E1E2E",
          width: "fit-content",
        }}
      >
        {TABS.map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter("status", tab.value)}
              className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors"
              style={
                active
                  ? { background: "#6366F1", color: "#fff" }
                  : { color: "#94A3B8" }
              }
            >
              {tab.label}
              {tab.count != null && tab.count > 0 && (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    background: active ? "#fff3" : "#F8717130",
                    color: active ? "#fff" : "#F87171",
                  }}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Table */}
      <div
        className="flex flex-col rounded-xl overflow-hidden"
        style={{ border: "1px solid #1E1E2E" }}
      >
        <div
          className="grid items-center gap-3 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider"
          style={{
            gridTemplateColumns: "100px 2fr 100px 90px 80px 80px 160px",
            background: "#0A0A0F",
            color: "#64748B",
          }}
        >
          <span>Job ID</span>
          <span>Document</span>
          <span>Stage</span>
          <span>Status</span>
          <span>Time</span>
          <span>Created</span>
          <span>Actions</span>
        </div>

        {jobs.length === 0 ? (
          <div
            className="flex h-24 items-center justify-center text-[13px]"
            style={{ color: "#64748B", background: "#111118" }}
          >
            No jobs found
          </div>
        ) : (
          jobs.map((job, i) => {
            const st = STATUS_STYLE[job.status] ?? STATUS_STYLE.QUEUED;
            const stageColor = STAGE_COLORS[job.stage] ?? "#94A3B8";
            const isActive =
              job.status === "PROCESSING" || job.status === "QUEUED";
            const isPaused = job.status === "PAUSED";
            const loading = loadingId === job.id;
            const pendingSignal = job.controlSignal;
            return (
              <div
                key={job.id}
                className="grid items-center gap-3 px-4 py-3"
                style={{
                  gridTemplateColumns: "100px 2fr 100px 90px 80px 80px 160px",
                  background: "#111118",
                  borderTop: i > 0 ? "1px solid #1E1E2E" : undefined,
                }}
              >
                {/* Job ID */}
                <span
                  className="font-mono text-[11px]"
                  style={{ color: "#64748B" }}
                  title={job.id}
                >
                  {job.id.slice(0, 8)}…
                </span>

                {/* Document */}
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium">
                    {job.docTitle}
                  </p>
                  {job.error && (
                    <p
                      className="truncate text-[10px] mt-0.5"
                      style={{ color: "#F87171" }}
                    >
                      {job.error}
                    </p>
                  )}
                </div>

                {/* Stage */}
                {job.stage ? (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{ background: `${stageColor}15`, color: stageColor }}
                  >
                    {job.stage}
                  </span>
                ) : (
                  <span style={{ color: "#475569" }}>—</span>
                )}

                {/* Status */}
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={st}
                >
                  {job.status.charAt(0) + job.status.slice(1).toLowerCase()}
                </span>

                {/* Time */}
                <span className="text-[11px]" style={{ color: "#94A3B8" }}>
                  {elapsed(job.startedAt, job.completedAt)}
                </span>

                {/* Created */}
                <span className="text-[11px]" style={{ color: "#64748B" }}>
                  {timeAgo(job.createdAt)}
                </span>

                {/* Actions */}
                <div className="flex items-center gap-1.5">
                  {pendingSignal && (
                    <span
                      className="text-[10px] font-medium"
                      style={{ color: "#FBBF24" }}
                      title={`Pending signal: ${pendingSignal}`}
                    >
                      ⏳ {pendingSignal}
                    </span>
                  )}
                  {isActive && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => sendIngestionSignal(job.id, "pause")}
                      className="rounded-md px-2 py-1 text-[10px] font-medium transition-colors disabled:opacity-50"
                      style={{ background: "#FBBF2415", color: "#FBBF24" }}
                    >
                      Pause
                    </button>
                  )}
                  {isPaused && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => sendIngestionSignal(job.id, "resume")}
                      className="rounded-md px-2 py-1 text-[10px] font-medium transition-colors disabled:opacity-50"
                      style={{ background: "#6366F115", color: "#6366F1" }}
                    >
                      Resume
                    </button>
                  )}
                  {(isActive || isPaused) && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => sendIngestionSignal(job.id, "cancel")}
                      className="rounded-md px-2 py-1 text-[10px] font-medium transition-colors disabled:opacity-50"
                      style={{ background: "#F8717115", color: "#F87171" }}
                    >
                      Cancel
                    </button>
                  )}
                  {!isActive && !isPaused && (
                    <span style={{ color: "#334155" }}>—</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      <div
        className="flex items-center justify-between text-[12px]"
        style={{ color: "#64748B" }}
      >
        <span>
          Showing {Math.min((page - 1) * perPage + 1, total)}–
          {Math.min(page * perPage, total)} of {total.toLocaleString()} jobs
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setFilter("page", String(page - 1))}
            className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-white/10 disabled:opacity-30"
            style={{ border: "1px solid #1E1E2E" }}
          >
            <Icon name="chevron-left" size={13} color="#94A3B8" />
          </button>
          {Array.from(
            { length: Math.min(totalPages, 5) },
            (_, idx) => idx + 1,
          ).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setFilter("page", String(p))}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[12px] font-medium"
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
            onClick={() => setFilter("page", String(page + 1))}
            className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-white/10 disabled:opacity-30"
            style={{ border: "1px solid #1E1E2E" }}
          >
            <Icon name="chevron-right" size={13} color="#94A3B8" />
          </button>
        </div>
      </div>
    </div>
  );
}
