import { useState, useRef, useCallback } from "react";
import { Icon } from "~/components/Icon";
import type { UploadFile } from "~/types/upload";
import {
  computeSHA256,
  checkDuplicates,
  requestPresignedUrl,
  uploadFileToTigris,
  confirmUpload,
} from "~/services/upload";

const ACCEPTED_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/png",
  "image/jpeg",
  "image/heic",
  "text/plain",
  "text/csv",
]);

const ACCEPT_STRING = ".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.heic,.txt,.csv";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileIcon(contentType: string): string {
  return contentType.startsWith("image/") ? "camera" : "file-text";
}

interface UploadSheetProps {
  accessToken: string | null;
  onClose: () => void;
}

export function UploadSheet({ accessToken, onClose }: UploadSheetProps) {
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const updateFile = useCallback((id: string, partial: Partial<UploadFile>) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, ...partial } : f)),
    );
  }, []);

  const handleFilesSelected = useCallback(
    async (fileList: FileList) => {
      const newFiles: UploadFile[] = Array.from(fileList)
        .filter((f) => ACCEPTED_TYPES.has(f.type))
        .map((file) => ({
          id: crypto.randomUUID(),
          file,
          status: "hashing" as const,
          progress: 0,
          sha256Hash: null,
          objectKey: null,
          error: null,
          duplicate: null,
        }));

      if (newFiles.length === 0) return;
      setFiles((prev) => [...prev, ...newFiles]);

      // Compute hashes
      const hashed: { id: string; hash: string }[] = [];
      for (const uf of newFiles) {
        try {
          const hash = await computeSHA256(uf.file);
          hashed.push({ id: uf.id, hash });
          setFiles((prev) =>
            prev.map((f) =>
              f.id === uf.id
                ? { ...f, sha256Hash: hash, status: "checking" }
                : f,
            ),
          );
        } catch {
          setFiles((prev) =>
            prev.map((f) =>
              f.id === uf.id
                ? { ...f, status: "error", error: "Hash computation failed" }
                : f,
            ),
          );
        }
      }

      // Check duplicates
      if (hashed.length > 0 && accessToken) {
        try {
          const duplicates = await checkDuplicates(
            accessToken,
            hashed.map((h) => h.hash),
          );
          const dupMap = new Map(
            duplicates.map((d) => [
              d.sha256_hash,
              { document_id: d.document_id, filename: d.filename },
            ]),
          );

          setFiles((prev) =>
            prev.map((f) => {
              if (!f.sha256Hash) return f;
              const dup = dupMap.get(f.sha256Hash);
              if (dup) {
                return { ...f, status: "pending", duplicate: dup };
              }
              return f.status === "checking" ? { ...f, status: "pending" } : f;
            }),
          );
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Duplicate check failed";
          setFiles((prev) =>
            prev.map((f) =>
              f.status === "checking"
                ? { ...f, status: "pending", error: message }
                : f,
            ),
          );
        }
      }
    },
    [accessToken],
  );

  const handleUploadAll = useCallback(async () => {
    if (!accessToken) return;
    setIsUploading(true);
    const pending = files.filter((f) => f.status === "pending");

    for (const uf of pending) {
      if (!uf.sha256Hash) continue;

      try {
        updateFile(uf.id, { status: "uploading", progress: 0 });

        const { upload_url, object_key } = await requestPresignedUrl(
          accessToken,
          uf.file.name,
          uf.file.type,
          uf.file.size,
          uf.sha256Hash,
        );
        updateFile(uf.id, { objectKey: object_key });

        await uploadFileToTigris(upload_url, uf.file, (progress) => {
          updateFile(uf.id, { progress });
        });

        updateFile(uf.id, { status: "confirming", progress: 100 });

        await confirmUpload(
          accessToken,
          object_key,
          uf.file.name,
          uf.file.type,
          uf.file.size,
          uf.sha256Hash,
        );

        updateFile(uf.id, { status: "done" });
      } catch (err) {
        updateFile(uf.id, {
          status: "error",
          error: err instanceof Error ? err.message : "Upload failed",
        });
      }
    }

    setIsUploading(false);
  }, [files, updateFile, accessToken]);

  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const skipFile = useCallback(
    (id: string) => {
      updateFile(id, { status: "skipped" });
    },
    [updateFile],
  );

  const keepFile = useCallback(
    (id: string) => {
      updateFile(id, { duplicate: null });
    },
    [updateFile],
  );

  const retryFile = useCallback(
    (id: string) => {
      updateFile(id, { status: "pending", error: null, progress: 0 });
    },
    [updateFile],
  );

  const pendingCount = files.filter((f) => f.status === "pending").length;
  const allDone =
    files.length > 0 &&
    files.every((f) => f.status === "done" || f.status === "skipped");

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files.length > 0) {
        handleFilesSelected(e.dataTransfer.files);
      }
    },
    [handleFilesSelected],
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Drop Zone */}
      <div
        className={`flex flex-col items-center justify-center gap-2.5 w-full h-45 rounded-2xl border-2 border-dashed cursor-pointer transition-colors ${
          isDragging ? "border-accent bg-accent/5" : "border-border"
        }`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPT_STRING}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) handleFilesSelected(e.target.files);
            e.target.value = "";
          }}
        />
        <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center">
          <Icon name="upload" size={24} color="#6366F1" />
        </div>
        <span className="text-sm font-medium text-text-primary">
          Drag & drop files here
        </span>
        <span className="text-xs text-text-secondary">
          or tap to browse · PDF, DOCX, XLSX, Images, TXT, CSV
        </span>
      </div>

      {/* File List */}
      {files.length > 0 && (
        <div className="flex flex-col gap-3 w-full max-h-[300px] overflow-y-auto scrollbar-hide">
          {files.map((uf) => (
            <div key={uf.id} className="flex flex-col w-full">
              <div
                className={`flex items-center gap-3 w-full bg-surface-2 rounded-xl px-4 py-3.5 border border-border ${
                  uf.status === "skipped" ? "opacity-50" : ""
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
                  <Icon
                    name={fileIcon(uf.file.type)}
                    size={20}
                    color="#6366F1"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm font-medium text-text-primary truncate ${
                      uf.status === "skipped" ? "line-through" : ""
                    }`}
                  >
                    {uf.file.name}
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {formatFileSize(uf.file.size)}
                    {uf.status === "hashing" && " · Hashing..."}
                    {uf.status === "checking" && " · Checking..."}
                    {uf.status === "uploading" && ` · ${uf.progress}%`}
                    {uf.status === "confirming" && " · Confirming..."}
                    {uf.status === "done" && " · Done"}
                    {uf.status === "error" && ` · ${uf.error}`}
                    {uf.status === "skipped" && " · Skipped"}
                  </p>
                  {/* Progress bar */}
                  {uf.status === "uploading" && (
                    <div className="w-full h-1.5 bg-border rounded-full mt-2">
                      <div
                        className="h-full bg-accent rounded-full transition-all"
                        style={{ width: `${uf.progress}%` }}
                      />
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {uf.status === "done" && (
                    <Icon name="check-circle" size={18} color="#22C55E" />
                  )}
                  {uf.status === "error" && (
                    <>
                      <Icon name="alert-triangle" size={18} color="#EF4444" />
                      <button onClick={() => retryFile(uf.id)}>
                        <Icon name="refresh-cw" size={16} color="#6366F1" />
                      </button>
                    </>
                  )}
                  {(uf.status === "pending" || uf.status === "error") && (
                    <button onClick={() => removeFile(uf.id)}>
                      <Icon name="x" size={18} color="#94A3B8" />
                    </button>
                  )}
                </div>
              </div>

              {/* Duplicate warning */}
              {uf.duplicate && uf.status === "pending" && (
                <div className="flex items-center gap-2 px-4 py-2 mt-1 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
                  <Icon name="alert-triangle" size={14} color="#EAB308" />
                  <span className="text-xs text-yellow-400 flex-1">
                    Duplicate of {uf.duplicate.filename}
                  </span>
                  <button
                    className="text-xs font-medium text-accent"
                    onClick={() => keepFile(uf.id)}
                  >
                    Upload anyway
                  </button>
                  <button
                    className="text-xs font-medium text-text-secondary"
                    onClick={() => skipFile(uf.id)}
                  >
                    Skip
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Upload count */}
      {pendingCount > 0 && (
        <p className="text-xs text-text-secondary text-center">
          {pendingCount} file{pendingCount !== 1 ? "s" : ""} ready
        </p>
      )}

      {/* Upload Button */}
      {!allDone && (
        <button
          className="flex items-center justify-center gap-2 w-full h-[50px] rounded-xl bg-accent shadow-lg shadow-accent/20 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={pendingCount === 0 || isUploading}
          onClick={handleUploadAll}
        >
          <Icon name="upload" size={18} color="#FFFFFF" />
          <span className="text-base font-semibold text-white">
            {isUploading ? "Uploading..." : "Upload All"}
          </span>
        </button>
      )}

      {/* Done state */}
      {allDone && (
        <button
          className="flex items-center justify-center gap-2 w-full h-[50px] rounded-xl bg-success/15 border border-success/30"
          onClick={onClose}
        >
          <Icon name="check-circle" size={18} color="#34D399" />
          <span className="text-base font-semibold text-success">
            All Done — Close
          </span>
        </button>
      )}

      {/* Scan Document Button */}
      <ScanButton accessToken={accessToken} onClose={onClose} />
    </div>
  );
}

function ScanButton({
  accessToken,
  onClose,
}: {
  accessToken: string | null;
  onClose: () => void;
}) {
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const handleScan = useCallback(async () => {
    if (!accessToken) return;
    setScanning(true);
    setScanError(null);
    try {
      const {
        prepareDocumentScanner,
        launchDocumentScanner,
        exportDocumentToPdf,
      } = await import("~/services/scanner");

      let result;
      try {
        await prepareDocumentScanner();
        result = await launchDocumentScanner();
      } finally {
        setScanning(false);
      }

      if (!result || !result.document || result.document.pages.length === 0) {
        return;
      }

      const pdfFile = await exportDocumentToPdf(result.document);
      const hash = await computeSHA256(pdfFile);
      const { upload_url, object_key } = await requestPresignedUrl(
        accessToken,
        pdfFile.name,
        "application/pdf",
        pdfFile.size,
        hash,
      );
      await uploadFileToTigris(upload_url, pdfFile, () => {});
      await confirmUpload(
        accessToken,
        object_key,
        pdfFile.name,
        "application/pdf",
        pdfFile.size,
        hash,
        "Scan",
      );
      setScanning(false);
      onClose();
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Scan failed");
      setScanning(false);
    }
  }, [accessToken, onClose]);

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        onClick={handleScan}
        disabled={scanning}
        className="flex items-center justify-center gap-1.5 disabled:opacity-50"
      >
        <Icon name="camera" size={16} color="#6366F1" />
        <span className="text-[13px] font-medium text-accent">
          {scanning ? "Scanning..." : "Scan Document"}
        </span>
      </button>
      {scanError && <span className="text-xs text-danger">{scanError}</span>}
    </div>
  );
}
