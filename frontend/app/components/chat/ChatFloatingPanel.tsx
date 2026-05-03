/**
 * Base floating chat panel shared between the dashboard (global scope)
 * and the document detail page (document scope).
 *
 * Callers construct the scope-specific header badge and empty state, then
 * pass them in — keeping the animation, sizing, and layout in one place.
 */
import { useEffect, useState } from "react";
import { Icon } from "~/components/Icon";
import { ChatThread } from "~/components/chat/ChatThread";
import type { CitationBboxHandler, ChatScope } from "~/types/chat";

// Sidebar width (w-56 = 224px) + panel right margin (24px)
const SIDEBAR_W = 224;
const PANEL_W = 420;
const PANEL_MARGIN = 24;

export interface ChatFloatingPanelProps {
  userId: string;
  accessToken: string | null;
  scope: ChatScope;
  documentId?: string | null;
  documentTitle?: string | null;
  /** Scope badge shown in the panel header (right side of "DocAI" label). */
  scopeBadge: React.ReactNode;
  /** Shown when the conversation is empty. */
  emptyState: React.ReactNode;
  /** FAB label. Defaults to "Ask DocAI". */
  buttonLabel?: string;
  /**
   * Pre-seeded query. When this changes the panel opens and ChatThread
   * auto-sends the text (same mechanism as the /chat?q= deep link).
   * Used by suggestion chips in GlobalChatFloating.
   */
  initialQuery?: string | null;
  /** Callback to clear initialQuery after it has been consumed. */
  onQueryConsumed?: () => void;
  /** Only wired in document scope — triggers PDF highlight. */
  onCitationBbox?: CitationBboxHandler;
}

export function ChatFloatingPanel({
  userId,
  accessToken,
  scope,
  documentId,
  documentTitle,
  scopeBadge,
  emptyState,
  buttonLabel = "Ask DocAI",
  initialQuery,
  onQueryConsumed,
  onCitationBbox,
}: ChatFloatingPanelProps) {
  const [open, setOpen] = useState(false);

  // When a suggestion chip fires initialQuery, auto-open the panel
  useEffect(() => {
    if (initialQuery) setOpen(true);
  }, [initialQuery]);

  return (
    // Desktop-only — the mobile experience uses the full-screen chat routes
    <div className="hidden lg:contents">
      {/*
        Keep ChatThread mounted even when the panel is hidden so in-flight
        AI streams survive open/close toggles. Visibility is CSS-only.
      */}
      <div
        role="dialog"
        aria-label="DocAI chat"
        aria-modal="false"
        className="fixed z-40 flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-2xl shadow-black/50 transition-all duration-300 ease-out"
        style={{
          right: PANEL_MARGIN,
          bottom: PANEL_MARGIN,
          width: PANEL_W,
          maxWidth: `calc(100vw - ${SIDEBAR_W}px - ${PANEL_MARGIN * 2}px)`,
          height: "min(640px, calc(100dvh - 80px - 48px))",
          opacity: open ? 1 : 0,
          transform: open
            ? "translateY(0) scale(1)"
            : "translateY(12px) scale(0.97)",
          pointerEvents: open ? "auto" : "none",
        }}
      >
        {/* ── Header ──────────────────────────────────────────── */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border/60 bg-bg/80 px-4 backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-linear-to-br from-accent to-accent-light shadow-sm shadow-accent/30">
              <Icon name="sparkles" size={13} color="#FFFFFF" />
            </div>
            <span className="text-[15px] font-semibold text-text-primary">
              DocAI
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            {scopeBadge}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-2 hover:text-text-primary"
            >
              <Icon name="x" size={16} color="currentColor" />
            </button>
          </div>
        </div>

        {/* ── Chat thread ─────────────────────────────────────── */}
        <div className="min-h-0 flex-1">
          <ChatThread
            userId={userId}
            accessToken={accessToken}
            scope={scope}
            documentId={documentId}
            documentTitle={documentTitle}
            conversationId={null}
            initialQuery={initialQuery}
            onConversationCreated={onQueryConsumed ? () => onQueryConsumed() : undefined}
            onCitationBbox={onCitationBbox}
            emptyState={emptyState}
          />
        </div>
      </div>

      {/* ── FAB toggle (fades out when panel opens) ────────────── */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={buttonLabel}
        className="fixed z-40 flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-[13px] font-semibold text-white shadow-lg shadow-accent/30 transition-all duration-200 hover:scale-[1.03] hover:bg-accent/90 hover:shadow-accent/50 active:scale-[0.98]"
        style={{
          right: PANEL_MARGIN,
          bottom: PANEL_MARGIN,
          opacity: open ? 0 : 1,
          pointerEvents: open ? "none" : "auto",
          transform: open ? "scale(0.8)" : "scale(1)",
          transition:
            "opacity 200ms, transform 200ms, background-color 150ms, box-shadow 150ms",
        }}
      >
        <Icon name="sparkles" size={15} color="#FFFFFF" />
        {buttonLabel}
      </button>
    </div>
  );
}
