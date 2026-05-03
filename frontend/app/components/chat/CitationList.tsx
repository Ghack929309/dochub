import { Link } from "react-router";
import { Icon } from "~/components/Icon";
import type {
  ChatBbox,
  ChatSource,
  CitationBboxHandler,
} from "~/types/chat";

/**
 * Builds the deep-link to a citation. When the source has a page+bbox we
 * include them as URL params so the document detail route can highlight
 * the region.
 */
function citationHref(src: ChatSource): string {
  const params = new URLSearchParams();
  if (src.page != null) params.set("page", String(src.page));
  if (src.bbox) {
    params.set(
      "bbox",
      [src.bbox.x, src.bbox.y, src.bbox.w, src.bbox.h]
        .map((n) => n.toFixed(4))
        .join(","),
    );
  }
  const qs = params.toString();
  return `/documents/${src.document_id}${qs ? `?${qs}` : ""}`;
}

/**
 * Category → tile color + icon. Provides the "instantly readable at a
 * glance" affordance from the design where each source's icon hints at
 * what kind of document it came from.
 */
function categoryStyle(category: string | undefined): {
  bg: string;
  fg: string;
  icon: string;
} {
  const c = (category ?? "").toLowerCase();
  if (c.includes("tax"))
    return { bg: "bg-emerald-500/15", fg: "#34D399", icon: "receipt" };
  if (c.includes("bank") || c.includes("financ") || c.includes("invoice"))
    return { bg: "bg-sky-500/15", fg: "#38BDF8", icon: "wallet" };
  if (c.includes("util") || c.includes("bill"))
    return { bg: "bg-amber-500/15", fg: "#FBBF24", icon: "receipt" };
  if (c.includes("insur") || c.includes("polic") || c.includes("medic"))
    return { bg: "bg-violet-500/15", fg: "#A78BFA", icon: "shield" };
  if (c.includes("contract") || c.includes("agreement") || c.includes("legal"))
    return { bg: "bg-rose-500/15", fg: "#FB7185", icon: "scale" };
  if (c.includes("id") || c.includes("passport") || c.includes("license"))
    return { bg: "bg-indigo-500/15", fg: "#A5B4FC", icon: "user" };
  return { bg: "bg-accent/15", fg: "#A78BFA", icon: "file-text" };
}

/**
 * Confidence (0..1) → small colored badge.
 */
function confidenceBadge(
  confidence: number | undefined,
): { label: string; cls: string } | null {
  if (typeof confidence !== "number" || Number.isNaN(confidence)) return null;
  if (confidence >= 0.7) {
    return {
      label: "High match",
      cls: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/20",
    };
  }
  if (confidence >= 0.5) {
    return {
      label: "Medium match",
      cls: "bg-amber-500/15 text-amber-300 ring-amber-400/20",
    };
  }
  return {
    label: "Low match",
    cls: "bg-slate-500/15 text-text-secondary ring-border/60",
  };
}

/**
 * A tiny page-locator thumbnail: a scaled-down page outline with the
 * bbox region filled in accent color. Width ~20px, height ~28px (~A4 ratio).
 * Shows WHERE on the page the cited text is — purely visual.
 */
function BboxMiniature({ bbox }: { bbox: ChatBbox }) {
  return (
    <span
      aria-hidden
      className="relative flex shrink-0 overflow-hidden rounded-[3px] border border-border/60 bg-surface-2"
      style={{ width: 20, height: 27 }}
      title={`Region: ${Math.round(bbox.x * 100)}%,${Math.round(bbox.y * 100)}% — ${Math.round(bbox.w * 100)}×${Math.round(bbox.h * 100)}%`}
    >
      <span
        className="absolute rounded-[1px] bg-accent/50 ring-1 ring-accent/70"
        style={{
          left: `${bbox.x * 100}%`,
          top: `${bbox.y * 100}%`,
          width: `${bbox.w * 100}%`,
          height: `${bbox.h * 100}%`,
          minWidth: 2,
          minHeight: 2,
        }}
      />
    </span>
  );
}

interface CitationListProps {
  sources: ChatSource[];
  /**
   * When provided (only wired in DocumentChatFloating), clicking a citation
   * with bbox data calls this instead of navigating away — the document
   * detail page then highlights that region on its live PDF preview.
   */
  onCitationBbox?: CitationBboxHandler;
}

