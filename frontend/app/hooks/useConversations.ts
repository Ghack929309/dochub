/**
 * useConversations — ephemeral chat history persisted in localStorage.
 *
 * Per the v1 product decision, conversations are NOT stored server-side.
 * They live in the browser, scoped per Supabase user id, and are capped at
 * 50 conversations to keep storage bounded. The hook is SSR-safe (lazily
 * loads on mount) and exposes a small CRUD surface plus a `streaming`
 * mutation primitive that can append delta tokens without rewriting the
 * entire conversation on every keystroke.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ChatMessage,
  ChatScope,
  ChatSource,
  Conversation,
} from "~/types/chat";

const MAX_CONVERSATIONS = 50;
const STORAGE_PREFIX = "docorg.chat.v1.";

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

function nowMs(): number {
  return Date.now();
}

function nowIso(): string {
  return new Date().toISOString();
}

function generateId(prefix: string): string {
  // crypto.randomUUID is available in all modern browsers and SSR Node 18+.
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2)}_${nowMs()}`;
}

function loadAll(userId: string): Conversation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Conversation[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function saveAll(userId: string, list: Conversation[]): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = list
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONVERSATIONS);
    window.localStorage.setItem(storageKey(userId), JSON.stringify(trimmed));
  } catch {
    // QuotaExceededError or private mode — silently drop. Chat still works.
  }
}

export interface UseConversations {
  conversations: Conversation[];
  hydrated: boolean;
  getConversation: (id: string) => Conversation | undefined;
  createConversation: (init: {
    scope: ChatScope;
    documentId?: string | null;
    documentTitle?: string | null;
    title?: string;
  }) => Conversation;
  appendMessage: (conversationId: string, message: ChatMessage) => void;
  updateMessage: (
    conversationId: string,
    messageId: string,
    patch: Partial<ChatMessage>,
  ) => void;
  appendAssistantDelta: (
    conversationId: string,
    messageId: string,
    delta: string,
  ) => void;
  setMessageSources: (
    conversationId: string,
    messageId: string,
    sources: ChatSource[],
  ) => void;
  updateMessageStage: (
    conversationId: string,
    messageId: string,
    stage: ChatMessage["pendingStage"],
  ) => void;
  finalizeMessage: (
    conversationId: string,
    messageId: string,
    patch?: Partial<ChatMessage>,
  ) => void;
  setConversationTitle: (conversationId: string, title: string) => void;
  deleteConversation: (id: string) => void;
  clearAll: () => void;
}

export function useConversations(
  userId: string | null | undefined,
): UseConversations {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [hydrated, setHydrated] = useState(false);
  // Mirror state in a ref so streaming updates don't fight React batching.
  const ref = useRef<Conversation[]>([]);

  useEffect(() => {
    if (!userId) {
      setConversations([]);
      ref.current = [];
      setHydrated(true);
      return;
    }
    const loaded = loadAll(userId);
    ref.current = loaded;
    setConversations(loaded);
    setHydrated(true);
  }, [userId]);

  const commit = useCallback(
    (next: Conversation[]) => {
      ref.current = next;
      setConversations(next);
      if (userId) saveAll(userId, next);
    },
    [userId],
  );

  const getConversation = useCallback(
    (id: string) => ref.current.find((c) => c.id === id),
    [],
  );

  const createConversation = useCallback<
    UseConversations["createConversation"]
  >(
    ({ scope, documentId, documentTitle, title }) => {
      const conv: Conversation = {
        id: generateId("conv"),
        title: title ?? "New conversation",
        scope,
        documentId: documentId ?? null,
        documentTitle: documentTitle ?? null,
        messages: [],
        createdAt: nowMs(),
        updatedAt: nowMs(),
      };
      commit([conv, ...ref.current]);
      return conv;
    },
    [commit],
  );

  const appendMessage = useCallback<UseConversations["appendMessage"]>(
    (conversationId, message) => {
      const next = ref.current.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: [...c.messages, message],
              updatedAt: nowMs(),
            }
          : c,
      );
      commit(next);
    },
    [commit],
  );

  const updateMessage = useCallback<UseConversations["updateMessage"]>(
    (conversationId, messageId, patch) => {
      const next = ref.current.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === messageId ? { ...m, ...patch } : m,
              ),
              updatedAt: nowMs(),
            }
          : c,
      );
      commit(next);
    },
    [commit],
  );

  // Hot path: streaming deltas. We want React to actually re-render the
  // assistant bubble per token, so we must produce a fresh message object
  // (memoized children compare by reference). We still avoid the full O(N)
  // conversation array clone work by only replacing the one message and the
  // one conversation that changed.
  const pendingPersist = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appendAssistantDelta = useCallback<
    UseConversations["appendAssistantDelta"]
  >(
    (conversationId, messageId, delta) => {
      const list = ref.current;
      let convIdx = -1;
      let msgIdx = -1;
      for (let i = 0; i < list.length; i++) {
        if (list[i].id === conversationId) {
          convIdx = i;
          const msgs = list[i].messages;
          for (let j = 0; j < msgs.length; j++) {
            if (msgs[j].id === messageId) {
              msgIdx = j;
              break;
            }
          }
          break;
        }
      }
      if (convIdx === -1 || msgIdx === -1) {
        return;
      }

      const conv = list[convIdx];
      const oldMsg = conv.messages[msgIdx];
      const newMsg = {
        ...oldMsg,
        content: (oldMsg.content ?? "") + delta,
      };
      const newMessages = conv.messages.slice();
      newMessages[msgIdx] = newMsg;
      const newConv = {
        ...conv,
        messages: newMessages,
        updatedAt: nowMs(),
      };
      const next = list.slice();
      next[convIdx] = newConv;
      ref.current = next;
      setConversations(next);

      if (userId) {
        if (pendingPersist.current) clearTimeout(pendingPersist.current);
        pendingPersist.current = setTimeout(() => {
          saveAll(userId, ref.current);
        }, 600);
      }
    },
    [userId],
  );

  const setMessageSources = useCallback<UseConversations["setMessageSources"]>(
    (conversationId, messageId, sources) => {
      updateMessage(conversationId, messageId, { sources });
    },
    [updateMessage],
  );

  const updateMessageStage = useCallback<
    UseConversations["updateMessageStage"]
  >(
    (conversationId, messageId, stage) => {
      updateMessage(conversationId, messageId, { pendingStage: stage });
    },
    [updateMessage],
  );

  const finalizeMessage = useCallback<UseConversations["finalizeMessage"]>(
    (conversationId, messageId, patch) => {
      if (pendingPersist.current) {
        clearTimeout(pendingPersist.current);
        pendingPersist.current = null;
      }
      updateMessage(conversationId, messageId, { pending: false, ...patch });
    },
    [updateMessage],
  );

  const setConversationTitle = useCallback<
    UseConversations["setConversationTitle"]
  >(
    (conversationId, title) => {
      const next = ref.current.map((c) =>
        c.id === conversationId ? { ...c, title, updatedAt: nowMs() } : c,
      );
      commit(next);
    },
    [commit],
  );

  const deleteConversation = useCallback<
    UseConversations["deleteConversation"]
  >(
    (id) => {
      commit(ref.current.filter((c) => c.id !== id));
    },
    [commit],
  );

  const clearAll = useCallback(() => {
    commit([]);
  }, [commit]);

  return {
    conversations,
    hydrated,
    getConversation,
    createConversation,
    appendMessage,
    updateMessage,
    appendAssistantDelta,
    setMessageSources,
    updateMessageStage,
    finalizeMessage,
    setConversationTitle,
    deleteConversation,
    clearAll,
  };
}

export function makeUserMessage(content: string): ChatMessage {
  return {
    id: generateId("msg"),
    role: "user",
    content,
    ts: nowIso(),
  };
}

export function makeAssistantPlaceholder(): ChatMessage {
  return {
    id: generateId("msg"),
    role: "assistant",
    content: "",
    ts: nowIso(),
    pending: true,
  };
}
