import { useState, useCallback } from "react";
import { Link, useNavigate, useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import {
  computeSHA256,
  requestPresignedUrl,
  uploadFileToTigris,
  confirmUpload,
} from "~/services/upload";

export function meta() {
  return [
    { title: "Scan - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export default function Scan() {
  const { accessToken } = useOutletContext<{ accessToken: string }>();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleCameraScan = useCallback(async () => {
    setIsLoading(true);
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
        setIsLoading(false);
      }
      if (!result || !result.document || result.document.pages.length === 0) {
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
      navigate("/documents");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
      setIsLoading(false);
      setIsUploading(false);
    }
  }, [accessToken, navigate]);

  return (
    <div className="min-h-screen bg-bg flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 pt-6 pb-2">
        <Link
          to="/documents"
          className="w-10 h-10 flex items-center justify-center rounded-xl bg-surface border border-border"
        >
          <Icon name="arrow-left" size={18} color="#94A3B8" />
        </Link>
        <div>
          <h1 className="text-lg font-semibold text-text-primary">
            Scan Document
          </h1>
          <p className="text-xs text-text-secondary">
            Digitize paper documents instantly
          </p>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col justify-center px-6 gap-4 pb-24">
        {/* Camera Scan Card */}
        <button
          onClick={handleCameraScan}
          disabled={isLoading || isUploading}
          className="group relative overflow-hidden rounded-2xl bg-surface border border-border p-6 text-left transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <div className="absolute inset-0 bg-linear-to-br from-accent/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <div className="relative flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-accent/15 flex items-center justify-center shrink-0">
              <Icon name="camera" size={24} color="#6366F1" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold text-text-primary">
                  Camera Scan
                </span>
                <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/15">
                  <Icon name="sparkles" size={10} color="#6366F1" />
                  <span className="text-[10px] font-medium text-accent">
                    Smart
                  </span>
                </div>
              </div>
              <p className="text-sm text-text-secondary mt-1 leading-snug">
                Detect edges, correct perspective, and build a multi-page PDF
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                {["Edge detection", "Perspective correction", "Multi-page"].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-medium text-text-secondary bg-border/50 px-2 py-0.5 rounded-full"
                    >
                      {tag}
                    </span>
                  ),
                )}
              </div>
            </div>
            <Icon
              name="chevron-right"
              size={18}
              color="#475569"
              className="shrink-0 mt-1"
            />
          </div>
        </button>

        {/* Scan from Storage Card */}
        <div className="relative rounded-2xl bg-surface border border-border p-6 opacity-50">
          <div className="absolute top-4 right-4 px-2 py-0.5 rounded-full bg-warning/15 border border-warning/20">
            <span className="text-[10px] font-semibold text-warning">
              Coming Soon
            </span>
          </div>
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-accent-light/15 flex items-center justify-center shrink-0">
              <Icon name="image" size={24} color="#A78BFA" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-base font-semibold text-text-primary">
                Scan from Storage
              </span>
              <p className="text-sm text-text-secondary mt-1 leading-snug">
                Turn existing photos into high-quality scanned documents
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                {["Photo cleanup", "Perspective fix", "Batch import"].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-medium text-text-secondary bg-border/50 px-2 py-0.5 rounded-full"
                    >
                      {tag}
                    </span>
                  ),
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-danger/10 border border-danger/20 px-4 py-3 rounded-xl flex items-start gap-3">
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
      </div>

      {/* Upload Progress Overlay */}
      {(isLoading || isUploading) && (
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
              {isUploading ? "Uploading document..." : "Preparing scanner..."}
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
            {isLoading && (
              <p className="text-xs text-text-secondary mt-2">Please wait...</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
