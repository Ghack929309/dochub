import { useNavigate, useOutletContext } from "react-router";
import type { User } from "@supabase/supabase-js";
import { ChatThread } from "~/components/chat/ChatThread";
import { BackButton } from "~/components/backButton";
import { Icon } from "~/components/Icon";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/document-chat";

export function meta({ data }: Route.MetaArgs) {
  return [
    { title: `Ask: ${data?.document?.title ?? "Document"} - DocSavvy` },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { document: null };

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!params.id || !uuidRegex.test(params.id)) {
    return { document: null };
  }

  const doc = await prisma.document.findFirst({
    where: { id: params.id, userId: user.id },
    select: { id: true, title: true, category: true },
  });
  return { document: doc };
}

export default function DocumentChat({ loaderData }: Route.ComponentProps) {
  const { user, accessToken } = useOutletContext<{
    user: User;
    accessToken: string | null;
  }>();
  const navigate = useNavigate();
  const data = loaderData as
    | {
        document: { id: string; title: string; category: string | null } | null;
      }
    | undefined;
  const doc = data?.document;
  if (!doc) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-bg p-6 text-center">
        <p className="text-text-secondary">Document not found.</p>
        <BackButton />
      </div>
    );
  }

  if (!accessToken) {
    return (
      <div className="flex h-dvh flex-col bg-bg">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/50 bg-bg/95 px-4 backdrop-blur-sm">
          <BackButton />
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-semibold text-text-primary truncate">
              {doc.title}
            </h1>
            <p className="text-[11px] text-text-secondary">
              Scoped to this document
            </p>
          </div>
          <Icon name="file-text" size={20} color="#6366F1" />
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
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/50 bg-bg/95 px-4 backdrop-blur-sm">
        <BackButton />
        <div className="flex-1 min-w-0">
          <h1 className="text-base font-semibold text-text-primary truncate">
            {doc.title}
          </h1>
          <p className="text-[11px] text-text-secondary">
            Scoped to this document
          </p>
        </div>
        <Icon name="file-text" size={20} color="#6366F1" />
      </header>

      <div className="flex-1 min-h-0">
        <ChatThread
          userId={user.id}
          accessToken={accessToken}
          scope="document"
          documentId={doc.id}
          documentTitle={doc.title}
          conversationId={null}
          emptyState={
            <div className="flex flex-col gap-3 items-center text-center max-w-xs px-4">
              <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-accent/15">
                <Icon name="file-text" size={26} color="#A78BFA" />
              </div>
              <h2 className="text-lg font-semibold text-text-primary">
                Ask about this document
              </h2>
              <p className="text-sm text-text-secondary">
                Answers will cite specific pages from "{doc.title}".
              </p>
            </div>
          }
        />
      </div>
    </div>
  );
}
