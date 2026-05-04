import { useState } from "react";
import {
  redirect,
  useLoaderData,
  useRevalidator,
  useOutletContext,
} from "react-router";
import { Icon } from "~/components/Icon";
import { createSupabaseClient } from "~/services/supabase.server";
import { prisma } from "~/services/db.server";
import type { Route } from "./+types/reindex";

export function meta() {
  return [{ title: "Admin — Reindex Jobs" }];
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
  const m = Math.floor(secs / 60);
  return `${m}m ${(secs % 60).toFixed(0)}s`;
}

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  PENDING: { bg: "#6366F115", color: "#94A3B8" },
  RUNNING: { bg: "#6366F115", color: "#6366F1" },
  PAUSED: { bg: "#FBBF2415", color: "#FBBF24" },
  CANCELLED: { bg: "#F8717115", color: "#F87171" },
  COMPLETED: { bg: "#34D39915", color: "#34D399" },
  FAILED: { bg: "#F8717115", color: "#F87171" },
};

type ReindexJobRow = {
  id: string;
  msg_id: bigint | null;
  run_label: string;
  triggered_by: string | null;
  triggered_email: string | null;
  status: string;
  total_docs: number;
  processed_docs: number;
  skipped_docs: number;
  failed_docs: number;
  total_tokens: bigint;
  control_signal: string | null;
  error_message: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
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
  const offset = (page - 1) * perPage;

  // Summary stats
  const [statsRaw] = await prisma.$queryRaw<
    [{ active: bigint; completed_total: bigint; failed_total: bigint }]
  >`
    SELECT
      COUNT(*) FILTER (WHERE status::text IN ('PENDING','RUNNING','PAUSED'))::bigint AS active,
      COUNT(*) FILTER (WHERE status::text = 'COMPLETED')::bigint AS completed_total,
      COUNT(*) FILTER (WHERE status::text = 'FAILED')::bigint    AS failed_total
    FROM reindex_job_runs
  `;

  const [countRow] = await prisma.$queryRaw<[{ total: bigint }]>`
    SELECT COUNT(*)::bigint AS total FROM reindex_job_runs
  `;

  // List with triggering user email joined from auth.users
  const jobs = await prisma.$queryRaw<ReindexJobRow[]>`
    SELECT
      r.id, r.msg_id, r.run_label, r.triggered_by,
      u.email AS triggered_email,
      r.status, r.total_docs, r.processed_docs, r.skipped_docs,
      r.failed_docs, r.total_tokens, r.control_signal,
      r.error_message, r.started_at, r.completed_at, r.created_at
    FROM reindex_job_runs r
    LEFT JOIN auth.users u ON u.id = r.triggered_by
    ORDER BY r.created_at DESC
    LIMIT ${perPage} OFFSET ${offset}
  `;

  const total = Number(countRow.total);
  const totalPages = Math.ceil(total / perPage);

  return {
    jobs: jobs.map((j) => ({
      ...j,
      msg_id: j.msg_id ? String(j.msg_id) : null,
      total_tokens: String(j.total_tokens),
      started_at: j.started_at ? j.started_at.toISOString() : null,
      completed_at: j.completed_at ? j.completed_at.toISOString() : null,
      created_at: j.created_at.toISOString(),
    })),
    stats: {
      active: Number(statsRaw.active),
      completed_total: Number(statsRaw.completed_total),
      failed_total: Number(statsRaw.failed_total),
    },
    pagination: { page, perPage, total, totalPages },
  };
}

