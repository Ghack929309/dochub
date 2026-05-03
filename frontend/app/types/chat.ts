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
  /** Current retrieval stage — drives the ThinkingDots label while pending. */
  pendingStage?: "searching" | "expanding" | "reranking";
  /** Set when the assistant turn errored out (rendered in red). */
  error?: string;
}

export interface ChatBbox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * One provenance box from the chunk — typically a single paragraph, table
 * cell, or line of text. A chunk usually has many of these. The chunk's
 * top-level `bbox` is their union; rendering the union alone produces
 * highlights that span the entire chunk content (often most of a page).
 * Rendering these individually pinpoints the actual text regions.
 */
export interface ChatSourceBox {
  page: number;
  bbox: ChatBbox;
  /** Page dimensions in Docling pts — for accurate aspect-ratio overlay. */
  page_w?: number | null;
  page_h?: number | null;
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
  /** Raw page dimensions in Docling pts — used to compute correct overlay size. */
  page_w?: number | null;
  page_h?: number | null;
  /**
   * Per-doc-item bboxes that make up this chunk. When present and
   * non-trivial (length > 1), the UI prefers these over the coarse
   * union `bbox` because they pinpoint the actual text regions.
   */
  source_bboxes?: ChatSourceBox[] | null;
  bbox_source?: string | null;
  snippet: string;
  /**
   * Backend-computed relevance score in [0, 1] blended from semantic
   * similarity (vector) and keyword rank. The backend has already
   * filtered out sources below the confidence threshold; this field is
   * surfaced so the UI can communicate match strength to the user.
   */
  confidence?: number;
  /**
   * Whether this source should be rendered as a visible card in the
   * citation list. The model is fed every retrieved chunk (so it can
   * answer fact questions even when the answer is in a low-confidence
   * chunk), but the UI only surfaces high-confidence ones to keep the
   * source list focused. Hidden sources still render an anchor stub so
   * `[N]` citation pills in the answer text always resolve to a target.
   */
  displayed?: boolean;
  score: number;
}

export type ChatScope = "global" | "document";

/**
 * Argument passed to onCitationBbox when the user clicks a citation that
 * has spatial info. Captures the chunk's primary location AND the per-
 * doc-item sub-bboxes so the renderer can pick the appropriate granularity.
 */
export interface ChatCitationLocation {
  page: number;
  bbox: ChatBbox;
  page_w?: number | null;
  page_h?: number | null;
  source_bboxes?: ChatSourceBox[] | null;
}

export type CitationBboxHandler = (location: ChatCitationLocation) => void;

export interface ChatRequestBody {
  messages: { role: ChatRole; content: string }[];
  scope: ChatScope;
  document_id?: string | null;
  limit?: number;
}

/** Server-Sent Events payload shape from POST /chat/stream. */
export type ChatStreamPhase =
  | { phase: "retrieving"; stage?: "searching" | "expanding" | "reranking" }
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
