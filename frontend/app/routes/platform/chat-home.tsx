import { useNavigate, useOutletContext, useSearchParams } from "react-router";
import type { User } from "@supabase/supabase-js";
import { ChatThread } from "~/components/chat/ChatThread";
import { Icon } from "~/components/Icon";
import { BackButton } from "~/components/backButton";

const SUGGESTIONS: Array<{
  label: string;
  hint: string;
  icon: "wallet" | "scale" | "receipt" | "file-text";
}> = [
  {
    label: "What's my total spending in Q1?",
    hint: "Across all categories",
    icon: "wallet",
  },
  {
    label: "Find my insurance policy details",
    hint: "Premiums, coverage, expiry",
    icon: "scale",
  },
  {
    label: "Show me unpaid invoices",
    hint: "With due dates",
    icon: "receipt",
  },
  {
    label: "Summarize my latest contract",
    hint: "Key terms & dates",
    icon: "file-text",
  },
];

export function meta() {
  return [
    { title: "Chat - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export default function ChatHome() {
  const { user, accessToken } = useOutletContext<{
    user: User;
    accessToken: string | null;
  }>();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const seedQuery = params.get("q");

  if (!accessToken) {
    return (
      <div className="flex h-[100dvh] flex-col bg-bg">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b border-border/40 bg-bg/80 px-4 backdrop-blur-xl">
          <BackButton />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-text-primary">
              Ask DocSavvy
            </h1>
            <p className="truncate text-[11px] text-text-secondary">
              Searches across all your documents
            </p>
          </div>
          <div
            aria-hidden
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-accent/20 to-accent-light/10 ring-1 ring-inset ring-accent/20"
          >
            <Icon name="sparkles" size={16} color="#A78BFA" />
          </div>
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
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b border-border/40 bg-bg/80 px-4 backdrop-blur-xl">
        <BackButton />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-semibold tracking-tight text-text-primary">
            Ask DocSavvy
          </h1>
          <p className="truncate text-[11px] text-text-secondary">
            Searches across all your documents
          </p>
        </div>
        <div
          aria-hidden
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-accent/20 to-accent-light/10 ring-1 ring-inset ring-accent/20"
        >
          <Icon name="sparkles" size={16} color="#A78BFA" />
        </div>
      </header>

      <div className="min-h-0 flex-1">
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
            <div className="flex w-full max-w-md flex-col items-center gap-7 px-4 text-center">
              <div className="relative">
                <div
                  aria-hidden
                  className="absolute inset-0 -z-10 animate-pulse rounded-3xl bg-accent/20 blur-2xl"
                />
                <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-accent to-accent-light shadow-lg shadow-accent/40">
                  <Icon name="sparkles" size={28} color="#FFFFFF" />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <h2 className="text-[22px] font-semibold tracking-tight text-text-primary">
                  Ask anything about your documents
                </h2>
                <p className="text-[14px] leading-relaxed text-text-secondary">
                  Answers cite the exact page and region they came from.
                </p>
              </div>

              <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    className="group flex items-start gap-3 rounded-2xl border border-border/70 bg-surface/60 px-3.5 py-3 text-left transition-all hover:border-accent/40 hover:bg-surface active:scale-[0.99]"
                    onClick={() =>
                      navigate(`/chat?q=${encodeURIComponent(s.label)}`)
                    }
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/15 ring-1 ring-inset ring-accent/20 transition-colors group-hover:bg-accent/25">
                      <Icon name={s.icon} size={15} color="#A78BFA" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[13.5px] font-medium leading-snug text-text-primary">
                        {s.label}
                      </span>
                      <span className="text-[11px] text-text-secondary">
                        {s.hint}
                      </span>
                    </span>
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
