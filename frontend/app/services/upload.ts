const API_BASE = import.meta.env.VITE_API_URL || "/api";

function authHeaders(token: string): HeadersInit {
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
  token: string,
  hashes: string[],
): Promise<{ sha256_hash: string; document_id: string; filename: string }[]> {
  const BATCH_SIZE = 100;
  const headers = authHeaders(token);
  const results: {
    sha256_hash: string;
    document_id: string;
    filename: string;
  }[] = [];

  for (let i = 0; i < hashes.length; i += BATCH_SIZE) {
    const batch = hashes.slice(i, i + BATCH_SIZE);
    const res = await fetch(`${API_BASE}/upload/check-duplicate`, {
      method: "POST",
      headers,
      body: JSON.stringify({ sha256_hashes: batch }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      const msg =
        err?.detail?.[0]?.msg ?? err?.detail ?? "Duplicate check failed";
      throw new Error(typeof msg === "string" ? msg : "Duplicate check failed");
    }
    const data = await res.json();
    results.push(...data.duplicates);
  }

  return results;
}

export async function requestPresignedUrl(
  token: string,
  filename: string,
  contentType: string,
  fileSize: number,
  sha256Hash: string,
): Promise<{ upload_url: string; object_key: string }> {
  const headers = authHeaders(token);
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
  token: string,
  objectKey: string,
  filename: string,
  contentType: string,
  fileSize: number,
  sha256Hash: string,
  source: string = "Upload",
) {
  const headers = authHeaders(token);
  const res = await fetch(`${API_BASE}/upload/confirm`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      object_key: objectKey,
      filename,
      content_type: contentType,
      file_size: fileSize,
      sha256_hash: sha256Hash,
      source,
    }),
  });
  if (!res.ok) throw new Error("Confirm failed");
  return res.json();
}
