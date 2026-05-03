import { Icon } from "~/components/Icon";
import { ChatFloatingPanel } from "~/components/chat/ChatFloatingPanel";
import type { CitationBboxHandler } from "~/types/chat";

interface DocumentChatFloatingProps {
  userId: string;
  accessToken: string | null;
  documentId: string;
  documentTitle: string;
  onCitationBbox?: CitationBboxHandler;
}

export function DocumentChatFloating({
  userId,
  accessToken,
  documentId,
  documentTitle,
  onCitationBbox,
}: DocumentChatFloatingProps) {
  return (
    <ChatFloatingPanel
      userId={userId}
      accessToken={accessToken}
      scope="document"
      documentId={documentId}
      documentTitle={documentTitle}
      onCitationBbox={onCitationBbox}
      buttonLabel="Ask DocAI"
      scopeBadge={
        <span className="hidden max-w-40 shrink-0 items-center gap-1.5 truncate rounded-full border border-accent/25 bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent sm:flex">
          <Icon name="file-text" size={11} color="#6366F1" />
          <span className="truncate">{documentTitle}</span>
        </span>
      }
      emptyState={
        <div className="flex max-w-xs flex-col items-center gap-3 px-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10">
            <Icon name="sparkles" size={26} color="#A78BFA" />
          </div>
          <h3 className="text-[15px] font-semibold text-text-primary">
            Ask about this document
          </h3>
          <p className="text-[13px] leading-relaxed text-text-secondary">
            DocAI will answer from &ldquo;{documentTitle}&rdquo; and cite the
            exact pages it uses.
          </p>
        </div>
      }
    />
  );
}
