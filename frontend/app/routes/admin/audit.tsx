import { redirect, useSearchParams } from "react-router";
import { Icon } from "~/components/Icon";
import { createSupabaseClient, supabaseAdmin } from "~/services/supabase.server";
import { prisma } from "~/services/db.server";
import type { Route } from "./+types/audit";

export function meta() {
  return [{ title: "Admin — Audit Log" }];
}

// ── helpers ────────────────────────────────────────────────────────────────────

function fmtTs(iso: string) {
  const d = new Date(iso);
  return d.toISOString().replace("T", " ").slice(0, 19);
}

// Severity visual config
const SEV: Record<string, { bg: string; color: string; label: string }> = {
  success: { bg: "#34D39915", color: "#34D399", label: "Success" },
  error:   { bg: "#F8717115", color: "#F87171", label: "Error"   },
  warning: { bg: "#FBBF2415", color: "#FBBF24", label: "Warning" },
  admin:   { bg: "#A78BFA15", color: "#A78BFA", label: "Admin"   },
  notice:  { bg: "#60A5FA15", color: "#60A5FA", label: "Notice"  },
};

// Event type visual config
const EVT: Record<string, { bg: string; color: string }> = {
  document:    { bg: "#60A5FA15", color: "#60A5FA" },
  pipeline:    { bg: "#A78BFA15", color: "#A78BFA" },
  account:     { bg: "#34D39915", color: "#34D399" },
  admin:       { bg: "#F8717115", color: "#F87171" },
  integration: { bg: "#34D39915", color: "#34D399" },
  system:      { bg: "#FBBF2415", color: "#FBBF24" },
};

// ── loader ─────────────────────────────────────────────────────────────────────

