import { Link } from "react-router";
import { Icon } from "~/components/Icon";
import type { ChatSource } from "~/types/chat";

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
 * Confidence (0..1) → small colored badge so the user can see at a
 * glance how strong a match is. Three buckets keep the UI uncluttered:
 *
 * - ≥ 0.7  → "High"   (emerald)
 * - ≥ 0.5  → "Medium" (amber)
 * - <  0.5 → "Low"    (slate, muted)
 *
 * We render the bucket label rather than the raw percentage because the
 * underlying number is a heuristic blend, not a calibrated probability.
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

export function CitationList({ sources }: { sources: ChatSource[] }) {
  if (!sources.length) return null;

  // The backend feeds *all* retrieved chunks to the model so it can
  // answer fact questions even when the answer lives in a low-confidence
  // chunk. Only the curated subset (`displayed === true`) is shown as a
  // visible source card; the rest still render as zero-height anchor
  // stubs so `[N]` citation pills in the answer always resolve to a
  // scroll target — even when the source itself is collapsed away.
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
              const meta: string[] = [];
              if (src.category) meta.push(src.category);
              if (src.page != null) meta.push(`p.${src.page}`);
              if (src.bbox) meta.push("region");
              const badge = confidenceBadge(src.confidence);
              const confPct =
                typeof src.confidence === "number"
                  ? Math.round(src.confidence * 100)
                  : null;

              return (
                <Link
                  key={`${src.n}-${src.document_id}-${src.page ?? "na"}`}
                  id={`cite-${src.n}`}
                  to={citationHref(src)}
                  className={`group relative flex scroll-mt-20 items-center gap-3 px-3 py-2.5 transition-colors target:bg-accent/10 hover:bg-surface-2/80 ${
                    i > 0 ? "border-t border-border/40" : ""
                  }`}
                >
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
                    <div className="mt-0.5 flex items-center gap-1.5">
                      {meta.length > 0 && (
                        <p className="truncate text-[11px] leading-snug text-text-secondary">
                          {meta.join(" · ")}
                        </p>
                      )}
                      {badge && (
                        <span
                          title={
                            confPct != null
                              ? `Relevance ${confPct}%`
                              : badge.label
                          }
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${badge.cls}`}
                        >
                          <span
                            aria-hidden
                            className="h-1.5 w-1.5 rounded-full bg-current"
                          />
                          {confPct != null ? `${confPct}%` : badge.label}
                        </span>
                      )}
                    </div>
                  </div>

                  <Icon
                    name="external-link"
                    size={14}
                    color="#475569"
                    className="shrink-0 opacity-60 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
                  />
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
