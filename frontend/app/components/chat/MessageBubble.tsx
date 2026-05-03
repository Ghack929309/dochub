import { memo } from "react";
import { CitationList } from "./CitationList";

import { ThinkingDots } from "./ThinkingDots";
import type { ChatMessage } from "~/types/chat";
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
}: {
  message: ChatMessage;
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

  return (
    <div className="flex justify-start">
      <div className="flex w-full max-w-3xl items-start gap-3">
        <AssistantAvatar />
        <div className="min-w-0 flex-1">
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
            <CitationList sources={message.sources} />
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
      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accent-light shadow-sm shadow-accent/30"
    >
      <span className="block h-2.5 w-2.5 rounded-full bg-white/90" />
    </div>
  );
}