type AuditRow = {
  timestamp: Date;
  severity: string;
  actor_id: string;
  event_type: string;
  description: string;
  target_id: string | null;
  target_label: string | null;
  ip_address: string | null;
};

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.app_metadata?.is_admin) throw redirect("/dashboard", { headers });

  const url = new URL(request.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
  const perPage = 30;
  const severity = url.searchParams.get("severity") ?? "";
  const eventType = url.searchParams.get("event_type") ?? "";
  const days = parseInt(url.searchParams.get("days") ?? "7", 10);

  const since = new Date(Date.now() - days * 86_400_000);
  const offset = (page - 1) * perPage;

  // Build where fragments for filters
  const severityFilter = severity ? `AND evt.severity = '${severity}'` : "";
  const eventTypeFilter = eventType ? `AND evt.event_type = '${eventType}'` : "";

  // Derive audit events from existing tables.
  // The audit_logs table (Prisma model) doesn't exist in the DB yet —
  // events are derived from documents + ingestion_jobs until it's migrated.
  const sql = `
    WITH evt AS (
      SELECT
        d.created_at                                       AS timestamp,
        'success'                                          AS severity,
        d.user_id::text                                    AS actor_id,
        'document'                                         AS event_type,
        'Document uploaded'                                AS description,
        d.id::text                                         AS target_id,
        'doc: ' || SUBSTRING(d.title, 1, 24)              AS target_label,
        NULL::text                                         AS ip_address
      FROM documents d
      WHERE d.created_at >= $1

      UNION ALL

      SELECT
        j.completed_at                                     AS timestamp,
        'success'                                          AS severity,
        d.user_id::text                                    AS actor_id,
        'pipeline'                                         AS event_type,
        'Document processed'                               AS description,
        j.id::text                                         AS target_id,
        'doc: ' || SUBSTRING(d.title, 1, 24)              AS target_label,
        NULL::text                                         AS ip_address
      FROM ingestion_jobs j
      JOIN documents d ON d.id = j.document_id
      WHERE j.status::text = 'COMPLETED'
        AND j.completed_at >= $1
        AND j.completed_at IS NOT NULL

      UNION ALL

      SELECT
        j.created_at                                       AS timestamp,
        'error'                                            AS severity,
        d.user_id::text                                    AS actor_id,
        'pipeline'                                         AS event_type,
        'Processing failed'                                AS description,
        j.id::text                                         AS target_id,
        'job: ' || SUBSTRING(j.id::text, 1, 8) || '…'    AS target_label,
        NULL::text                                         AS ip_address
      FROM ingestion_jobs j
      JOIN documents d ON d.id = j.document_id
      WHERE j.status::text = 'FAILED'
        AND j.created_at >= $1
    )
    SELECT * FROM evt
    WHERE 1=1
      ${severityFilter}
      ${eventTypeFilter}
    ORDER BY timestamp DESC
    LIMIT $2 OFFSET $3
  `;

  const countSql = `
    WITH evt AS (
      SELECT 'success' AS severity, 'document' AS event_type
      FROM documents WHERE created_at >= $1
      UNION ALL
      SELECT 'success', 'pipeline'
      FROM ingestion_jobs j
      WHERE j.status::text = 'COMPLETED' AND j.completed_at >= $1 AND j.completed_at IS NOT NULL
      UNION ALL
      SELECT 'error', 'pipeline'
      FROM ingestion_jobs j
      WHERE j.status::text = 'FAILED' AND j.created_at >= $1
    )
    SELECT COUNT(*)::bigint AS count FROM evt
    WHERE 1=1
      ${severityFilter}
      ${eventTypeFilter}
  `;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRawUnsafe<AuditRow[]>(sql, since, perPage, offset),
    prisma.$queryRawUnsafe<[{ count: bigint }]>(countSql, since),
  ]);

  const total = Number(countRows[0]?.count ?? 0);

  // Enrich unique actor IDs with emails (cap at 20)
  const actorIds = [...new Set(rows.map((r) => r.actor_id))].slice(0, 20);
  const actorMap: Record<string, string> = {};
  try {
    for (const uid of actorIds) {
      const { data } = await supabaseAdmin.auth.admin.getUserById(uid);
      if (data.user) {
        actorMap[uid] =
          data.user.user_metadata?.full_name ??
          data.user.email ??
          uid.slice(0, 8);
      }
    }
  } catch {
    // graceful fallback — actor shows as truncated UUID
  }

  return {
    events: rows.map((r) => ({
      timestamp: r.timestamp.toISOString(),
      severity: r.severity,
      actorId: r.actor_id,
      actorLabel: actorMap[r.actor_id] ?? r.actor_id.slice(0, 8),
      eventType: r.event_type,
      description: r.description,
      targetId: r.target_id ?? "",
      targetLabel: r.target_label ?? "",
      ipAddress: r.ip_address ?? "",
    })),
    total,
    page,
    perPage,
    severity,
    eventType,
    days,
  };
}

// ── page ───────────────────────────────────────────────────────────────────────

