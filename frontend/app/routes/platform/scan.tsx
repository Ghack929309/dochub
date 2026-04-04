import { useState, useRef, useEffect, useCallback } from "react";
import { Link, useNavigate, useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import {
  startCamera,
  stopCamera,
  captureFrame,
  assemblePagesToPdf,
} from "~/services/scanner";
import {
  computeSHA256,
  requestPresignedUrl,
  uploadFileToTigris,
  confirmUpload,
} from "~/services/upload";

export function meta() {
  return [{ title: "Scan - DocOrganizer" }];
}

type Phase = "camera" | "crop" | "review";

export default function Scan() {
  const { accessToken } = useOutletContext<{ accessToken: string }>();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("camera");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [pages, setPages] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cropperRef = useRef<any>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // Start camera on mount / when returning to camera phase
  useEffect(() => {
    if (phase !== "camera") return;
    let active = true;
    let mediaStream: MediaStream | null = null;

    (async () => {
      if (!videoRef.current) return;
      try {
        mediaStream = await startCamera(videoRef.current);
        if (active) setStream(mediaStream);
      } catch {
        if (active) setError("Camera access denied");
      }
    })();

    return () => {
      active = false;
      if (mediaStream) stopCamera(mediaStream);
    };
  }, [phase]);

  // Initialize cropper when entering crop phase (dynamic import to avoid SSR)
  useEffect(() => {
    if (phase !== "crop" || !imageRef.current || !capturedImage) return;
    let destroyed = false;

    import("cropperjs").then(({ default: Cropper }) => {
      if (destroyed || !imageRef.current) return;
      const cropper = new Cropper(imageRef.current, {
        // @ts-expect-error cropperjs v2 web component options
        autoCropArea: 0.9,
      });
      cropperRef.current = cropper;
    });

    return () => {
      destroyed = true;
      cropperRef.current?.destroy();
      cropperRef.current = null;
    };
  }, [phase, capturedImage]);

  const handleCapture = useCallback(() => {
    if (!videoRef.current) return;
    const dataUrl = captureFrame(videoRef.current);
    setCapturedImage(dataUrl);
    if (stream) stopCamera(stream);
    setStream(null);
    setPhase("crop");
  }, [stream]);

  const handleRetake = useCallback(() => {
    cropperRef.current?.destroy();
    cropperRef.current = null;
    setCapturedImage(null);
    setPhase("camera");
  }, []);

  const handleRotate = useCallback(() => {
    const image = cropperRef.current?.getCropperImage();
    if (image) {
      image.$rotate("90deg");
    }
  }, []);

  const handleConfirmCrop = useCallback(async () => {
    const selection = cropperRef.current?.getCropperSelection();
    if (!selection) return;

    try {
      const canvas = await selection.$toCanvas();
      const croppedUrl = canvas.toDataURL("image/jpeg", 0.92);
      setPages((prev) => [...prev, croppedUrl]);
      cropperRef.current?.destroy();
      cropperRef.current = null;
      setCapturedImage(null);
      setPhase("review");
    } catch {
      setError("Failed to crop image");
    }
  }, []);

  const handleScanAnother = useCallback(() => {
    setCapturedImage(null);
    setPhase("camera");
  }, []);

  const handleRemovePage = useCallback((index: number) => {
    setPages((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleCreatePdf = useCallback(async () => {
    if (pages.length === 0) return;
    setIsUploading(true);
    setUploadProgress(0);
    setError(null);

    try {
      const pdfFile = await assemblePagesToPdf(pages);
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
      setError(err instanceof Error ? err.message : "Failed to create PDF");
    } finally {
      setIsUploading(false);
    }
  }, [pages, navigate]);

  return (
    <div className="min-h-screen bg-black flex flex-col relative">
      {/* Camera Phase */}
      {phase === "camera" && (
        <>
          <video
            ref={videoRef}
            className="absolute inset-0 w-full h-full object-cover"
            playsInline
            muted
          />
          {/* Top bar */}
          {pages.length > 0 && (
            <div className="absolute top-4 right-4 z-10 bg-black/60 px-3 py-1.5 rounded-full">
              <span className="text-xs font-medium text-white">
                {pages.length} page{pages.length !== 1 ? "s" : ""} scanned
              </span>
            </div>
          )}
          {/* Error */}
          {error && (
            <div className="absolute top-4 left-4 right-16 z-10 bg-red-500/80 px-3 py-2 rounded-lg">
              <span className="text-xs text-white">{error}</span>
            </div>
          )}
          {/* Bottom controls */}
          <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/60 flex items-center justify-between">
            <Link
              to="/upload"
              className="w-10 h-10 flex items-center justify-center"
            >
              <Icon name="arrow-left" size={24} color="#FFFFFF" />
            </Link>
            <button
              onClick={handleCapture}
              className="w-16 h-16 rounded-full bg-white border-4 border-white/30 active:scale-95 transition-transform"
              aria-label="Capture"
            />
            <div className="w-10 h-10" />
          </div>
        </>
      )}

      {/* Crop Phase */}
      {phase === "crop" && capturedImage && (
        <>
          <div className="flex-1 bg-white flex items-center justify-center overflow-hidden">
            <img
              ref={imageRef}
              src={capturedImage}
              alt="Captured"
              className="max-w-full max-h-full"
            />
          </div>
          <div className="bg-surface p-4 flex items-center justify-between">
            <button
              onClick={handleRetake}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg"
            >
              <Icon name="refresh-cw" size={16} color="#94A3B8" />
              <span className="text-sm text-text-secondary">Retake</span>
            </button>
            <button
              onClick={handleRotate}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg"
            >
              <Icon name="refresh-cw" size={16} color="#6366F1" />
              <span className="text-sm text-accent">Rotate</span>
            </button>
            <button
              onClick={handleConfirmCrop}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent"
            >
              <Icon name="check-circle" size={16} color="#FFFFFF" />
              <span className="text-sm font-medium text-white">Confirm</span>
            </button>
          </div>
        </>
      )}

      {/* Review Phase */}
      {phase === "review" && (
        <div className="flex-1 flex flex-col bg-bg">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4">
            <span className="text-lg font-semibold text-text-primary">
              Scanned Pages
            </span>
            <span className="text-sm text-text-secondary">
              {pages.length} page{pages.length !== 1 ? "s" : ""}
            </span>
          </div>

          {/* Page grid */}
          <div className="flex-1 overflow-y-auto px-6">
            <div className="grid grid-cols-2 gap-3">
              {pages.map((page, i) => (
                <div
                  key={i}
                  className="relative rounded-xl overflow-hidden border border-border bg-surface"
                >
                  <img
                    src={page}
                    alt={`Page ${i + 1}`}
                    className="w-full aspect-[3/4] object-cover"
                  />
                  <button
                    onClick={() => handleRemovePage(i)}
                    className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center"
                  >
                    <Icon name="x" size={14} color="#FFFFFF" />
                  </button>
                  <div className="absolute bottom-2 left-2 bg-black/60 px-2 py-0.5 rounded">
                    <span className="text-[10px] text-white font-medium">
                      {i + 1}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="mx-6 mt-3 bg-red-500/10 border border-red-500/20 px-4 py-2 rounded-lg">
              <span className="text-xs text-red-400">{error}</span>
            </div>
          )}

          {/* Upload progress */}
          {isUploading && (
            <div className="mx-6 mt-3">
              <div className="w-full h-1.5 bg-border rounded-full">
                <div
                  className="h-full bg-accent rounded-full transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-xs text-text-secondary mt-1 text-center">
                Uploading... {uploadProgress}%
              </p>
            </div>
          )}

          {/* Bottom actions */}
          <div className="flex flex-col gap-3 px-6 py-4">
            <button
              onClick={handleCreatePdf}
              disabled={pages.length === 0 || isUploading}
              className="flex items-center justify-center gap-2 w-full h-[50px] rounded-xl bg-accent shadow-lg shadow-accent/20 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Icon name="upload" size={18} color="#FFFFFF" />
              <span className="text-base font-semibold text-white">
                {isUploading ? "Uploading..." : "Done — Create PDF"}
              </span>
            </button>
            <button
              onClick={handleScanAnother}
              disabled={isUploading}
              className="flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Icon name="plus" size={16} color="#6366F1" />
              <span className="text-[13px] font-medium text-accent">
                Scan Another Page
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
