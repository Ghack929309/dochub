import { useNavigate, useOutletContext } from "react-router";
import type { User } from "@supabase/supabase-js";
import { ChatThread } from "~/components/chat/ChatThread";
import { BackButton } from "~/components/backButton";
import { Icon } from "~/components/Icon";
import type { Route } from "./+types/chat-conversation";

export function meta() {
  return [
    { title: "Conversation - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export default function ChatConversation({ params }: Route.ComponentProps) {
  const { user, accessToken } = useOutletContext<{
    user: User;
    accessToken: string | null;
  }>();
  const navigate = useNavigate();

  if (!accessToken) {
    return (
      <div className="flex h-[100dvh] flex-col bg-bg">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/50 bg-bg/95 px-4 backdrop-blur-sm">
          <BackButton />
          <div className="flex-1">
            <h1 className="text-base font-semibold text-text-primary truncate">
              Conversation
            </h1>
            <p className="text-[11px] text-text-secondary">All documents</p>
          </div>
          <Icon name="sparkles" size={20} color="#A78BFA" />
        </header>

        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-border/40 bg-surface p-6 text-center shadow-sm">
            <h2 className="text-base font-semibold text-text-primary">
              Session expired
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              Your session is no longer authenticated. Please go back and sign
              in again to continue chatting.
            </p>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="mt-4 inline-flex items-center justify-center rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white"
            >
              Go back
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-bg">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/50 bg-bg/95 px-4 backdrop-blur-sm">
        <BackButton />
        <div className="flex-1">
          <h1 className="text-base font-semibold text-text-primary truncate">
            Conversation
          </h1>
          <p className="text-[11px] text-text-secondary">All documents</p>
        </div>
        <Icon name="sparkles" size={20} color="#A78BFA" />
      </header>

      <div className="flex-1 min-h-0">
        <ChatThread
          userId={user.id}
          accessToken={accessToken}
          scope="global"
          conversationId={params.conversationId}
        />
      </div>
    </div>
  );
}
