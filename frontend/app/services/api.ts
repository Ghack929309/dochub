const API_BASE = import.meta.env.VITE_API_URL || "/api";

function authHeaders(token: string): HeadersInit {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

export interface ApiDocument {
  id: string;
  user_id: string;
  title: string;
  filename: string | null;
  content_type: string | null;
  file_type: string;
  file_size: number;
  sha256_hash: string | null;
  object_key: string | null;
  status: string;
  source: string;
  category: string;
  summary: string | null;
  tags: string[] | null;
  language: string | null;
  page_count: number | null;
  chunk_count: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface JobStatus {
  id: string;
  document_id: string;
  status: "QUEUED" | "IN_PROGRESS" | "COMPLETED" | "FAILED";
  started_at: string;
  completed_at: string | null;
  updated_at: string;
  error_message: string | null;
}

export interface FetchDocumentsParams {
  limit?: number;
  offset?: number;
  status?: string;
  category?: string;
  search?: string;
  sort_by?: "date" | "title" | "size";
  sort_order?: "asc" | "desc";
  file_types?: string[];
  date_from?: string;
  date_to?: string;
}

export async function fetchDocuments(
  token: string,
  params: FetchDocumentsParams = {},
): Promise<ApiDocument[]> {
  const searchParams = new URLSearchParams();
  if (params.limit) searchParams.set("limit", String(params.limit));
  if (params.offset) searchParams.set("offset", String(params.offset));
  if (params.status) searchParams.set("status", params.status);
  if (params.category) searchParams.set("category", params.category);
  if (params.search) searchParams.set("search", params.search);
  if (params.sort_by) searchParams.set("sort_by", params.sort_by);
  if (params.sort_order) searchParams.set("sort_order", params.sort_order);
  if (params.file_types?.length) {
    params.file_types.forEach((ft) => searchParams.append("file_types", ft));
  }
  if (params.date_from) searchParams.set("date_from", params.date_from);
  if (params.date_to) searchParams.set("date_to", params.date_to);

  const qs = searchParams.toString();
  const url = `${API_BASE}/documents${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { headers: authHeaders(token) });
  if (!res.ok) throw new Error("Failed to fetch documents");
  return res.json();
}

export async function fetchDocument(
  token: string,
  id: string,
): Promise<ApiDocument> {
  const res = await fetch(`${API_BASE}/documents/${id}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch document");
  return res.json();
}

export async function updateDocument(
  token: string,
  id: string,
  updates: { title?: string; category?: string; tags?: string[] },
): Promise<ApiDocument> {
  const res = await fetch(`${API_BASE}/documents/${id}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error("Failed to update document");
  return res.json();
}

export async function deleteDocument(token: string, id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/documents/${id}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to delete document");
}

export interface BulkDeleteResponse {
  deleted: number;
  errors: string[];
}

export async function deleteDocuments(
  token: string,
  ids: string[],
): Promise<BulkDeleteResponse> {
  const res = await fetch(`${API_BASE}/documents/bulk-delete`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ ids }),
  });
  if (!res.ok) throw new Error("Failed to delete documents");
  return res.json();
}

export async function fetchDocumentUrl(
  token: string,
  id: string,
): Promise<{
  url: string;
  content_type: string | null;
  filename: string | null;
}> {
  const res = await fetch(`${API_BASE}/documents/${id}/url`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to get document URL");
  return res.json();
}

export async function fetchJobStatus(
  token: string,
  documentId: string,
): Promise<JobStatus> {
  const res = await fetch(`${API_BASE}/jobs/${documentId}/status`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch job status");
  return res.json();
}

export async function fetchJobHistory(
  token: string,
  documentId: string,
): Promise<JobStatus[]> {
  const res = await fetch(`${API_BASE}/jobs/${documentId}/history`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch job history");
  return res.json();
}

export interface ReindexJobResponse {
  job_id: string;
  msg_id?: string;
  status: string;
}

export type ReindexJobStatus =
  | "PENDING"
  | "RUNNING"
  | "PAUSED"
  | "CANCELLED"
  | "COMPLETED"
  | "FAILED"
  | "idle";

export interface ReindexJobStatusResponse {
  id?: string;
  status: ReindexJobStatus;
  total_docs?: number;
  processed_docs?: number;
  skipped_docs?: number;
  failed_docs?: number;
  total_tokens?: number;
  run_label?: string;
  triggered_by?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at?: string;
  error_message?: string | null;
}

export interface AdminReindexJobsResponse {
  jobs: ReindexJobStatusResponse[];
  total: number;
  limit: number;
  offset: number;
}

export interface UsageStats {
  storage_used: number;
  document_count: number;
  total_tokens_used: number;
  total_cost: number;
}

export async function fetchUsage(token: string): Promise<UsageStats> {
  const res = await fetch(`${API_BASE}/usage`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch usage");
  return res.json();
}

export async function retryDocument(
  token: string,
  documentId: string,
): Promise<{ job_id: string; status: string }> {
  const res = await fetch(`${API_BASE}/jobs/${documentId}/retry`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    let msg = "Failed to retry document";
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export async function reprocessDocument(
  token: string,
  documentId: string,
): Promise<{ job_id: string; status: string }> {
  const res = await fetch(`${API_BASE}/jobs/${documentId}/reprocess`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    let msg = "Failed to reprocess document";
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export async function triggerReindex(
  token: string,
): Promise<ReindexJobResponse> {
  const res = await fetch(`${API_BASE}/jobs/reindex`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    let msg = "Failed to reprocess documents";
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export async function fetchReindexStatus(
  token: string,
): Promise<ReindexJobStatusResponse> {
  const res = await fetch(`${API_BASE}/jobs/reindex/status`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch reindex status");
  return res.json();
}

export async function cancelReindexJob(
  token: string,
  jobId: string,
): Promise<void> {
  const res = await fetch(`${API_BASE}/jobs/reindex/${jobId}/cancel`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    let msg = "Failed to cancel reindex job";
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }
}

export async function adminFetchReindexJobs(
  token: string,
  limit = 50,
  offset = 0,
): Promise<AdminReindexJobsResponse> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  const res = await fetch(`${API_BASE}/jobs/reindex/admin?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch reindex jobs");
  return res.json();
}

export async function adminReindexAction(
  token: string,
  jobId: string,
  action: "pause" | "resume" | "cancel",
): Promise<void> {
  const res = await fetch(`${API_BASE}/jobs/reindex/${jobId}/${action}`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    let msg = `Failed to ${action} reindex job`;
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }
}

// ── Search ──────────────────────────────────────────────

export interface SearchResultItem {
  document_id: string;
  title: string;
  filename: string | null;
  category: string;
  summary: string | null;
  tags: string[];
  created_at: string | null;
  snippet: string;
  score: number;
}

export interface SearchResponse {
  results: SearchResultItem[];
  query: string;
  total: number;
}

export async function searchDocuments(
  token: string,
  query: string,
  limit = 20,
  category?: string,
): Promise<SearchResponse> {
  const body: Record<string, unknown> = { query, limit };
  if (category) body.category = category;

  const res = await fetch(`${API_BASE}/search`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = "Failed to search documents";
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export interface StreamPhase {
  phase: "content" | "final" | "done" | "error";
  results?: SearchResultItem[];
  total?: number;
  detail?: string;
}

export async function* searchDocumentsStream(
  token: string,
  query: string,
  limit = 20,
  category?: string,
  signal?: AbortSignal,
): AsyncGenerator<StreamPhase> {
  const body: Record<string, unknown> = { query, limit };
  if (category) body.category = category;

  const res = await fetch(`${API_BASE}/search/stream`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    let msg = "Failed to search documents";
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }

  if (!res.body) {
    throw new Error("Streaming response body is unavailable");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // Parse SSE messages: each message ends with a blank line (\n\n).
      let boundary: number;
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const message = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);

        // Extract the "data:" line from the SSE message
        let data = "";
        for (const line of message.split("\n")) {
          if (line.startsWith("data: ")) {
            data += line.slice(6);
          } else if (line.startsWith("data:")) {
            data += line.slice(5);
          }
        }
        if (data) {
          yield JSON.parse(data) as StreamPhase;
        }
      }
    }
    // Flush any trailing message without final \n\n
    if (buffer.trim()) {
      let data = "";
      for (const line of buffer.split("\n")) {
        if (line.startsWith("data: ")) {
          data += line.slice(6);
        } else if (line.startsWith("data:")) {
          data += line.slice(5);
        }
      }
      if (data) {
        yield JSON.parse(data) as StreamPhase;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

// ── Chat ────────────────────────────────────────────────

import type { ChatRequestBody, ChatStreamPhase } from "~/types/chat";

/**
 * POST /chat/stream — streaming RAG chat completion.
 *
 * Yields phase objects as they arrive over SSE. Supports cancellation via
 * AbortSignal so the React component can abort an in-flight stream cleanly
 * (e.g. on unmount or user-initiated stop).
 */
export async function* chatStream(
  token: string,
  body: ChatRequestBody,
  signal?: AbortSignal,
): AsyncGenerator<ChatStreamPhase> {
  const res = await fetch(`${API_BASE}/chat/stream`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    let msg = "Failed to start chat";
    try {
      const err = await res.json();
      if (err.detail) msg = err.detail;
    } catch {}
    throw new Error(msg);
  }

  if (!res.body) {
    throw new Error("Streaming response body is unavailable");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const drainMessage = (message: string): ChatStreamPhase | null => {
    let data = "";
    for (const line of message.split("\n")) {
      if (line.startsWith("data: ")) data += line.slice(6);
      else if (line.startsWith("data:")) data += line.slice(5);
    }
    if (!data) return null;
    try {
      return JSON.parse(data) as ChatStreamPhase;
    } catch {
      return null;
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let boundary: number;
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const message = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const phase = drainMessage(message);
        if (phase) yield phase;
      }
    }
    if (buffer.trim()) {
      const phase = drainMessage(buffer);
      if (phase) yield phase;
    }
  } finally {
    reader.releaseLock();
  }
}
