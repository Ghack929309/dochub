import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate, useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import {
  deleteDocument,
  updateDocument,
  fetchJobStatus,
  fetchDocumentUrl,
} from "~/services/api";
import type { Route } from "./+types/document-detail";

export function meta() {
  return [{ title: "Document Detail - DocOrganizer" }];
}

/* ── Helpers ─────────────────────────────────────────── */

const CATEGORY_STYLE: Record<
  string,
  { icon: string; color: string; bg: string }
> = {
  Financial: { icon: "receipt", color: "#FBBF24", bg: "#FBBF2420" },
  Tax: { icon: "receipt", color: "#FBBF24", bg: "#FBBF2420" },
  Banking: { icon: "landmark", color: "#34D399", bg: "#34D39920" },
  Legal: { icon: "scale", color: "#F87171", bg: "#F8717120" },
  Medical: { icon: "heart-pulse", color: "#60A5FA", bg: "#60A5FA20" },
  Employment: { icon: "briefcase", color: "#A78BFA", bg: "#A78BFA20" },
  Government: { icon: "building-2", color: "#FB923C", bg: "#FB923C20" },
  Receipts: { icon: "shopping-bag", color: "#94A3B8", bg: "#94A3B820" },
  Other: { icon: "file-text", color: "#6366F1", bg: "#6366F120" },
};
function getCat(category: string) {
  return CATEGORY_STYLE[category] ?? CATEGORY_STYLE.Other;
}

const CATEGORIES = [
  "Tax",
  "Banking",
  "Legal",
  "Medical",
  "Employment",
  "Government",
  "Receipts",
  "Other",
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; color: string; bg: string }> = {
    READY: { label: "Ready", color: "#34D399", bg: "#34D39918" },
    PROCESSING: { label: "Processing", color: "#FBBF24", bg: "#FBBF2418" },
    PENDING_UPLOAD: { label: "Uploading", color: "#60A5FA", bg: "#60A5FA18" },
    FAILED: { label: "Failed", color: "#F87171", bg: "#F8717118" },
  };
  const s = map[status] ?? map.READY;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
      style={{ color: s.color, backgroundColor: s.bg }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ backgroundColor: s.color }}
      />
      {s.label}
    </span>
  );
}

/* ── Loader ──────────────────────────────────────────── */

export async function loader({ request, params }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { document: null };

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!params.id || !uuidRegex.test(params.id)) return { document: null };

  const doc = await prisma.document.findFirst({
    where: { id: params.id, userId: user.id },
    select: {
      id: true,
      title: true,
      filename: true,
      category: true,
      categoryColor: true,
      icon: true,
      fileType: true,
      fileSize: true,
      contentType: true,
      source: true,
      status: true,
      summary: true,
      tags: true,
      confidence: true,
      documentType: true,
      issuingOrg: true,
      documentDate: true,
      createdAt: true,
    },
  });

  if (!doc) return { document: null };

  return {
    document: {
      ...doc,
      fileSize: Number(doc.fileSize),
      createdAt: doc.createdAt.toISOString(),
      documentDate: doc.documentDate?.toISOString() ?? null,
    },
  };
}

/* ── Component ───────────────────────────────────────── */

