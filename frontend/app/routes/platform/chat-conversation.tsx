import { useOutletContext } from "react-router";
import type { User } from "@supabase/supabase-js";
import { ChatThread } from "~/components/chat/ChatThread";
import { BackButton } from "~/components/backButton";
import { Icon } from "~/components/Icon";
import type { Route } from "./+types/chat-conversation";

export function meta() {
  return [{ title: "Conversation - DocOrganizer" }];
}

export default function ChatConversation({ params }: Route.ComponentProps) {
  const { user, accessToken } = useOutletContext<{
    user: User;
    accessToken: string;
  }>();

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
