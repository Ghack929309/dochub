import { useState } from "react";
import { Icon } from "~/components/Icon";
import { ChatFloatingPanel } from "~/components/chat/ChatFloatingPanel";

const SUGGESTIONS = [
  "What are my total expenses this month?",
  "Find my most recent tax document",
  "What documents expire soon?",
  "Summarize my latest bank statement",
];

interface GlobalChatFloatingProps {
  userId: string;
  accessToken: string | null;
}

export function GlobalChatFloating({
  userId,
  accessToken,
}: GlobalChatFloatingProps) {
  // When a chip is clicked, set this → ChatFloatingPanel auto-opens and
  // ChatThread auto-sends. Cleared via onQueryConsumed once it fires.
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);

  return (
    <ChatFloatingPanel
      userId={userId}
      accessToken={accessToken}
      scope="global"
      buttonLabel="Ask DocAI"
      initialQuery={pendingQuery}
      onQueryConsumed={() => setPendingQuery(null)}
      scopeBadge={
        <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent">
          <Icon name="files" size={11} color="#6366F1" />
          All Documents
        </span>
      }
      emptyState={
        <SuggestionEmptyState onSuggestion={setPendingQuery} />
      }
    />
  );
}

function SuggestionEmptyState({
  onSuggestion,
}: {
  onSuggestion: (text: string) => void;
}) {
  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-4 px-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10">
        <Icon name="sparkles" size={26} color="#A78BFA" />
      </div>
      <div className="flex flex-col gap-1.5">
        <h3 className="text-[15px] font-semibold text-text-primary">
          Ask about your documents
        </h3>
        <p className="text-[13px] leading-relaxed text-text-secondary">
          Search, summarize, and find insights across your entire library.
        </p>
      </div>
      <div className="mt-1 grid w-full grid-cols-2 gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onSuggestion(s)}
            className="rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-[12px] font-medium text-text-secondary transition-colors hover:border-accent/40 hover:bg-surface-2 hover:text-text-primary"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