export default function AdminReindexJobs() {
  const { jobs, stats, pagination } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const { accessToken } = useOutletContext<{ accessToken: string | null }>();
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  async function sendSignal(
    jobId: string,
    action: "pause" | "resume" | "cancel",
  ) {
    setLoadingId(jobId);
    setActionError(null);
    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
      const res = await fetch(`/api/jobs/reindex/${jobId}/${action}`, {
        method: "POST",
        headers,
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

  return (
    <div
      className="flex flex-col h-full overflow-hidden"
      style={{ background: "#0D0D14", color: "#F1F5F9" }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-8 py-5 shrink-0"
        style={{ borderBottom: "1px solid #1E1E2E" }}
      >
        <div>
          <h1 className="text-[22px] font-bold text-white">Reindex Jobs</h1>
          <p className="text-[13px] mt-0.5" style={{ color: "#64748B" }}>
            Monitor and control document re-embedding jobs
          </p>
        </div>
        <button
          type="button"
          onClick={revalidate}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors"
          style={{ background: "#1E1E2E", color: "#94A3B8" }}
        >
          <Icon name="refresh-cw" size={14} color="#94A3B8" />
          Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="px-8 py-5 shrink-0 grid grid-cols-3 gap-4">
        {[
          {
            label: "Active Jobs",
            value: stats.active,
            color: "#6366F1",
            icon: "loader",
          },
          {
            label: "Completed",
            value: stats.completed_total,
            color: "#34D399",
            icon: "check-circle",
          },
          {
            label: "Failed",
            value: stats.failed_total,
            color: "#F87171",
            icon: "alert-circle",
          },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-xl p-4 flex items-center gap-3"
            style={{ background: "#111118", border: "1px solid #1E1E2E" }}
          >
            <div
              className="w-9 h-9 flex items-center justify-center rounded-lg"
              style={{ background: `${s.color}15` }}
            >
              <Icon name={s.icon} size={18} color={s.color} />
            </div>
            <div>
              <p className="text-[22px] font-bold text-white leading-none">
                {s.value}
              </p>
              <p className="text-[12px] mt-0.5" style={{ color: "#64748B" }}>
                {s.label}
              </p>
            </div>
          </div>
        ))}
      </div>

      {actionError && (
        <div className="px-8 pb-3 text-[13px]" style={{ color: "#F87171" }}>
          {actionError}
        </div>
      )}

      {/* Table */}
      <div className="flex-1 overflow-auto px-8 pb-8">
        <div
          className="rounded-xl overflow-hidden"
          style={{ border: "1px solid #1E1E2E" }}
        >
          <table className="w-full text-[13px]">
            <thead>
              <tr
                style={{
                  background: "#111118",
                  borderBottom: "1px solid #1E1E2E",
                }}
              >
                {[
                  "Status",
                  "Progress",
                  "Triggered by",
                  "Started",
                  "Duration",
                  "Actions",
                ].map((h) => (
                  <th
                    key={h}
                    className="text-left px-4 py-3 font-medium"
                    style={{ color: "#64748B" }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {jobs.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="text-center py-10"
                    style={{ color: "#64748B" }}
                  >
                    No reindex jobs yet
                  </td>
                </tr>
              )}
              {jobs.map((job) => {
                const style = STATUS_STYLE[job.status] ?? {
                  bg: "#1E1E2E",
                  color: "#94A3B8",
                };
                const total = job.total_docs;
                const done = job.processed_docs;
                const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                const isActive = ["PENDING", "RUNNING"].includes(job.status);
                const isPaused = job.status === "PAUSED";
                const loading = loadingId === job.id;

                return (
                  <tr
                    key={job.id}
                    style={{ borderBottom: "1px solid #1E1E2E" }}
                    className="hover:bg-white/2 transition-colors"
                  >
                    {/* Status */}
                    <td className="px-4 py-3">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold"
                        style={{ background: style.bg, color: style.color }}
                      >
                        ● {job.status}
                      </span>
                      {job.run_label !== "manual" && (
                        <span
                          className="block text-[11px] mt-0.5"
                          style={{ color: "#64748B" }}
                        >
                          {job.run_label}
                        </span>
                      )}
                    </td>

                    {/* Progress */}
                    <td className="px-4 py-3 min-w-40">
                      {total > 0 ? (
                        <div className="flex flex-col gap-1">
                          <div
                            className="w-full h-1.5 rounded-full overflow-hidden"
                            style={{ background: "rgba(255,255,255,0.06)" }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                background: style.color,
                              }}
                            />
                          </div>
                          <span style={{ color: "#94A3B8" }}>
                            {done}/{total} ({pct}%)
                          </span>
                        </div>
                      ) : (
                        <span style={{ color: "#475569" }}>
                          {isActive ? "Counting…" : "—"}
                        </span>
                      )}
                    </td>

                    {/* Triggered by */}
                    <td className="px-4 py-3" style={{ color: "#94A3B8" }}>
                      {job.triggered_email ?? (
                        <span style={{ color: "#475569" }}>Service role</span>
                      )}
                    </td>

                    {/* Started */}
                    <td className="px-4 py-3" style={{ color: "#64748B" }}>
                      {timeAgo(job.started_at ?? job.created_at)}
                    </td>

                    {/* Duration */}
                    <td className="px-4 py-3" style={{ color: "#64748B" }}>
                      {elapsed(job.started_at, job.completed_at)}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {isActive && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => sendSignal(job.id, "pause")}
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors disabled:opacity-50"
                            style={{
                              background: "#FBBF2415",
                              color: "#FBBF24",
                            }}
                          >
                            Pause
                          </button>
                        )}
                        {isPaused && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => sendSignal(job.id, "resume")}
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors disabled:opacity-50"
                            style={{
                              background: "#6366F115",
                              color: "#6366F1",
                            }}
                          >
                            Resume
                          </button>
                        )}
                        {(isActive || isPaused) && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => sendSignal(job.id, "cancel")}
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors disabled:opacity-50"
                            style={{
                              background: "#F8717115",
                              color: "#F87171",
                            }}
                          >
                            Cancel
                          </button>
                        )}
                        {!isActive && !isPaused && (
                          <span style={{ color: "#334155" }}>—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between mt-4">
            <span className="text-[13px]" style={{ color: "#64748B" }}>
              {pagination.total} jobs · page {pagination.page} of{" "}
              {pagination.totalPages}
            </span>
            <div className="flex gap-2">
              {pagination.page > 1 && (
                <a
                  href={`?page=${pagination.page - 1}`}
                  className="px-3 py-1.5 rounded-lg text-[13px] font-medium"
                  style={{
                    background: "#111118",
                    color: "#94A3B8",
                    border: "1px solid #1E1E2E",
                  }}
                >
                  Previous
                </a>
              )}
              {pagination.page < pagination.totalPages && (
                <a
                  href={`?page=${pagination.page + 1}`}
                  className="px-3 py-1.5 rounded-lg text-[13px] font-medium"
                  style={{
                    background: "#111118",
                    color: "#94A3B8",
                    border: "1px solid #1E1E2E",
                  }}
                >
                  Next
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
