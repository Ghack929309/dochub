import { Link } from "react-router";
import { Icon } from "~/components/Icon";
import type { ChatSource } from "~/types/chat";

/**
 * Builds the deep-link to a citation. When the source has a page+bbox we
 * include them as URL params so the document detail route can highlight
 * the region. The detail route doesn't have to consume them today — they
 * are cheap to add and unlock progressive enhancement later.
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

export function CitationList({ sources }: { sources: ChatSource[] }) {
  if (!sources.length) return null;

  return (
    <div className="mt-4 flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <Icon name="bookmark" size={12} color="#94A3B8" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-text-secondary">
          Sources · {sources.length}
        </span>
        <span className="h-px flex-1 bg-border/60" />
      </div>
      <div className="flex flex-col gap-2">
        {sources.map((src) => (
          <Link
            key={`${src.n}-${src.document_id}-${src.page ?? "na"}`}
            id={`cite-${src.n}`}
            to={citationHref(src)}
            className="group flex items-start gap-3 scroll-mt-20 rounded-xl border border-border/70 bg-surface-2/60 px-3 py-2.5 transition-all hover:border-accent/40 hover:bg-surface-2 active:scale-[0.99] target:ring-2 target:ring-accent/50"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-[12px] font-bold text-accent-light ring-1 ring-inset ring-accent/20 group-hover:bg-accent/25">
              {src.n}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium leading-snug text-text-primary">
                {src.title}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-text-secondary">
                {src.snippet}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-text-muted">
                {src.page != null && (
                  <span className="rounded bg-bg/80 px-1.5 py-0.5 font-medium">
                    p.{src.page}
                  </span>
                )}
                {src.category && (
                  <span className="rounded bg-bg/80 px-1.5 py-0.5 font-medium">
                    {src.category}
                  </span>
                )}
                {src.bbox && (
                  <span className="rounded bg-accent/10 px-1.5 py-0.5 font-medium text-accent-light">
                    region
                  </span>
                )}
              </div>
            </div>
            <Icon
              name="chevron-right"
              size={16}
              color="#475569"
              className="mt-1 transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        ))}
      </div>
    </div>
  );
}
