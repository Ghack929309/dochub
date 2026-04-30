/**
 * Chat types — shared between the streaming API client and the UI.
 *
 * Conversations are ephemeral (localStorage); see useConversations.ts.
 */

export type ChatRole = "user" | "assistant" | "system";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  /** ISO timestamp */
  ts: string;
  /** Sources attached to an assistant message (set when phase=sources arrives). */
  sources?: ChatSource[];
  /** True while the assistant is streaming this message. */
  pending?: boolean;
  /** Set when the assistant turn errored out (rendered in red). */
  error?: string;
}

export interface ChatBbox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ChatSource {
  /** 1-indexed citation key referenced as [n] in assistant text. */
  n: number;
  document_id: string;
  title: string;
  filename?: string | null;
  category: string;
  page?: number | null;
  bbox?: ChatBbox | null;
  bbox_source?: string | null;
  snippet: string;
  score: number;
}

export type ChatScope = "global" | "document";

export interface ChatRequestBody {
  messages: { role: ChatRole; content: string }[];
  scope: ChatScope;
  document_id?: string | null;
  limit?: number;
}

/** Server-Sent Events payload shape from POST /chat/stream. */
export type ChatStreamPhase =
  | { phase: "retrieving" }
  | { phase: "sources"; sources: ChatSource[] }
  | { phase: "content"; delta: string }
  | {
      phase: "done";
      prompt_tokens?: number;
      completion_tokens?: number;
      latency_ms?: number;
    }
  | { phase: "error"; detail?: string };

export interface Conversation {
  id: string;
  title: string;
  scope: ChatScope;
  /** Set when scope=="document". */
  documentId?: string | null;
  /** Optional document title cached for display. */
  documentTitle?: string | null;
  messages: ChatMessage[];
  /** ms epoch */
  createdAt: number;
  /** ms epoch */
  updatedAt: number;
}