export default function DocumentDetail({ loaderData }: Route.ComponentProps) {
  const { document: doc } = loaderData;
  const navigate = useNavigate();
  const { accessToken } = useOutletContext<{ accessToken: string }>();

  const [jobLabel, setJobLabel] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showRecatSheet, setShowRecatSheet] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [docxReady, setDocxReady] = useState(false);
  const docxContainerRef = useRef<HTMLDivElement>(null);

  const isProcessing =
    doc?.status === "PROCESSING" || doc?.status === "PENDING_UPLOAD";
  const isPdf =
    doc?.contentType === "application/pdf" || doc?.fileType === "PDF";
  const isImage = doc?.contentType?.startsWith("image/");
  const isDocx =
    doc?.contentType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    doc?.filename?.toLowerCase().endsWith(".docx");
  const isText =
    !isPdf &&
    !isImage &&
    !isDocx &&
    (doc?.contentType?.startsWith("text/") ||
      /\.(txt|csv|json|xml|md|log|yml|yaml|ini|conf|sh|py|js|ts|html|css)$/i.test(
        doc?.filename ?? "",
      ));

  // Fetch presigned URL for document preview / download
  useEffect(() => {
    if (!doc || !accessToken || isProcessing) return;
    let cancelled = false;
    setLoadingUrl(true);
    fetchDocumentUrl(accessToken, doc.id)
      .then((r) => {
        if (!cancelled) setFileUrl(r.url);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingUrl(false);
      });
    return () => {
      cancelled = true;
    };
  }, [doc?.id, accessToken, isProcessing]);

  // Render DOCX or fetch text content when URL is ready
  useEffect(() => {
    if (!fileUrl || !doc) return;
    let cancelled = false;

    if (isDocx && docxContainerRef.current) {
      const container = docxContainerRef.current;
      import("docx-preview")
        .then(({ renderAsync }) =>
          fetch(fileUrl)
            .then((r) => r.arrayBuffer())
            .then((buf) => {
              if (cancelled || !container) return;
              while (container.firstChild) container.firstChild.remove();
              return renderAsync(buf, container, undefined, {
                className: "docx-preview",
                inWrapper: true,
                ignoreWidth: true,
                ignoreHeight: true,
                renderHeaders: false,
                renderFooters: false,
              });
            }),
        )
        .then(() => {
          if (!cancelled) setDocxReady(true);
        })
        .catch(() => {});
    } else if (isText) {
      fetch(fileUrl)
        .then((r) => r.text())
        .then((txt) => {
          if (!cancelled) setTextContent(txt.slice(0, 50_000));
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [fileUrl, isDocx, isText, doc?.id]);

  // Poll job status when document is processing
  useEffect(() => {
    if (!isProcessing || !doc || !accessToken) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const job = await fetchJobStatus(accessToken, doc.id);
        if (cancelled) return;
        if (job.status === "COMPLETED") {
          setJobLabel("Done — reloading...");
          setTimeout(() => navigate(0), 500);
          return;
        }
        if (job.status === "FAILED") {
          setJobLabel(`Failed: ${job.error_message ?? "unknown error"}`);
          return;
        }
        setJobLabel(job.status === "IN_PROGRESS" ? "Analyzing..." : "Queued");
      } catch {
        // job endpoint may 404 if no job yet
      }
    };

    poll();
    const interval = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isProcessing, doc?.id, accessToken]);

  const handleDelete = useCallback(async () => {
    if (!doc || !accessToken || deleting) return;
    if (!confirm("Delete this document permanently?")) return;
    setDeleting(true);
    try {
      await deleteDocument(accessToken, doc.id);
      navigate("/documents");
    } catch {
      setDeleting(false);
      alert("Failed to delete document");
    }
  }, [doc, accessToken, deleting, navigate]);

  const handleRecategorize = useCallback(async () => {
    if (!doc || !accessToken || !newCategory) return;
    try {
      await updateDocument(accessToken, doc.id, { category: newCategory });
      setShowRecatSheet(false);
      navigate(0);
    } catch {
      alert("Failed to update category");
    }
  }, [doc, accessToken, newCategory, navigate]);

  const handleDownload = useCallback(() => {
    if (!fileUrl) return;
    const a = document.createElement("a");
    a.href = fileUrl;
    a.download = doc?.filename ?? "document";
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.click();
  }, [fileUrl, doc?.filename]);

  /* ── Not Found ─── */
  if (!doc) {
    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-surface flex items-center justify-center">
          <Icon name="file-x" size={32} color="#475569" />
        </div>
        <p className="text-text-secondary text-sm">Document not found</p>
        <Link
          to="/documents"
          className="text-accent text-sm font-medium flex items-center gap-1.5"
        >
          <Icon name="arrow-left" size={14} color="#6366F1" />
          Back to documents
        </Link>
      </div>
    );
  }

  const cat = getCat(doc.category);
  const confidencePct = doc.confidence
    ? Math.round(doc.confidence * 100)
    : null;

  return (
    <div className="min-h-screen bg-bg flex flex-col">
      {/* ── Header ─── */}
      <div className="flex items-center gap-3 h-14 px-4 bg-bg/80 backdrop-blur-sm sticky top-0 z-20 border-b border-border/50">
        <Link
          to="/documents"
          className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center shrink-0"
        >
          <Icon name="arrow-left" size={18} color="#F1F5F9" />
        </Link>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-text-primary truncate">
            {doc.title}
          </p>
          <p className="text-[11px] text-text-muted truncate">{doc.filename}</p>
        </div>
        <StatusBadge status={doc.status} />
      </div>

      {/* ── Preview Area ─── */}
      <div className="relative bg-surface mx-4 mt-4 rounded-2xl overflow-hidden">
        {isProcessing ? (
          <div className="h-[260px] flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-medium text-accent">
              {jobLabel ?? "Processing..."}
            </p>
            <p className="text-[11px] text-text-muted">
              Your document is being analyzed by AI
            </p>
          </div>
        ) : loadingUrl ? (
          <div className="h-[260px] flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-accent/40 border-t-accent rounded-full animate-spin" />
          </div>
        ) : fileUrl && isPdf ? (
          <div className="relative h-[300px]">
            <iframe
              src={`${fileUrl}#toolbar=0&navpanes=0&zoom=page-width`}
              className="w-full h-full border-0"
              title="Document preview"
            />
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-bg/80 backdrop-blur-sm flex items-center justify-center"
            >
              <Icon name="external-link" size={16} color="#F1F5F9" />
            </a>
          </div>
        ) : fileUrl && isImage ? (
          <div className="relative">
            <img
              src={fileUrl}
              alt={doc.title}
              className="w-full max-h-[300px] object-contain"
            />
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-bg/80 backdrop-blur-sm flex items-center justify-center"
            >
              <Icon name="external-link" size={16} color="#F1F5F9" />
            </a>
          </div>
        ) : fileUrl && isDocx ? (
          <div className="relative">
            {!docxReady && (
              <div className="h-[260px] flex flex-col items-center justify-center gap-2">
                <div className="w-8 h-8 border-2 border-accent/40 border-t-accent rounded-full animate-spin" />
                <p className="text-xs text-text-muted">Rendering document…</p>
              </div>
            )}
            <div
              ref={docxContainerRef}
              className={`max-h-[350px] overflow-auto bg-white rounded-2xl [&_.docx-wrapper]:!bg-white [&_.docx-wrapper]:!p-4 [&_.docx-wrapper]:!shadow-none [&_.docx-wrapper]:!w-full [&_.docx-wrapper>section]:!w-full [&_.docx-wrapper>section]:!max-w-full [&_.docx-wrapper>section]:!box-border [&_.docx-wrapper>section]:!overflow-hidden${docxReady ? "" : " hidden"}`}
            />
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-bg/80 backdrop-blur-sm flex items-center justify-center z-10"
            >
              <Icon name="external-link" size={16} color="#F1F5F9" />
            </a>
          </div>
        ) : fileUrl && isText && textContent !== null ? (
          <div className="relative">
            <pre className="max-h-[350px] overflow-auto p-4 text-xs text-text-primary font-mono whitespace-pre-wrap break-words leading-relaxed">
              {textContent}
            </pre>
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-bg/80 backdrop-blur-sm flex items-center justify-center"
            >
              <Icon name="external-link" size={16} color="#F1F5F9" />
            </a>
          </div>
        ) : (
          <div className="h-[200px] flex flex-col items-center justify-center gap-3">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: cat.bg }}
            >
              <Icon name={cat.icon} size={28} color={cat.color} />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-text-primary">
                {doc.fileType} Document
              </p>
              <p className="text-[11px] text-text-muted mt-0.5">
                {formatFileSize(doc.fileSize)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── Content ─── */}
      <div className="flex-1 flex flex-col gap-5 px-4 pt-5 pb-8">
        {/* Category + Confidence row */}
        <div className="flex gap-3">
          <div
            className="flex-1 flex items-center gap-3 rounded-2xl p-3.5"
            style={{ backgroundColor: cat.bg }}
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${cat.color}20` }}
            >
              <Icon name={cat.icon} size={20} color={cat.color} />
            </div>
            <div>
              <p className="text-[11px] text-text-secondary">Category</p>
              <p className="text-sm font-bold" style={{ color: cat.color }}>
                {doc.category}
              </p>
            </div>
          </div>
          {confidencePct !== null && (
            <div className="w-[100px] flex flex-col items-center justify-center rounded-2xl bg-surface p-3.5">
              <p className="text-[11px] text-text-secondary">Confidence</p>
              <p
                className="text-xl font-bold"
                style={{
                  color:
                    confidencePct >= 80
                      ? "#34D399"
                      : confidencePct >= 50
                        ? "#FBBF24"
                        : "#F87171",
                }}
              >
                {confidencePct}%
              </p>
            </div>
          )}
        </div>

        {/* AI Summary */}
        {doc.summary && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Icon name="sparkles" size={14} color="#A78BFA" />
              <span className="text-xs font-semibold text-accent-light">
                AI Summary
              </span>
            </div>
            <div className="bg-surface rounded-2xl p-4">
              <p className="text-[13px] text-text-secondary leading-relaxed">
                {doc.summary}
              </p>
            </div>
          </div>
        )}

        {/* Tags */}
        {doc.tags && doc.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {doc.tags.map((tag) => (
              <span
                key={tag}
                className="flex items-center gap-1.5 bg-surface rounded-full px-3 py-1.5 text-xs font-medium text-text-primary"
              >
                <Icon name="hash" size={11} color="#475569" />
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Details Grid */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
            Details
          </span>
          <div className="bg-surface rounded-2xl overflow-hidden divide-y divide-border/50">
            {[
              {
                icon: "file-text",
                label: "Filename",
                value: doc.filename ?? "—",
              },
              {
                icon: "tag",
                label: "Type",
                value: doc.documentType ?? doc.fileType,
              },
              {
                icon: "hard-drive",
                label: "Size",
                value: formatFileSize(doc.fileSize),
              },
              {
                icon: "cloud",
                label: "Source",
                value: doc.source,
              },
              {
                icon: "calendar",
                label: "Uploaded",
                value: formatDate(new Date(doc.createdAt)),
              },
              ...(doc.documentDate
                ? [
                    {
                      icon: "calendar",
                      label: "Document Date",
                      value: formatDate(new Date(doc.documentDate)),
                    },
                  ]
                : []),
              ...(doc.issuingOrg
                ? [
                    {
                      icon: "building-2",
                      label: "Issuing Org",
                      value: doc.issuingOrg,
                    },
                  ]
                : []),
            ].map((field) => (
              <div
                key={field.label}
                className="flex items-center gap-3 px-4 py-3.5"
              >
                <Icon name={field.icon} size={15} color="#475569" />
                <span className="text-[13px] text-text-secondary flex-1">
                  {field.label}
                </span>
                <span className="text-[13px] font-medium text-text-primary text-right max-w-[55%] truncate">
                  {field.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Feedback Row */}
        <div className="flex items-center justify-between bg-surface rounded-2xl px-4 py-3.5">
          <span className="text-[13px] font-medium text-text-secondary">
            Is this categorization correct?
          </span>
          <div className="flex items-center gap-3">
            <button className="w-9 h-9 rounded-xl bg-[#34D39918] flex items-center justify-center active:scale-95 transition-transform">
              <Icon name="thumbs-up" size={18} color="#34D399" />
            </button>
            <button
              onClick={() => setShowRecatSheet(true)}
              className="w-9 h-9 rounded-xl bg-[#F8717118] flex items-center justify-center active:scale-95 transition-transform"
            >
              <Icon name="thumbs-down" size={18} color="#F87171" />
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2.5 pt-2">
          {fileUrl && (
            <button
              onClick={() => window.open(fileUrl, "_blank", "noopener")}
              className="flex items-center justify-center gap-2.5 h-[50px] rounded-2xl bg-accent active:opacity-90 transition-opacity"
            >
              <Icon name="eye" size={18} color="#FFFFFF" />
              <span className="text-[15px] font-semibold text-white">
                View Document
              </span>
            </button>
          )}
          <button
            onClick={handleDownload}
            disabled={!fileUrl}
            className="flex items-center justify-center gap-2.5 h-[50px] rounded-2xl border-[1.5px] border-accent disabled:opacity-40 active:opacity-80 transition-opacity"
          >
            <Icon name="download" size={18} color="#6366F1" />
            <span className="text-[15px] font-semibold text-accent">
              Download
            </span>
          </button>
          <div className="flex gap-2.5">
            <button className="flex-1 flex items-center justify-center gap-2 h-[50px] rounded-2xl border-[1.5px] border-border active:bg-surface transition-colors">
              <Icon name="share" size={18} color="#94A3B8" />
              <span className="text-[15px] font-semibold text-text-secondary">
                Share
              </span>
            </button>
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="flex-1 flex items-center justify-center gap-2 h-[50px] rounded-2xl border-[1.5px] border-red-500/30 active:bg-red-500/10 transition-colors disabled:opacity-50"
            >
              <Icon name="trash-2" size={18} color="#F87171" />
              <span className="text-[15px] font-semibold text-red-400">
                {deleting ? "Deleting..." : "Delete"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Recategorization Bottom Sheet ─── */}
      {showRecatSheet && (
        <>
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
            onClick={() => setShowRecatSheet(false)}
          />
          <div className="fixed bottom-0 left-0 right-0 bg-surface rounded-t-3xl z-50 p-5 pb-8 animate-slide-up">
            <div className="w-10 h-1 bg-border rounded-full mx-auto mb-5" />
            <h3 className="text-lg font-bold text-text-primary mb-1">
              Recategorize Document
            </h3>
            <p className="text-sm text-text-secondary mb-5">
              Select the correct category for this document
            </p>
            <div className="flex flex-wrap gap-2 mb-6">
              {CATEGORIES.map((cat) => {
                const style = getCat(cat);
                const selected = newCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setNewCategory(cat)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all"
                    style={{
                      backgroundColor: selected
                        ? style.bg
                        : "var(--color-surface-2)",
                      borderColor: selected
                        ? style.color
                        : "var(--color-border)",
                      color: selected
                        ? style.color
                        : "var(--color-text-secondary)",
                    }}
                  >
                    <Icon
                      name={style.icon}
                      size={15}
                      color={selected ? style.color : "#475569"}
                    />
                    {cat}
                  </button>
                );
              })}
            </div>
            <button
              onClick={handleRecategorize}
              disabled={!newCategory}
              className="w-full h-[50px] rounded-2xl bg-accent flex items-center justify-center disabled:opacity-40 active:opacity-90 transition-opacity"
            >
              <span className="text-[15px] font-semibold text-white">
                Update Category
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
