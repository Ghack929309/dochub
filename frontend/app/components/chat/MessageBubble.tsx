import { memo } from "react";
import { CitationList } from "./CitationList";
import { ThinkingDots } from "./ThinkingDots";
import type { ChatMessage, CitationBboxHandler } from "~/types/chat";
import MarkdownText from "./MarkdownText";

/**
 * Single message in the chat thread.
 *
 * - User messages render as a compact accent pill aligned right.
 * - Assistant messages render full-bleed with no surrounding border so
 *   the markdown formatting (headings, lists, code, citations) does the
 *   visual work. While pending we show a thinking indicator; while
 *   streaming we show a blinking caret pinned to the end of the text.
 */
export const MessageBubble = memo(function MessageBubble({
  message,
  onCitationBbox,
}: {
  message: ChatMessage;
  onCitationBbox?: CitationBboxHandler;
}) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-accent px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-white shadow-sm shadow-accent/20">
          {message.content}
        </div>
      </div>
    );
  }

  // Assistant
  const isEmpty = !message.content && !message.error;

  if (message.error) {
    return (
      <div className="flex justify-start">
        <div className="flex w-full max-w-3xl items-start gap-3">
          <AssistantAvatar />
          <div className="flex-1 rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-[15px] leading-relaxed text-danger">
            {message.error}
          </div>
        </div>
      </div>
    );
  }

  /**
   * Intercept clicks on [N] citation pills rendered inside the markdown
   * prose. The pills are `<a href="#cite-N">` hash links — normally the
   * browser would try to scroll the *page* to that anchor, which fails
   * silently when the chat panel is a fixed-positioned overflow container.
   *
   * Instead we:
   *  1. If the source has a bbox, trigger the PDF highlight directly.
   *  2. Otherwise smooth-scroll within the panel's own scrollable ancestor
   *     so the source card snaps into view.
   */
  function handleCiteClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = (e.target as Element).closest("a[href]") as HTMLAnchorElement | null;
    if (!target) return;

    const href = target.getAttribute("href") ?? "";
    if (!href.startsWith("#cite-")) return;

    const n = parseInt(href.slice("#cite-".length), 10);
    if (!n) return;

    e.preventDefault();

    const source = message.sources?.find((s) => s.n === n);

    // If the source has bbox data and a highlight callback, fire it.
    if (source?.bbox && source.page != null && onCitationBbox) {
      onCitationBbox({
        page: source.page,
        bbox: source.bbox,
        page_w: source.page_w,
        page_h: source.page_h,
        source_bboxes: source.source_bboxes,
      });
      // Also scroll the citation card into view so the user sees which source fired.
      document
        .getElementById(`cite-${n}`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }

    // No bbox — just scroll the citation card into view within the panel.
    document
      .getElementById(`cite-${n}`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  return (
    <div className="flex justify-start">
      <div className="flex w-full max-w-3xl items-start gap-3">
        <AssistantAvatar />
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
        <div className="min-w-0 flex-1" onClick={handleCiteClick}>
          {isEmpty && message.pending ? (
            <div className="pt-0.5">
              <ThinkingDots
                label={
                  message.sources !== undefined
                    ? message.sources.length === 0
                      ? "No matching sources — answering anyway"
                      : `Reading ${message.sources.length} source${message.sources.length === 1 ? "" : "s"}`
                    : message.pendingStage === "reranking"
                      ? "Ranking results"
                      : "Searching your documents"
                }
              />
            </div>
          ) : (
            <div className="relative">
              <MarkdownText text={message.content} sources={message.sources} />
              {message.pending && (
                <span
                  className="ml-1 inline-block h-[14px] w-[2px] -mb-0.5 align-middle bg-accent-light animate-pulse"
                  aria-hidden
                />
              )}
            </div>
          )}

          {message.sources && message.sources.length > 0 && (
            <CitationList
              sources={message.sources}
              onCitationBbox={onCitationBbox}
            />
          )}
        </div>
      </div>
    </div>
  );
});

function AssistantAvatar() {
  return (
    <div
      aria-hidden
      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-accent to-accent-light shadow-sm shadow-accent/30"
    >
      <span className="block h-2.5 w-2.5 rounded-full bg-white/90" />
    </div>
  );
}
