import { useState } from "react";
import { Icon } from "~/components/Icon";
import { ChatThread } from "~/components/chat/ChatThread";

interface DocumentChatFloatingProps {
  userId: string;
  accessToken: string | null;
  documentId: string;
  documentTitle: string;
}

// Sidebar width (w-56 = 224px) + panel right margin (24px)
const SIDEBAR_W = 224;
const PANEL_W = 420;
const PANEL_MARGIN = 24;

export function DocumentChatFloating({
  userId,
  accessToken,
  documentId,
  documentTitle,
}: DocumentChatFloatingProps) {
  const [open, setOpen] = useState(false);

  return (
    // Desktop-only wrapper — renders nothing on mobile
    <div className="hidden lg:contents">
      {/*
        Always keep ChatThread in the DOM so in-flight streams survive
        open/close toggles. We show/hide the panel purely with CSS.
      */}
      <div
        role="dialog"
        aria-label={`Ask DocAI about ${documentTitle}`}
        aria-modal="false"
        className="fixed z-40 flex flex-col rounded-2xl border border-border/80 bg-surface shadow-2xl shadow-black/50 overflow-hidden transition-all duration-300 ease-out"
        style={{
          // Pin to bottom-right of the content area (right of sidebar)
          right: PANEL_MARGIN,
          bottom: PANEL_MARGIN,
          // Never wider than the available content area
          width: PANEL_W,
          maxWidth: `calc(100vw - ${SIDEBAR_W}px - ${PANEL_MARGIN * 2}px)`,
          // Height respects the nav bar (~80px) and bottom margin
          height: "min(620px, calc(100dvh - 80px - 48px))",
          // Animate in/out
          opacity: open ? 1 : 0,
          transform: open ? "translateY(0) scale(1)" : "translateY(12px) scale(0.97)",
          pointerEvents: open ? "auto" : "none",
        }}
      >
        {/* ── Panel header ─────────────────────────────────────── */}
        <div className="flex shrink-0 items-center justify-between h-14 px-4 border-b border-border/60 bg-bg/80 backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-linear-to-br from-accent to-accent-light shadow-sm shadow-accent/30">
              <Icon name="sparkles" size={13} color="#FFFFFF" />
            </div>
            <span className="text-[15px] font-semibold text-text-primary">
              DocAI
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            {/* Document scope badge */}
            <span className="hidden sm:flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent max-w-[160px] truncate shrink-0">
              <Icon name="file-text" size={11} color="#6366F1" />
              <span className="truncate">{documentTitle}</span>
            </span>

            {/* Close */}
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

        {/* ── Chat thread ──────────────────────────────────────── */}
        <div className="min-h-0 flex-1">
          <ChatThread
            userId={userId}
            accessToken={accessToken}
            scope="document"
            documentId={documentId}
            documentTitle={documentTitle}
            conversationId={null}
            emptyState={
              <div className="flex flex-col items-center gap-3 px-6 text-center max-w-xs">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10">
                  <Icon name="sparkles" size={26} color="#A78BFA" />
                </div>
                <h3 className="text-[15px] font-semibold text-text-primary">
                  Ask about this document
                </h3>
                <p className="text-[13px] text-text-secondary leading-relaxed">
                  DocAI will answer from "{documentTitle}" and cite the exact
                  pages it uses.
                </p>
              </div>
            }
          />
        </div>
      </div>

      {/* ── Floating toggle button (visible only when panel is closed) ── */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ask DocAI about this document"
        className="fixed z-40 flex items-center gap-2 rounded-full bg-accent px-5 h-11 text-[13px] font-semibold text-white shadow-lg shadow-accent/30 transition-all duration-200 hover:bg-accent/90 hover:shadow-accent/50 hover:scale-[1.03] active:scale-[0.98]"
        style={{
          right: PANEL_MARGIN,
          bottom: PANEL_MARGIN,
          opacity: open ? 0 : 1,
          pointerEvents: open ? "none" : "auto",
          transform: open ? "scale(0.8)" : "scale(1)",
          transition: "opacity 200ms, transform 200ms, background-color 150ms, box-shadow 150ms",
        }}
      >
        <Icon name="sparkles" size={15} color="#FFFFFF" />
        Ask DocAI
      </button>
    </div>
  );
}
