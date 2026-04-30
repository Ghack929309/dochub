import { useCallback, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  computeSHA256,
  confirmUpload,
  requestPresignedUrl,
  uploadFileToTigris,
} from "~/services/upload";
import { FAB } from "./FAB";
import { Icon } from "./Icon";

interface ScanFABProps {
  accessToken: string | null;
  onUpload?: () => void;
  hidden?: boolean;
}

export function ScanFAB({ accessToken, onUpload, hidden }: ScanFABProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isScanning, setIsScanning] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleScan = useCallback(async () => {
    if (!accessToken) return;
    setIsScanning(true);
    setError(null);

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
        setIsScanning(false);
      }

      if (!result?.document || result.document.pages.length === 0) {
        return;
      }

      setIsUploading(true);
      setUploadProgress(0);

      const pdfFile = await exportDocumentToPdf(result.document);
      const hash = await computeSHA256(pdfFile);
      const { upload_url, object_key } = await requestPresignedUrl(
        accessToken,
        pdfFile.name,
        "application/pdf",
        pdfFile.size,
        hash,
      );

      await uploadFileToTigris(upload_url, pdfFile, setUploadProgress);
      await confirmUpload(
        accessToken,
        object_key,
        pdfFile.name,
        "application/pdf",
        pdfFile.size,
        hash,
        "Scan",
      );

      setIsUploading(false);
      navigate("/documents");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
      setIsScanning(false);
      setIsUploading(false);
    }
  }, [accessToken, navigate]);

  const isChatRoute =
    location.pathname === "/chat" ||
    location.pathname.startsWith("/chat/") ||
    /^\/documents\/[^/]+\/chat$/.test(location.pathname);
  if (isChatRoute) return null;

  return (
    <>
      <FAB onUpload={onUpload} onScan={handleScan} hidden={hidden} />

      {(isScanning || isUploading) && (
        <div className="fixed inset-0 bg-bg/80 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-surface border border-border rounded-2xl p-8 mx-6 w-full max-w-sm text-center">
            <div className="w-16 h-16 rounded-full bg-accent/15 flex items-center justify-center mx-auto mb-4">
              {isUploading ? (
                <Icon name="upload" size={28} color="#6366F1" />
              ) : (
                <Icon name="camera" size={28} color="#6366F1" />
              )}
            </div>
            <p className="text-base font-semibold text-text-primary">
              {isUploading
                ? "Uploading document..."
                : "Initializing scanner..."}
            </p>
            {isUploading && (
              <>
                <div className="w-full h-1.5 bg-border rounded-full mt-4">
                  <div
                    className="h-full bg-accent rounded-full transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="text-xs text-text-secondary mt-2">
                  {uploadProgress}% complete
                </p>
              </>
            )}
            {isScanning && (
              <p className="text-xs text-text-secondary mt-2">Please wait...</p>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="fixed bottom-36 left-6 right-6 z-50 bg-danger/10 border border-danger/20 px-4 py-3 rounded-xl flex items-start gap-3">
          <Icon
            name="alert-triangle"
            size={16}
            color="#F87171"
            className="shrink-0 mt-0.5"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-danger">{error}</p>
            <button
              onClick={() => setError(null)}
              className="text-xs text-text-secondary mt-1 underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </>
  );
}
