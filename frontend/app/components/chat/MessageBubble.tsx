import { memo } from "react";
import { CitationList } from "./CitationList";
import { ThinkingDots } from "./ThinkingDots";
import type { ChatMessage, ChatSource } from "~/types/chat";

/**
 * Renders inline citation markers ([1], [2][3]) inside assistant text as
 * superscript pill buttons that scroll to the matching CitationList entry.
 * Falls back to plain text when no sources are attached yet (during the
 * pre-`sources` portion of streaming).
 */
function renderWithCitations(text: string, sources: ChatSource[] | undefined) {
  if (!sources || !sources.length || !text.includes("[")) {
    return <span>{text}</span>;
  }
  const validNs = new Set(sources.map((s) => s.n));
  // Match runs of one or more [n] markers, e.g. "[1]" or "[2][3]"
  const regex = /(\[\d+\](?:\[\d+\])*)/g;
  const parts = text.split(regex);
  return (
    <span>
      {parts.map((part, i) => {
        const matches = part.match(/\[(\d+)\]/g);
        if (
          matches &&
          matches.every((m) => validNs.has(Number(m.slice(1, -1))))
        ) {
          return (
            <span key={i} className="inline-flex gap-0.5 align-baseline">
              {matches.map((m, j) => {
                const n = Number(m.slice(1, -1));
                return (
                  <sup
                    key={j}
                    className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-md bg-accent/25 text-[10px] font-bold text-accent-light"
                  >
                    {n}
                  </sup>
                );
              })}
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}

export const MessageBubble = memo(function MessageBubble({
  message,
}: {
  message: ChatMessage;
}) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-accent text-white px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }

  // Assistant
  const isEmpty = !message.content && !message.error;

  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] flex-1">
        <div
          className={`rounded-2xl rounded-tl-md border px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap ${
            message.error
              ? "border-danger/40 bg-danger/10 text-danger"
              : "border-border bg-surface text-text-primary"
          }`}
        >
          {message.error ? (
            <span>{message.error}</span>
          ) : isEmpty && message.pending ? (
            <ThinkingDots
              label={
                message.sources && message.sources.length > 0
                  ? "Composing"
                  : "Searching your documents"
              }
            />
          ) : (
            renderWithCitations(message.content, message.sources)
          )}
          {!isEmpty && message.pending && !message.error && (
            <span
              className="ml-1 inline-block w-[6px] h-[14px] -mb-0.5 align-middle bg-accent animate-pulse"
              aria-hidden
            />
          )}
        </div>
        {message.sources && message.sources.length > 0 && (
          <CitationList sources={message.sources} />
        )}
      </div>
    </div>
  );
});
