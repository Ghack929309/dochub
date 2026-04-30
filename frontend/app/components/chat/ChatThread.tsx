import { useEffect, useMemo, useRef, useState } from "react";
import { Composer } from "./Composer";
import { MessageBubble } from "./MessageBubble";
import { chatStream } from "~/services/api";
import {
  makeAssistantPlaceholder,
  makeUserMessage,
  useConversations,
} from "~/hooks/useConversations";
import type {
  ChatMessage,
  ChatRequestBody,
  ChatScope,
  Conversation,
} from "~/types/chat";

/**
 * Drives a single conversation: rendering the message list, sending the
 * user turn, streaming the assistant response, and persisting deltas to
 * the localStorage-backed `useConversations` store.
 *
 * Performance notes:
 *  - The streaming generator pushes deltas through `appendAssistantDelta`,
 *    which mutates the message in-place inside a ref to avoid O(N×M)
 *    reconciliation work per token.
 *  - The MessageBubble component is memoized so untouched messages don't
 *    re-render while the assistant streams the active one.
 *  - AbortController lets us cancel cleanly on unmount or stop.
 */
export function ChatThread({
  userId,
  accessToken,
  scope,
  documentId,
  documentTitle,
  conversationId,
  onConversationCreated,
  initialQuery,
  emptyState,
}: {
  userId: string;
  accessToken: string;
  scope: ChatScope;
  documentId?: string | null;
  documentTitle?: string | null;
  conversationId: string | null;
  onConversationCreated?: (conv: Conversation) => void;
  initialQuery?: string | null;
  emptyState?: React.ReactNode;
}) {
  const store = useConversations(userId);
  const [activeId, setActiveId] = useState<string | null>(conversationId);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const initialHandledRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Sync external conversation id changes
  useEffect(() => {
    setActiveId(conversationId);
  }, [conversationId]);

  const conversation = useMemo<Conversation | undefined>(() => {
    if (!activeId) return undefined;
    return store.conversations.find((c) => c.id === activeId);
  }, [store.conversations, activeId]);

  // Auto-scroll to bottom when messages change.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [conversation?.messages.length, conversation?.messages.at(-1)?.content]);

  // NOTE: We deliberately do NOT abort the stream on unmount. React 18
  // StrictMode (dev) simulates an unmount/remount cycle, which would kill
  // the auto-sent initial query mid-flight while `initialHandledRef`
  // (refs persist across StrictMode remount) prevents a re-send. The user
  // can always stop a stream explicitly via the Composer's stop button.

  const send = async (text: string) => {
    if (busy) return;
    let conv = conversation;
    if (!conv) {
      conv = store.createConversation({
        scope,
        documentId,
        documentTitle,
        title: text.slice(0, 60),
      });
      setActiveId(conv.id);
      onConversationCreated?.(conv);
    } else if (conv.messages.length === 0) {
      // Set a meaningful title from the first user message.
      store.setConversationTitle(conv.id, text.slice(0, 60));
    }

    const userMsg = makeUserMessage(text);
    const assistantMsg = makeAssistantPlaceholder();
    store.appendMessage(conv.id, userMsg);
    store.appendMessage(conv.id, assistantMsg);

    const priorMessages = (conv.messages ?? []).map((m) => ({
      role: m.role,
      content: m.content,
    }));
    const requestBody: ChatRequestBody = {
      messages: [...priorMessages, { role: "user", content: text }],
      scope,
      document_id: scope === "document" ? (documentId ?? null) : null,
    };

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);

    try {
      for await (const phase of chatStream(
        accessToken,
        requestBody,
        ctrl.signal,
      )) {
        if (phase.phase === "sources") {
          store.setMessageSources(conv.id, assistantMsg.id, phase.sources);
        } else if (phase.phase === "content") {
          store.appendAssistantDelta(conv.id, assistantMsg.id, phase.delta);
        } else if (phase.phase === "done") {
          store.finalizeMessage(conv.id, assistantMsg.id);
        } else if (phase.phase === "error") {
          store.finalizeMessage(conv.id, assistantMsg.id, {
            error: phase.detail || "Something went wrong.",
          });
        }
      }
    } catch (err: unknown) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      store.finalizeMessage(conv.id, assistantMsg.id, {
        error: aborted
          ? "Stopped."
          : ((err as Error).message ?? "Network error."),
      });
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const stop = () => {
    abortRef.current?.abort();
  };

  // Auto-send seeded query (e.g., from /chat?q=… deep link). Run once.
  useEffect(() => {
    if (!initialHandledRef.current && initialQuery && store.hydrated && !busy) {
      initialHandledRef.current = true;
      void send(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, store.hydrated]);

  const messages = conversation?.messages ?? [];

  return (
    <div className="flex h-full flex-col bg-bg">
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 pt-4 pb-4 scrollbar-hide"
      >
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            {emptyState ?? null}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map((m: ChatMessage) => (
              <MessageBubble key={m.id} message={m} />
            ))}
          </div>
        )}
      </div>
      <div className="shrink-0 border-t border-border/50 bg-bg/95 backdrop-blur-sm px-3 pt-2 pb-[max(env(safe-area-inset-bottom),12px)]">
        <Composer
          onSend={send}
          onStop={stop}
          busy={busy}
          placeholder={
            scope === "document"
              ? "Ask about this document…"
              : "Ask anything about your documents…"
          }
          autoFocus
        />
      </div>
    </div>
  );
}
