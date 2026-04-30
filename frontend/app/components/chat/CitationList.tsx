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
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Icon name="bookmark" size={14} color="#94A3B8" />
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
          Sources
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {sources.map((src) => (
          <Link
            key={`${src.n}-${src.document_id}-${src.page ?? "na"}`}
            to={citationHref(src)}
            className="flex items-start gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5 active:scale-[0.99] transition-transform"
          >
            <span className="flex shrink-0 items-center justify-center w-6 h-6 rounded-full bg-accent/20 text-[11px] font-bold text-accent-light">
              {src.n}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-medium text-text-primary leading-snug truncate">
                {src.title}
              </p>
              <p className="text-[11px] text-text-secondary mt-0.5 line-clamp-2">
                {src.snippet}
              </p>
              <div className="mt-1 flex items-center gap-2 text-[10px] text-text-muted">
                {src.page != null && <span>p.{src.page}</span>}
                {src.category && (
                  <>
                    {src.page != null && <span>•</span>}
                    <span>{src.category}</span>
                  </>
                )}
                {src.bbox && (
                  <>
                    <span>•</span>
                    <span>region linked</span>
                  </>
                )}
              </div>
            </div>
            <Icon name="chevron-right" size={16} color="#475569" />
          </Link>
        ))}
      </div>
    </div>
  );
}
