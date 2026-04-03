import { supabase } from "./supabase";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

async function getAuthHeaders(): Promise<HeadersInit> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Not authenticated");
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

export async function computeSHA256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function checkDuplicates(
  hashes: string[],
): Promise<{ sha256_hash: string; document_id: string; filename: string }[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API_BASE}/upload/check-duplicate`, {
    method: "POST",
    headers,
    body: JSON.stringify({ sha256_hashes: hashes }),
  });
  if (!res.ok) throw new Error("Duplicate check failed");
  const data = await res.json();
  return data.duplicates;
}

export async function requestPresignedUrl(
  filename: string,
  contentType: string,
  fileSize: number,
  sha256Hash: string,
): Promise<{ upload_url: string; object_key: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API_BASE}/upload/presign`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      filename,
      content_type: contentType,
      file_size: fileSize,
      sha256_hash: sha256Hash,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Presign failed" }));
    throw new Error(err.detail || "Presign failed");
  }
  return res.json();
}

export async function uploadFileToTigris(
  uploadUrl: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable)
        onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed: ${xhr.status}`));
    xhr.onerror = () => reject(new Error("Upload network error"));
    xhr.send(file);
  });
}

export async function confirmUpload(
  objectKey: string,
  filename: string,
  contentType: string,
  fileSize: number,
  sha256Hash: string,
) {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API_BASE}/upload/confirm`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      object_key: objectKey,
      filename,
      content_type: contentType,
      file_size: fileSize,
      sha256_hash: sha256Hash,
    }),
  });
  if (!res.ok) throw new Error("Confirm failed");
  return res.json();
}
