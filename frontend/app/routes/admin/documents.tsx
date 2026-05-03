import { Link, redirect, useSearchParams } from "react-router";
import { Icon } from "~/components/Icon";
import { createSupabaseClient, supabaseAdmin } from "~/services/supabase.server";
import { prisma } from "~/services/db.server";
import type { Route } from "./+types/documents";

export function meta() {
  return [{ title: "Admin — Documents" }];
}

function fmtBytes(b: number) {
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  READY:          { bg: "#34D39915", color: "#34D399" },
  PROCESSING:     { bg: "#FBBF2415", color: "#FBBF24" },
  PENDING_UPLOAD: { bg: "#60A5FA15", color: "#60A5FA" },
  FAILED:         { bg: "#F8717115", color: "#F87171" },
};

const CAT_COLORS: Record<string, string> = {
  Financial: "#FBBF24", Legal: "#F87171", Medical: "#60A5FA",
  Technical: "#A78BFA", Government: "#FB923C", Personal: "#34D399", Other: "#6366F1",
};

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.app_metadata?.is_admin) throw redirect("/dashboard", { headers });

  const url = new URL(request.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
  const perPage = 25;
  const q = url.searchParams.get("q") ?? "";
  const status = url.searchParams.get("status") ?? "";
  const userId = url.searchParams.get("userId") ?? "";

  // Use $queryRawUnsafe with status::text to avoid "operator does not exist: text = DocumentStatus".
  // safeStatus is whitelist-validated; q and userId are bound as $N params.
  const VALID_STATUSES = ['READY', 'PROCESSING', 'PENDING_UPLOAD', 'FAILED'];
  const safeStatus = VALID_STATUSES.includes(status.toUpperCase()) ? status.toUpperCase() : null;
  const offset = (page - 1) * perPage;

  const baseWhere = `WHERE 1=1`;
  const params: unknown[] = [];
  let whereClause = baseWhere;

  if (q) {
    params.push(`%${q}%`);
    whereClause += ` AND (d.title ILIKE $${params.length} OR d.filename ILIKE $${params.length})`;
  }
  if (safeStatus) {
    params.push(safeStatus);
    whereClause += ` AND d.status::text = $${params.length}`;
  }
  if (userId) {
    params.push(userId);
    whereClause += ` AND d.user_id = $${params.length}::uuid`;
  }

  const countParams = [...params];
  const countSql = `SELECT COUNT(*)::bigint AS count FROM documents d ${whereClause}`;

  params.push(perPage, offset);
  const docsSql = `
    SELECT
      d.id::text, d.title, d.filename, d.category, d.file_type,
      d.file_size::bigint, d.source, d.status::text, d.created_at, d.user_id::text
    FROM documents d
    ${whereClause}
    ORDER BY d.created_at DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}`;

  type DocRow = {
    id: string; title: string; filename: string | null; category: string;
    file_type: string; file_size: bigint; source: string; status: string;
    created_at: Date; user_id: string;
  };

  const [countRows, docs] = await Promise.all([
    prisma.$queryRawUnsafe<[{ count: bigint }]>(countSql, ...countParams),
    prisma.$queryRawUnsafe<DocRow[]>(docsSql, ...params),
  ]);
  const total = Number(countRows[0]?.count ?? 0);

  // Enrich user emails (batch, up to 20 unique users per page)
  const userIds = [...new Set(docs.map((d) => d.user_id))].slice(0, 20);
  const emailMap: Record<string, string> = {};
  try {
    for (const uid of userIds) {
      const { data } = await supabaseAdmin.auth.admin.getUserById(uid);
      if (data.user) {
        emailMap[uid] =
          data.user.user_metadata?.full_name ??
          data.user.email ??
          uid.slice(0, 8);
      }
    }
  } catch {
    // graceful fallback
  }

  return {
    docs: docs.map((d) => ({
      id: d.id,
      title: d.title,
      filename: d.filename ?? "",
      category: d.category,
      fileType: d.file_type,
      fileSize: Number(d.file_size),
      source: d.source,
      status: d.status,
      createdAt: d.created_at.toISOString(),
      userId: d.user_id,
      userDisplay: emailMap[d.user_id] ?? d.user_id.slice(0, 8),
    })),
    total,
    page,
    perPage,
    q,
    status,
    userId,
  };
}

