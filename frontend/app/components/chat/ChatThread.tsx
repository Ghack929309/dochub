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
  ChatBbox,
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
  onCitationBbox,
}: {
  userId: string;
  accessToken: string | null;
  scope: ChatScope;
  documentId?: string | null;
  documentTitle?: string | null;
  conversationId: string | null;
  onConversationCreated?: (conv: Conversation) => void;
  initialQuery?: string | null;
  emptyState?: React.ReactNode;
  /** When provided, citation clicks with bbox data call this instead of navigating. */
  onCitationBbox?: (page: number, bbox: ChatBbox) => void;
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

  // Auto-scroll to bottom when messages change — but only when the user
  // is already near the bottom. This prevents yanking the viewport when
  // the user scrolls up to re-read an earlier turn while a stream is in
  // flight.
  const stickyBottomRef = useRef(true);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distanceFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight;
      stickyBottomRef.current = distanceFromBottom < 80;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (!stickyBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [conversation?.messages.length, conversation?.messages.at(-1)?.content]);

  // NOTE: We deliberately do NOT abort the stream on unmount. React 18
  // StrictMode (dev) simulates an unmount/remount cycle, which would kill
  // the auto-sent initial query mid-flight while `initialHandledRef`
  // (refs persist across StrictMode remount) prevents a re-send. The user
  // can always stop a stream explicitly via the Composer's stop button.

  const send = async (text: string) => {
    if (busy || !accessToken) return;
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

    // Exclude messages with empty content (e.g. placeholder/error turns that
    // never received a response) and any errored assistant turns. The backend
    // validates content with min_length=1, so forwarding empty strings would
    // cause a 422 on the very next request.
    const priorMessages = (conv.messages ?? [])
      .filter((m) => m.content.trim().length > 0 && !m.error)
      .map((m) => ({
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

    // ----- Streaming delta batcher --------------------------------------
    // The model emits ~1 token per 30-60ms; persisting + re-rendering on
    // every token causes wasted work. We coalesce all tokens that arrive
    // within a single animation frame into one `appendAssistantDelta`
    // call, so React renders at most ~60fps regardless of token rate.
    let pendingDelta = "";
    let rafHandle: number | null = null;
    const flushDelta = () => {
      rafHandle = null;
      if (!pendingDelta) return;
      const chunk = pendingDelta;
      pendingDelta = "";
      store.appendAssistantDelta(conv.id, assistantMsg.id, chunk);
    };
    const scheduleDelta = (delta: string) => {
      pendingDelta += delta;
      if (rafHandle != null) return;
      if (typeof requestAnimationFrame === "function") {
        rafHandle = requestAnimationFrame(flushDelta);
      } else {
        // SSR/Node fallback (shouldn't run in production browsers).
        rafHandle = setTimeout(flushDelta, 16) as unknown as number;
      }
    };
    const cancelPendingDelta = () => {
      if (rafHandle != null) {
        if (typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(rafHandle);
        } else {
          clearTimeout(rafHandle);
        }
        rafHandle = null;
      }
    };

    try {
      for await (const phase of chatStream(
        accessToken,
        requestBody,
        ctrl.signal,
      )) {
        if (phase.phase === "retrieving" && "stage" in phase && phase.stage) {
          store.updateMessageStage(conv.id, assistantMsg.id, phase.stage);
        } else if (phase.phase === "sources") {
          // Flush any buffered deltas first so sources don't paint over
          // mid-stream content visually.
          if (pendingDelta) {
            cancelPendingDelta();
            flushDelta();
          }
          store.setMessageSources(conv.id, assistantMsg.id, phase.sources);
        } else if (phase.phase === "content") {
          scheduleDelta(phase.delta);
        } else if (phase.phase === "done") {
          cancelPendingDelta();
          flushDelta();
          store.finalizeMessage(conv.id, assistantMsg.id);
        } else if (phase.phase === "error") {
          cancelPendingDelta();
          pendingDelta = "";
          store.finalizeMessage(conv.id, assistantMsg.id, {
            error: phase.detail || "Something went wrong.",
          });
        }
      }
      // Stream ended without an explicit `done` (e.g. server closed
      // gracefully) — make sure trailing tokens are committed.
      cancelPendingDelta();
      flushDelta();
    } catch (err: unknown) {
      cancelPendingDelta();
      // Drain any tokens we already received so the partial answer is
      // preserved alongside the error message.
      flushDelta();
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
    <div className="relative flex h-full flex-col bg-bg">
      <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-hide">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center px-4">
            {emptyState ?? null}
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-6 pb-10">
            {messages.map((m: ChatMessage) => (
              <MessageBubble
                key={m.id}
                message={m}
                onCitationBbox={onCitationBbox}
              />
            ))}
          </div>
        )}
      </div>

      {/* Soft fade so streaming text doesn't visually collide with the
          composer when the list scrolls behind it. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-[88px] h-8 bg-gradient-to-t from-bg to-transparent"
      />

      <div className="shrink-0 px-3 pt-2 pb-[max(env(safe-area-inset-bottom),12px)]">
        <div className="mx-auto w-full max-w-3xl">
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
          <p className="mt-2 text-center text-[10.5px] text-text-muted">
            DocSavvy can make mistakes. Verify important details against the
            cited sources.
          </p>
        </div>
      </div>
    </div>
  );
}
