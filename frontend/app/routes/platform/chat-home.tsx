import { useNavigate, useOutletContext, useSearchParams } from "react-router";
import type { User } from "@supabase/supabase-js";
import { ChatThread } from "~/components/chat/ChatThread";
import { Icon } from "~/components/Icon";
import { BackButton } from "~/components/backButton";

const SUGGESTIONS = [
  "What's my total spending in Q1?",
  "Find my insurance policy details",
  "Show me unpaid invoices",
  "Summarize my latest contract",
];

export function meta() {
  return [{ title: "Chat - DocOrganizer" }];
}

export default function ChatHome() {
  const { user, accessToken } = useOutletContext<{
    user: User;
    accessToken: string;
  }>();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const seedQuery = params.get("q");

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-bg">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/50 bg-bg/95 px-4 backdrop-blur-sm">
        <BackButton />
        <div className="flex-1">
          <h1 className="text-base font-semibold text-text-primary">
            Ask DocSavvy
          </h1>
          <p className="text-[11px] text-text-secondary">
            Searches across all your documents
          </p>
        </div>
        <Icon name="sparkles" size={20} color="#A78BFA" />
      </header>

      <div className="flex-1 min-h-0">
        <ChatThread
          userId={user.id}
          accessToken={accessToken}
          scope="global"
          conversationId={null}
          onConversationCreated={(conv) => {
            // IMPORTANT: do NOT call `navigate(...)` here — it would unmount
            // ChatThread mid-stream, dropping the in-flight reader and the
            // un-persisted assistant deltas. Update the URL in place so a
            // refresh deep-links to the conversation while the same component
            // instance keeps streaming.
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", `/chat/${conv.id}`);
            }
          }}
          initialQuery={seedQuery}
          emptyState={
            <div className="flex flex-col gap-6 items-center text-center max-w-sm px-4">
              <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-accent/15">
                <Icon name="sparkles" size={26} color="#A78BFA" />
              </div>
              <div className="flex flex-col gap-2">
                <h2 className="text-xl font-semibold text-text-primary">
                  Ask anything about your documents
                </h2>
                <p className="text-sm text-text-secondary">
                  Answers cite the exact page and region they came from.
                </p>
              </div>
              <div className="flex flex-col gap-2 w-full">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="text-left rounded-2xl border border-border bg-surface px-4 py-3 text-[14px] text-text-primary active:scale-[0.99] transition-transform"
                    onClick={() => navigate(`/chat?q=${encodeURIComponent(s)}`)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}