export function CitationList({ sources, onCitationBbox }: CitationListProps) {
  if (!sources.length) return null;

  const visible = sources.filter((s) => s.displayed !== false);
  const hidden = sources.filter((s) => s.displayed === false);

  if (!visible.length && !hidden.length) return null;

  return (
    <div className="mt-4 flex flex-col gap-2">
      {/* Anchor stubs for hidden sources — keep cite-N targets alive. */}
      {hidden.map((src) => (
        <span
          key={`stub-${src.n}-${src.document_id}`}
          id={`cite-${src.n}`}
          aria-hidden="true"
          className="sr-only"
        />
      ))}

      {visible.length > 0 && (
        <>
          <div className="flex items-center gap-2 px-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">
              Sources
            </span>
            <span className="h-px flex-1 bg-border/40" />
            <span className="rounded-full bg-surface-2/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-text-secondary ring-1 ring-inset ring-border/50">
              {visible.length}
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border/60 bg-surface-2/40 backdrop-blur-sm">
            {visible.map((src, i) => {
              const style = categoryStyle(src.category);
              const badge = confidenceBadge(src.confidence);
              const confPct =
                typeof src.confidence === "number"
                  ? Math.round(src.confidence * 100)
                  : null;
              const hasBbox = src.bbox != null && src.page != null;
              const canHighlight = hasBbox && onCitationBbox != null;

              const inner = (
                <>
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-white/5 ${style.bg}`}
                  >
                    <Icon name={style.icon} size={16} color={style.fg} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-md bg-bg/60 px-1 text-[10px] font-semibold tabular-nums text-text-secondary ring-1 ring-inset ring-border/60">
                        {src.n}
                      </span>
                      <p className="truncate text-[13.5px] font-medium leading-snug text-text-primary">
                        {src.title}
                      </p>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                      {src.category && (
                        <span className="text-[11px] leading-snug text-text-secondary">
                          {src.category}
                        </span>
                      )}
                      {src.page != null && (
                        <span className="text-[11px] text-text-muted">
                          · p.{src.page}
                        </span>
                      )}
                      {badge && (
                        <span
                          title={confPct != null ? `Relevance ${confPct}%` : badge.label}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${badge.cls}`}
                        >
                          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
                          {confPct != null ? `${confPct}%` : badge.label}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bbox miniature — shows the spatial location of the cited region */}
                  {hasBbox && src.bbox && (
                    <BboxMiniature bbox={src.bbox} />
                  )}

                  {/* Right action icon */}
                  {canHighlight ? (
                    <span className="flex items-center gap-1 rounded-lg border border-accent/30 bg-accent/10 px-2 py-1 text-[10px] font-semibold text-accent transition-colors group-hover:bg-accent/20 shrink-0">
                      <Icon name="crosshair" size={11} color="#6366F1" />
                      Show
                    </span>
                  ) : (
                    <Icon
                      name="external-link"
                      size={14}
                      color="#475569"
                      className="shrink-0 opacity-60 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
                    />
                  )}
                </>
              );

              // When the floating panel is open and the source has bbox,
              // the click highlights the region on the PDF instead of navigating.
              if (canHighlight && src.bbox && src.page != null) {
                return (
                  <button
                    type="button"
                    key={`${src.n}-${src.document_id}-${src.page ?? "na"}`}
                    id={`cite-${src.n}`}
                    onClick={() =>
                      onCitationBbox!({
                        page: src.page!,
                        bbox: src.bbox!,
                        page_w: src.page_w,
                        page_h: src.page_h,
                        source_bboxes: src.source_bboxes,
                      })
                    }
                    className={`group relative flex w-full scroll-mt-20 items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-accent/5 ${
                      i > 0 ? "border-t border-border/40" : ""
                    }`}
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <Link
                  key={`${src.n}-${src.document_id}-${src.page ?? "na"}`}
                  id={`cite-${src.n}`}
                  to={citationHref(src)}
                  className={`group relative flex scroll-mt-20 items-center gap-3 px-3 py-2.5 transition-colors target:bg-accent/10 hover:bg-surface-2/80 ${
                    i > 0 ? "border-t border-border/40" : ""
                  }`}
                >
                  {inner}
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