export default function AdminDocuments({ loaderData }: Route.ComponentProps) {
  const { docs, total, page, perPage, q, status, userId } = loaderData;
  const [searchParams, setSearchParams] = useSearchParams();
  const totalPages = Math.ceil(total / perPage);

  function update(key: string, val: string) {
    const p = new URLSearchParams(searchParams);
    if (val) p.set(key, val); else p.delete(key);
    p.set("page", "1");
    setSearchParams(p);
  }

  const statuses = ["", "READY", "PROCESSING", "FAILED", "PENDING_UPLOAD"];

  return (
    <div className="flex flex-col gap-5 p-7" style={{ color: "#F1F5F9" }}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-semibold">Documents</h1>
          {userId && (
            <p className="mt-0.5 text-[12px]" style={{ color: "#64748B" }}>
              Filtered by user: {userId.slice(0, 8)}…
              <button type="button" onClick={() => update("userId", "")} className="ml-1.5" style={{ color: "#6366F1" }}>
                Clear
              </button>
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {/* Search */}
          <div
            className="flex h-9 w-60 items-center gap-2 rounded-lg px-3"
            style={{ background: "#111118", border: "1px solid #1E1E2E" }}
          >
            <Icon name="search" size={14} color="#64748B" />
            <input
              type="text"
              placeholder="Search documents…"
              defaultValue={q}
              onChange={(e) => update("q", e.target.value)}
              className="flex-1 bg-transparent text-[13px] text-white outline-none placeholder:text-text-muted"
            />
          </div>

          {/* Status filter */}
          <select
            value={status}
            onChange={(e) => update("status", e.target.value)}
            className="h-9 rounded-lg px-3 text-[13px] outline-none"
            style={{ background: "#111118", border: "1px solid #1E1E2E", color: "#94A3B8" }}
          >
            {statuses.map((s) => (
              <option key={s} value={s}>{s || "All Status"}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="flex flex-col rounded-xl overflow-hidden" style={{ border: "1px solid #1E1E2E" }}>
        <div
          className="grid items-center gap-4 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider"
          style={{
            gridTemplateColumns: "2.5fr 1.2fr 90px 80px 100px 120px",
            background: "#0A0A0F", color: "#64748B",
          }}
        >
          <span>Document</span>
          <span>Account</span>
          <span>Status</span>
          <span>Source</span>
          <span>Size</span>
          <span>Uploaded</span>
        </div>

        {docs.length === 0 ? (
          <div
            className="flex h-24 items-center justify-center text-[13px]"
            style={{ color: "#64748B", background: "#111118" }}
          >
            No documents found
          </div>
        ) : (
          docs.map((doc, i) => {
            const st = STATUS_STYLE[doc.status] ?? STATUS_STYLE.FAILED;
            const catColor = CAT_COLORS[doc.category] ?? "#6366F1";
            return (
              <div
                key={doc.id}
                className="grid items-center gap-4 px-4 py-3"
                style={{
                  gridTemplateColumns: "2.5fr 1.2fr 90px 80px 100px 120px",
                  background: "#111118",
                  borderTop: i > 0 ? "1px solid #1E1E2E" : undefined,
                }}
              >
                {/* Document */}
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{ background: `${catColor}15` }}
                  >
                    <Icon name="file-text" size={14} color={catColor} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{doc.title}</p>
                    {doc.filename && (
                      <p className="truncate text-[10px]" style={{ color: "#64748B" }}>{doc.filename}</p>
                    )}
                  </div>
                </div>

                {/* Account */}
                <Link
                  to={`/admin/accounts?q=${encodeURIComponent(doc.userDisplay)}`}
                  className="truncate text-[12px] transition-colors hover:underline"
                  style={{ color: "#94A3B8" }}
                >
                  {doc.userDisplay}
                </Link>

                {/* Status */}
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={st}
                >
                  {doc.status.charAt(0) + doc.status.slice(1).toLowerCase().replace("_", " ")}
                </span>

                {/* Source */}
                <span
                  className="rounded-full px-2 py-0.5 text-[11px]"
                  style={{ background: "#6366F115", color: "#A78BFA" }}
                >
                  {doc.source}
                </span>

                {/* Size */}
                <span className="text-[12px]" style={{ color: "#94A3B8" }}>
                  {fmtBytes(doc.fileSize)}
                </span>

                {/* Uploaded */}
                <span className="text-[12px]" style={{ color: "#94A3B8" }}>
                  {new Date(doc.createdAt).toLocaleDateString()}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-[12px]" style={{ color: "#64748B" }}>
        <span>
          Showing {Math.min((page - 1) * perPage + 1, total)}–{Math.min(page * perPage, total)} of {total.toLocaleString()} documents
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
