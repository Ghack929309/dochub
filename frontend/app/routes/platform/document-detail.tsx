import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useOutletContext } from "react-router";
import type { User } from "@supabase/supabase-js";
import { Icon } from "~/components/Icon";
import type { ChatBbox, CitationBboxHandler } from "~/types/chat";
import { prisma } from "~/services/db.server";
import {
  deleteDocument,
  updateDocument,
  fetchJobStatus,
  fetchDocumentUrl,
  reprocessDocument,
} from "~/services/api";
import { getConfidenceMeta } from "~/utils/confidence";
import { formatDateTime } from "~/utils/date";
import type { Route } from "./+types/document-detail";
import { BackButton } from "~/components/backButton";
import { DocumentChatFloating } from "~/components/DocumentChatFloating";
import { authService } from "~/services/auth";

export function meta() {
  return [
    { title: "Document Detail - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

/* ── Helpers ─────────────────────────────────────────── */

const CATEGORY_STYLE: Record<
  string,
  { icon: string; color: string; bg: string }
> = {
  Financial: { icon: "wallet", color: "#FBBF24", bg: "#FBBF2420" },
  Tax: { icon: "receipt", color: "#FBBF24", bg: "#FBBF2420" },
  Banking: { icon: "landmark", color: "#34D399", bg: "#34D39920" },
  Legal: { icon: "scale", color: "#F87171", bg: "#F8717120" },
  Medical: { icon: "heart-pulse", color: "#60A5FA", bg: "#60A5FA20" },
  Technical: { icon: "cpu", color: "#A78BFA", bg: "#A78BFA20" },
  Educational: { icon: "book-open", color: "#34D399", bg: "#34D39920" },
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
  const user = await authService.requireAuth(request);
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
  const { user, accessToken } = useOutletContext<{
    user: User;
    accessToken: string | null;
  }>();

  const [jobLabel, setJobLabel] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [showRecatSheet, setShowRecatSheet] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [docxReady, setDocxReady] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);
  const docxContainerRef = useRef<HTMLDivElement>(null);

  // ── Bbox highlight state ───────────────────────────────────────────────
  // Separation of concerns:
  //   `iframeSrcPage` — which page the iframe is currently loaded to.
  //                     Changing this value causes the iframe to remount
  //                     (via the `key` prop) and reload to that page.
  //   `activeBbox`    — the currently displayed highlight.  Only set AFTER
  //                     the iframe has finished loading, preventing the
  //                     "highlight on a blank frame" race condition.
  //   `pendingBbox`   — stored while the iframe is loading a new page;
  //                     promoted to `activeBbox` in the iframe's onLoad.
  //   `bboxSeq`       — increments on every citation click so the CSS
  //                     animation re-fires even when the same region is
  //                     clicked twice.

  interface ActiveBbox {
    page: number;
    /**
     * Per-doc-item boxes to render. When the chunk has multiple sub-bboxes
     * (e.g. one per paragraph or table cell), we render each separately so
     * the highlight pinpoints the actual text regions instead of one huge
     * union covering most of the page.
     */
    boxes: ChatBbox[];
    pageW: number | null;
    pageH: number | null;
    seq: number;
  }

  const [iframeSrcPage, setIframeSrcPage] = useState<number | null>(null);
  const [activeBbox, setActiveBbox] = useState<ActiveBbox | null>(null);
  const pendingBboxRef = useRef<ActiveBbox | null>(null);
  const bboxSeqRef = useRef(0);

  const handleCitationBbox = useCallback<CitationBboxHandler>(
    (loc) => {
      bboxSeqRef.current += 1;

      // Prefer per-doc-item bboxes when they pinpoint multiple regions.
      // The chunk's top-level `bbox` is the *union* of all source_bboxes,
      // so it almost always covers more than the actual answer location.
      // Only fall back to the union when source_bboxes is empty or trivial.
      const onPage = (loc.source_bboxes ?? [])
        .filter((sb) => sb.page === loc.page)
        .map((sb) => sb.bbox);
      const boxes = onPage.length > 0 ? onPage : [loc.bbox];

      const next: ActiveBbox = {
        page: loc.page,
        boxes,
        pageW: loc.page_w ?? null,
        pageH: loc.page_h ?? null,
        seq: bboxSeqRef.current,
      };

      if (loc.page !== iframeSrcPage) {
        // Different page — reload iframe, queue the highlight for after load
        pendingBboxRef.current = next;
        setActiveBbox(null);
        setIframeSrcPage(loc.page);
      } else {
        // Same page already loaded — activate the highlight immediately
        setActiveBbox(next);
      }
    },
    [iframeSrcPage],
  );

  const handleIframeLoad = useCallback(() => {
    if (pendingBboxRef.current) {
      setActiveBbox(pendingBboxRef.current);
      pendingBboxRef.current = null;
    }
  }, []);

  // Auto-dismiss highlight after 8 s
  useEffect(() => {
    if (!activeBbox) return;
    const t = window.setTimeout(() => setActiveBbox(null), 8000);
    return () => window.clearTimeout(t);
  }, [activeBbox?.seq]); // depend on seq so timer resets on every new click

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

  useEffect(() => {
    if (!shareCopied) return;
    const timeout = window.setTimeout(() => setShareCopied(false), 2000);
    return () => window.clearTimeout(timeout);
  }, [shareCopied]);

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

  const handleShare = useCallback(async () => {
    if (!doc || !fileUrl || sharing) return;
    setSharing(true);
    try {
      if (navigator.share) {
        await navigator.share({
          title: doc.title,
          text: doc.summary ?? doc.filename ?? doc.title,
          url: fileUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fileUrl);
        setShareCopied(true);
      } else {
        window.open(fileUrl, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fileUrl);
        setShareCopied(true);
      }
    } finally {
      setSharing(false);
    }
  }, [doc, fileUrl, sharing]);

  /* ── Not Found ─── */
  if (!doc) {
    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-surface flex items-center justify-center">
          <Icon name="file-x" size={32} color="#475569" />
        </div>
        <p className="text-text-secondary text-sm">Document not found</p>
        <BackButton />
      </div>
    );
  }

  const cat = getCat(doc.category);
  const confidence = getConfidenceMeta(doc.confidence);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <div className="flex items-center gap-3 h-14 lg:h-20 shrink-0 px-4 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full bg-bg/95 backdrop-blur-sm border-b border-border/50">
        <BackButton />
        <div className="flex-1 min-w-0">
          <p className="text-sm lg:text-[22px] lg:font-bold font-semibold text-text-primary truncate">
            {doc.title}
          </p>
          <p className="text-[11px] lg:text-[13px] text-text-muted truncate">
            {doc.filename}
          </p>
        </div>
        {(doc.status === "READY" || doc.status === "FAILED") && (
          <button
            onClick={async () => {
              if (reprocessing) return;
              if (
                !confirm(
                  "Reprocess this document? AI will re-analyze it from scratch.",
                )
              )
                return;
              setReprocessing(true);
              if (!accessToken) {
                setReprocessing(false);
                alert("You must be signed in to reprocess this document");
                return;
              }
              try {
                await reprocessDocument(accessToken, doc.id);
                navigate(0);
              } catch {
                setReprocessing(false);
                alert("Failed to reprocess document");
              }
            }}
            disabled={reprocessing}
            className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40"
            aria-label="Reprocess document"
          >
            <Icon
              name="refresh-cw"
              size={16}
              color="#94A3B8"
              className={reprocessing ? "animate-spin" : ""}
            />
          </button>
        )}
        {doc.status === "READY" && (
          // Mobile only — desktop uses the floating panel
          <button
            type="button"
            onClick={() => navigate(`/documents/${doc.id}/chat`)}
            className="lg:hidden w-9 h-9 rounded-xl bg-accent/15 flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Ask about this document"
          >
            <Icon name="sparkles" size={16} color="#A78BFA" />
          </button>
        )}
        <StatusBadge status={doc.status} />
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="lg:max-w-7xl lg:mx-auto lg:w-full lg:px-10 lg:grid lg:grid-cols-[1.6fr_1fr] lg:gap-6 flex flex-col gap-5 px-4 pt-4 pb-6 lg:pt-6 lg:pb-10">
          <div className="lg:col-start-1 lg:flex lg:flex-col relative bg-surface rounded-2xl overflow-hidden lg:min-h-120">
            {isProcessing ? (
              <div className="h-65 lg:flex-1 flex flex-col items-center justify-center gap-3">
                <div className="w-12 h-12 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                <p className="text-sm font-medium text-accent">
                  {jobLabel ?? "Processing..."}
                </p>
                <p className="text-[11px] text-text-muted">
                  Your document is being analyzed by AI
                </p>
              </div>
            ) : loadingUrl ? (
              <div className="h-65 lg:flex-1 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-accent/40 border-t-accent rounded-full animate-spin" />
              </div>
            ) : fileUrl && isPdf ? (
              <div className="relative h-75 lg:flex-1">
                {/*
                  key changes only when the TARGET PAGE changes, not on
                  every bbox update — avoids needless full reloads when
                  the user clicks multiple citations on the same page.
                */}
                <iframe
                  key={iframeSrcPage ?? "default"}
                  src={`${fileUrl}#toolbar=0&navpanes=0&zoom=page-width${iframeSrcPage ? `&page=${iframeSrcPage}` : ""}`}
                  className="w-full h-full border-0"
                  title="Document preview"
                  onLoad={handleIframeLoad}
                />

                {/* ── Bbox highlight overlay ─────────────────────── */}
                {activeBbox && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden"
                  >
                    {/*
                      Aspect-ratio container that exactly matches the PDF
                      page dimensions (width × (page_h/page_w)).  Because
                      the PDF viewer uses zoom=page-width, the page fills
                      the full iframe width, so this div is the same size
                      as one rendered page — making bbox percentages accurate.

                      Fallback aspect ratio: A4 (1.414) for documents
                      processed before page_w/page_h were stored.
                    */}
                    <div
                      style={{
                        paddingTop:
                          activeBbox.pageW && activeBbox.pageH
                            ? `${(activeBbox.pageH / activeBbox.pageW) * 100}%`
                            : "141.4%",
                      }}
                    >
                      {/* This inner div fills the padded area */}
                      <div className="absolute inset-0">
                        {/* Subtle dim outside the highlighted region(s) */}
                        <div className="absolute inset-0 bg-bg/20" />

                        {/*
                          Render every per-doc-item bbox as its own
                          highlight rectangle.  Multiple smaller boxes
                          are dramatically more accurate than one giant
                          union covering the whole chunk's extent.
                        */}
                        {activeBbox.boxes.map((b, i) => (
                          <div
                            key={`${activeBbox.seq}-${i}`}
                            className="absolute rounded-xs border-2 border-accent animate-[bbox-pulse_0.9s_ease-out]"
                            style={{
                              left: `${b.x * 100}%`,
                              top: `${b.y * 100}%`,
                              width: `${b.w * 100}%`,
                              height: `${b.h * 100}%`,
                              background: "rgba(99,102,241,0.22)",
                              boxShadow: "0 0 0 3px rgba(99,102,241,0.18)",
                              animationDelay: `${i * 40}ms`,
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Page label + dismiss — always at the bottom of the CONTAINER (not the page) */}
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full border border-border/60 bg-bg/90 px-3 py-1.5 shadow-lg backdrop-blur-sm pointer-events-auto">
                      <Icon name="scan-line" size={13} color="#A78BFA" />
                      <span className="whitespace-nowrap text-[11px] font-medium text-text-primary">
                        Page {activeBbox.page}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveBbox(null)}
                        aria-label="Clear highlight"
                        className="ml-1 flex h-4 w-4 items-center justify-center rounded-full text-text-muted transition-colors hover:text-text-primary"
                      >
                        <Icon name="x" size={10} color="currentColor" />
                      </button>
                    </div>
                  </div>
                )}

                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-xl bg-bg/80 backdrop-blur-sm"
                >
                  <Icon name="external-link" size={16} color="#F1F5F9" />
                </a>
              </div>
            ) : fileUrl && isImage ? (
              <div className="relative lg:flex-1 lg:flex lg:items-center lg:justify-center lg:p-4">
                <img
                  src={fileUrl}
                  alt={doc.title}
                  className="w-full max-h-75 lg:max-h-full lg:max-w-full object-contain"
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
              <div className="relative lg:flex-1">
                {!docxReady && (
                  <div className="h-65 flex flex-col items-center justify-center gap-2">
                    <div className="w-8 h-8 border-2 border-accent/40 border-t-accent rounded-full animate-spin" />
                    <p className="text-xs text-text-muted">
                      Rendering document…
                    </p>
                  </div>
                )}
                <div
                  ref={docxContainerRef}
                  className={`max-h-87.5 lg:max-h-full lg:h-full overflow-auto bg-white rounded-2xl [&_.docx-wrapper]:bg-white! [&_.docx-wrapper]:p-4! [&_.docx-wrapper]:shadow-none! [&_.docx-wrapper]:w-full! [&_.docx-wrapper>section]:w-full! [&_.docx-wrapper>section]:max-w-full! [&_.docx-wrapper>section]:box-border! [&_.docx-wrapper>section]:overflow-hidden${docxReady ? "" : " hidden"}`}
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
              <div className="relative lg:flex-1">
                <pre className="max-h-87.5 lg:max-h-full lg:h-full overflow-auto p-4 text-xs text-text-primary font-mono whitespace-pre-wrap wrap-break-word leading-relaxed">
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
              <div className="h-50 lg:flex-1 flex flex-col items-center justify-center gap-3">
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

          <div className="lg:col-start-2 lg:row-start-1 flex flex-col gap-5">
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
              {confidence && (
                <div
                  className={`w-31 rounded-2xl p-3.5 ${confidence.surfaceClass}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] text-text-secondary">
                      Confidence
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${confidence.badgeClass}`}
                    >
                      {confidence.label}
                    </span>
                  </div>
                  <p
                    className={`mt-2 text-xl font-bold ${confidence.valueClass}`}
                  >
                    {confidence.pct}%
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2/80">
                    <div
                      className={`h-full rounded-full ${confidence.barClass}`}
                      style={{ width: `${confidence.pct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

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
                    value: formatDateTime(doc.createdAt),
                  },
                  ...(doc.documentDate
                    ? [
                        {
                          icon: "calendar",
                          label: "Document Date",
                          value: formatDateTime(doc.documentDate),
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

            <div className="flex flex-col gap-2.5 pt-2">
              {fileUrl && (
                <button
                  onClick={() => window.open(fileUrl, "_blank", "noopener")}
                  className="flex items-center justify-center gap-2.5 h-12.5 rounded-2xl bg-accent active:opacity-90 transition-opacity"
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
                className="flex items-center justify-center gap-2.5 h-12.5 rounded-2xl border-[1.5px] border-accent disabled:opacity-40 active:opacity-80 transition-opacity"
              >
                <Icon name="download" size={18} color="#6366F1" />
                <span className="text-[15px] font-semibold text-accent">
                  Download
                </span>
              </button>
            </div>

            <div className="hidden lg:flex gap-2.5">
              <button
                onClick={handleShare}
                disabled={!fileUrl || sharing}
                className="flex-1 flex items-center justify-center gap-2 h-12 rounded-2xl border-[1.5px] border-border hover:bg-surface transition-colors disabled:opacity-40"
              >
                <Icon name="share" size={18} color="#94A3B8" />
                <span className="text-[15px] font-semibold text-text-secondary">
                  {sharing
                    ? "Sharing..."
                    : shareCopied
                      ? "Link Copied"
                      : "Share"}
                </span>
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 flex items-center justify-center gap-2 h-12 rounded-2xl border-[1.5px] border-red-500/30 hover:bg-red-500/10 transition-colors disabled:opacity-50"
              >
                <Icon name="trash-2" size={18} color="#F87171" />
                <span className="text-[15px] font-semibold text-red-400">
                  {deleting ? "Deleting..." : "Delete"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-border/50 bg-bg/95 px-4 pt-3 pb-28 backdrop-blur-sm lg:hidden">
        <div className="flex gap-2.5">
          <button
            onClick={handleShare}
            disabled={!fileUrl || sharing}
            className="flex-1 flex items-center justify-center gap-2 h-12.5 rounded-2xl border-[1.5px] border-border active:bg-surface transition-colors disabled:opacity-40"
          >
            <Icon name="share" size={18} color="#94A3B8" />
            <span className="text-[15px] font-semibold text-text-secondary">
              {sharing
                ? "Sharing..."
                : shareCopied
                  ? "Link Copied"
                  : "Share Document"}
            </span>
          </button>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="flex-1 flex items-center justify-center gap-2 h-12.5 rounded-2xl border-[1.5px] border-red-500/30 active:bg-red-500/10 transition-colors disabled:opacity-50"
          >
            <Icon name="trash-2" size={18} color="#F87171" />
            <span className="text-[15px] font-semibold text-red-400">
              {deleting ? "Deleting..." : "Delete"}
            </span>
          </button>
        </div>
      </div>

      {/* ── Desktop floating chat panel (desktop-only) ─── */}
      {doc.status === "READY" && (
        <DocumentChatFloating
          userId={user.id}
          accessToken={accessToken}
          documentId={doc.id}
          documentTitle={doc.title}
          onCitationBbox={handleCitationBbox}
        />
      )}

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
              className="w-full h-12.5 rounded-2xl bg-accent flex items-center justify-center disabled:opacity-40 active:opacity-90 transition-opacity"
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