export default function AdminAudit({ loaderData }: Route.ComponentProps) {
  const { events, total, page, perPage, severity, eventType, days } = loaderData;
  const [, setSearchParams] = useSearchParams();
  const totalPages = Math.ceil(total / perPage);

  function update(key: string, val: string) {
    setSearchParams((p) => {
      const next = new URLSearchParams(p);
      if (val) next.set(key, val); else next.delete(key);
      next.set("page", "1");
      return next;
    });
  }

  const DATE_OPTIONS = [
    { label: "Last 24h", value: "1" },
    { label: "Last 7 days", value: "7" },
    { label: "Last 30 days", value: "30" },
    { label: "Last 90 days", value: "90" },
  ];

  const SEV_OPTIONS = [
    { label: "All Severity", value: "" },
    { label: "Success", value: "success" },
    { label: "Error", value: "error" },
    { label: "Warning", value: "warning" },
    { label: "Admin", value: "admin" },
    { label: "Notice", value: "notice" },
  ];

  const EVT_OPTIONS = [
    { label: "All Types", value: "" },
    { label: "Document", value: "document" },
    { label: "Pipeline", value: "pipeline" },
    { label: "Account", value: "account" },
    { label: "Admin", value: "admin" },
    { label: "Integration", value: "integration" },
  ];

  const selectStyle = {
    background: "#111118",
    border: "1px solid #1E1E2E",
    color: "#94A3B8",
    height: 34,
    borderRadius: 8,
    padding: "0 12px",
    fontSize: 12,
    outline: "none",
  } as React.CSSProperties;

  return (
    <div className="flex flex-col gap-5 p-8" style={{ color: "#F1F5F9" }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-semibold">Audit Log</h1>
        <button
          type="button"
          className="flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-medium transition-colors hover:bg-white/5"
          style={{ border: "1px solid #1E1E2E", color: "#94A3B8" }}
        >
          <Icon name="download" size={14} color="#94A3B8" />
          Export Log
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <select style={selectStyle} value={severity} onChange={(e) => update("severity", e.target.value)}>
          {SEV_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select style={selectStyle} value={eventType} onChange={(e) => update("event_type", e.target.value)}>
          {EVT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select style={selectStyle} value={String(days)} onChange={(e) => update("days", e.target.value)}>
          {DATE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {(severity || eventType || days !== 7) && (
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="text-[12px] transition-colors hover:underline"
            style={{ color: "#6366F1" }}
          >
            Clear filters
          </button>
        )}
        <span className="ml-auto text-[12px]" style={{ color: "#64748B" }}>
          {total.toLocaleString()} events
        </span>
      </div>

      {/* Table */}
      <div
        className="flex flex-col overflow-hidden rounded-xl"
        style={{ border: "1px solid #1E1E2E" }}
      >
        {/* thead */}
        <div
          className="grid items-center gap-4 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider"
          style={{
            gridTemplateColumns: "160px 80px 140px 1fr 180px 120px",
            background: "#1A1A24",
            color: "#64748B",
          }}
        >
          <span>Timestamp</span>
          <span>Severity</span>
          <span>Actor</span>
          <span>Event</span>
          <span>Target</span>
          <span>IP Address</span>
        </div>

        {events.length === 0 ? (
          <div
            className="flex h-32 items-center justify-center text-[13px]"
            style={{ color: "#64748B", background: "#111118" }}
          >
            No events in the selected period
          </div>
        ) : (
          events.map((ev: typeof events[0], i: number) => {
            const sev = SEV[ev.severity] ?? SEV.notice;
            const evt = EVT[ev.eventType] ?? EVT.document;
            const borderColor = sev.color;
            return (
              <div
                key={`${ev.timestamp}-${i}`}
                className="grid items-center gap-4 px-4 py-2.5"
                style={{
                  gridTemplateColumns: "160px 80px 140px 1fr 180px 120px",
                  background: "#111118",
                  borderTop: i > 0 ? "1px solid #1E1E2E" : undefined,
                  borderLeft: `3px solid ${borderColor}22`,
                }}
              >
                {/* Timestamp */}
                <span
                  className="font-mono text-[11px]"
                  style={{ color: "#64748B" }}
                >
                  {fmtTs(ev.timestamp)}
                </span>

                {/* Severity */}
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{ background: sev.bg, color: sev.color }}
                >
                  {sev.label}
                </span>

                {/* Actor */}
                <span className="truncate text-[12px]" style={{ color: "#94A3B8" }}>
                  {ev.actorLabel}
                </span>

                {/* Event */}
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{ background: evt.bg, color: evt.color }}
                  >
                    {ev.eventType}
                  </span>
                  <span className="truncate text-[13px] font-medium">
                    {ev.description}
                  </span>
                </div>

                {/* Target */}
                <span
                  className="truncate font-mono text-[11px]"
                  style={{ color: "#64748B" }}
                  title={ev.targetId}
                >
                  {ev.targetLabel || ev.targetId?.slice(0, 16) || "—"}
                </span>

                {/* IP */}
                <span className="font-mono text-[11px]" style={{ color: "#64748B" }}>
                  {ev.ipAddress || "—"}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-[12px]" style={{ color: "#64748B" }}>
        <span>
          Showing {Math.min((page - 1) * perPage + 1, total)}–{Math.min(page * perPage, total)} of {total.toLocaleString()}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => update("page", String(page - 1))}
            className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-white/10 disabled:opacity-30"
            style={{ border: "1px solid #1E1E2E" }}
          >
            <Icon name="chevron-left" size={13} color="#94A3B8" />
          </button>
          {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => update("page", String(p))}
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
            onClick={() => update("page", String(page + 1))}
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
