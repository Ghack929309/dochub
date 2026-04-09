import openCvScriptUrl from "@techstark/opencv-js/dist/opencv.js?url";
import { useEffect, useRef, useState } from "react";
import { Icon } from "~/components/Icon";

const PREVIEW_INTERVAL_MS = 180;
const SCAN_LONG_SIDE = 2200;
const SCAN_SHORT_SIDE = Math.round(SCAN_LONG_SIDE / Math.SQRT2);
const OPEN_CV_INIT_TIMEOUT_MS = 15_000;
const OPEN_CV_SCRIPT_ID = "document-organizer-opencv-runtime";

type FacingMode = "environment" | "user";

export interface ScannedPage {
  id: string;
  imageDataUrl: string;
  width: number;
  height: number;
}

export interface ScannedDocument {
  pages: ScannedPage[];
}

export interface DocumentScannerResult {
  document: ScannedDocument;
}

interface OpenCvLike {
  Mat?: unknown;
  onRuntimeInitialized?: (() => void) | null;
}

interface OpenCvModule extends OpenCvLike {
  calledRun?: boolean;
  then?: ((onFulfilled: (cv: OpenCvModule) => void) => unknown) | undefined;
}

interface JscanifyInstance {
  highlightPaper(
    image: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
    options?: { color?: string; thickness?: number },
  ): HTMLCanvasElement;
  extractPaper(
    image: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
    resultWidth: number,
    resultHeight: number,
    cornerPoints?: unknown,
  ): HTMLCanvasElement | null;
}

interface JscanifyConstructor {
  new (): JscanifyInstance;
}

interface ScannerRuntime {
  cv: OpenCvLike;
  scanner: JscanifyInstance;
}

interface DocumentScannerModalProps {
  onCancel: () => void;
  onComplete: (result: DocumentScannerResult) => void;
  onError: (error: Error) => void;
}

let runtimePromise: Promise<ScannerRuntime> | null = null;
let openCvScriptPromise: Promise<void> | null = null;

function toError(error: unknown, fallback: string): Error {
  if (error instanceof Error) return error;
  return new Error(fallback);
}

function getGlobalOpenCv(): OpenCvModule | null {
  const candidate = (globalThis as Record<string, unknown>).cv;
  return candidate && typeof candidate === "object"
    ? (candidate as OpenCvModule)
    : null;
}

function detachOpenCvThen(cv: OpenCvModule): OpenCvLike {
  if (typeof cv.then === "function") {
    try {
      Object.defineProperty(cv, "then", {
        configurable: true,
        value: undefined,
        writable: true,
      });
    } catch {
      // Ignore descriptor failures. The runtime is already initialized and can still be used.
    }
  }

  return cv as OpenCvLike;
}

function ensureOpenCvScript(): Promise<void> {
  if (typeof document === "undefined") {
    throw new Error("The document scanner is only available in the browser.");
  }

  if (getGlobalOpenCv()) {
    return Promise.resolve();
  }

  if (openCvScriptPromise) {
    return openCvScriptPromise;
  }

  openCvScriptPromise = new Promise<void>((resolve, reject) => {
    let script = document.getElementById(
      OPEN_CV_SCRIPT_ID,
    ) as HTMLScriptElement | null;

    const cleanup = () => {
      globalThis.clearTimeout(timeoutId);
      script?.removeEventListener("load", handleLoad);
      script?.removeEventListener("error", handleError);
    };

    const handleLoad = () => {
      if (script) {
        script.dataset.loaded = "true";
      }
      cleanup();
      resolve();
    };

    const handleError = () => {
      cleanup();
      openCvScriptPromise = null;
      reject(new Error("Failed to load the OpenCV runtime asset."));
    };

    const timeoutId = globalThis.setTimeout(() => {
      cleanup();
      openCvScriptPromise = null;
      reject(new Error("OpenCV runtime asset timed out while loading."));
    }, OPEN_CV_INIT_TIMEOUT_MS);

    if (!script) {
      script = document.createElement("script");
      script.id = OPEN_CV_SCRIPT_ID;
      script.async = true;
      script.src = openCvScriptUrl;
      document.head.appendChild(script);
    }

    if (script.dataset.loaded === "true" || getGlobalOpenCv()) {
      handleLoad();
      return;
    }

    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
  });

  return openCvScriptPromise;
}

function waitForOpenCvRuntime(cv: OpenCvModule): Promise<OpenCvLike> {
  if (cv.Mat) {
    return Promise.resolve(detachOpenCvThen(cv));
  }

  return new Promise<OpenCvLike>((resolve, reject) => {
    let settled = false;
    let intervalId: ReturnType<typeof globalThis.setInterval> | null = null;

    const cleanup = () => {
      globalThis.clearTimeout(timeoutId);
      if (intervalId !== null) {
        globalThis.clearInterval(intervalId);
      }
    };

    const resolveReady = () => {
      const readyCv = getGlobalOpenCv() ?? cv;
      if (!readyCv.Mat || settled) {
        return false;
      }

      settled = true;
      cleanup();
      resolve(detachOpenCvThen(readyCv));
      return true;
    };

    const rejectWithError = (error: Error) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      reject(error);
    };

    const timeoutId = globalThis.setTimeout(() => {
      rejectWithError(new Error("OpenCV runtime initialization timed out."));
    }, OPEN_CV_INIT_TIMEOUT_MS);

    if (resolveReady()) {
      return;
    }

    const previousHandler = cv.onRuntimeInitialized;
    cv.onRuntimeInitialized = () => {
      previousHandler?.();
      resolveReady();
    };

    intervalId = globalThis.setInterval(() => {
      resolveReady();
    }, 50);
  });
}

async function loadOpenCv(): Promise<OpenCvLike> {
  const readyCv = getGlobalOpenCv();
  if (readyCv?.Mat) {
    return detachOpenCvThen(readyCv);
  }

  await ensureOpenCvScript();

  const cv = getGlobalOpenCv();
  if (!cv) {
    throw new Error("OpenCV did not expose a usable runtime module.");
  }

  return waitForOpenCvRuntime(cv);
}

async function ensureScannerRuntime(): Promise<ScannerRuntime> {
  if (runtimePromise) return runtimePromise;

  runtimePromise = (async () => {
    const cv = await loadOpenCv();
    (globalThis as Record<string, unknown>).cv = cv as unknown;

    const jscanifyModule = await import("jscanify/client");
    const Jscanify = jscanifyModule.default as unknown as JscanifyConstructor;

    return {
      cv,
      scanner: new Jscanify(),
    };
  })().catch((error) => {
    runtimePromise = null;
    throw toError(error, "Unable to initialize the document scanner.");
  });

  return runtimePromise;
}

export async function prepareDocumentScanner(): Promise<void> {
  await ensureScannerRuntime();
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

function getFrameCanvas(videoEl: HTMLVideoElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = videoEl.videoWidth;
  canvas.height = videoEl.videoHeight;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to access the camera frame buffer.");
  }

  context.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function flattenCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to finalize the scanned page.");
  }

  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0);

  return canvas;
}

function getScanDimensions(width: number, height: number) {
  const isLandscape = width > height;
  return isLandscape
    ? { width: SCAN_LONG_SIDE, height: SCAN_SHORT_SIDE }
    : { width: SCAN_SHORT_SIDE, height: SCAN_LONG_SIDE };
}

function createPageId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `scan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function startCameraStream(
  videoEl: HTMLVideoElement,
  facingMode: FacingMode,
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera access is unavailable in this browser.");
  }

  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    },
    {
      video: {
        facingMode,
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    },
    {
      video: {
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  let lastError: unknown = null;

  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      videoEl.srcObject = stream;

      if (videoEl.readyState < HTMLMediaElement.HAVE_METADATA) {
        await new Promise<void>((resolve) => {
          videoEl.onloadedmetadata = () => {
            videoEl.onloadedmetadata = null;
            resolve();
          };
        });
      }

      await videoEl.play();
      return stream;
    } catch (error) {
      lastError = error;
    }
  }

  throw toError(lastError, "Unable to access the camera.");
}

export function startCamera(
  videoEl: HTMLVideoElement,
  facingMode: FacingMode = "environment",
): Promise<MediaStream> {
  return startCameraStream(videoEl, facingMode);
}

export function stopCamera(stream: MediaStream) {
  stopStream(stream);
}

export function captureFrame(videoEl: HTMLVideoElement): string {
  return getFrameCanvas(videoEl).toDataURL("image/jpeg", 0.92);
}

function DocumentScannerModal({
  onCancel,
  onComplete,
  onError,
}: DocumentScannerModalProps) {
  const runtimeRef = useRef<ScannerRuntime | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewIntervalRef = useRef<number | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [facingMode, setFacingMode] = useState<FacingMode>("environment");
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [cameraAttempt, setCameraAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    void ensureScannerRuntime()
      .then((runtime) => {
        if (cancelled) return;
        runtimeRef.current = runtime;
        setRuntimeReady(true);
      })
      .catch((error) => {
        if (cancelled) return;
        const message = toError(
          error,
          "Unable to initialize the document scanner.",
        ).message;
        setRuntimeError(message);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!runtimeReady || !videoRef.current) return;

    let cancelled = false;
    setCameraReady(false);
    setCameraError(null);
    stopStream(streamRef.current);
    streamRef.current = null;

    void startCameraStream(videoRef.current, facingMode)
      .then((stream) => {
        if (cancelled) {
          stopStream(stream);
          return;
        }

        streamRef.current = stream;
        setCameraReady(true);
      })
      .catch((error) => {
        if (cancelled) return;
        setCameraError(toError(error, "Unable to access the camera.").message);
      });

    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
    };
  }, [cameraAttempt, facingMode, runtimeReady]);

  useEffect(() => {
    if (!runtimeReady || !cameraReady) return;

    previewIntervalRef.current = window.setInterval(() => {
      const runtime = runtimeRef.current;
      const videoEl = videoRef.current;
      const previewCanvas = previewCanvasRef.current;

      if (!runtime || !videoEl || !previewCanvas) return;
      if (videoEl.videoWidth === 0 || videoEl.videoHeight === 0) return;

      const previewContext = previewCanvas.getContext("2d");
      if (!previewContext) return;

      try {
        const frameCanvas = getFrameCanvas(videoEl);
        const highlightedCanvas = runtime.scanner.highlightPaper(frameCanvas, {
          color: "#34D399",
          thickness: 8,
        });

        previewCanvas.width = highlightedCanvas.width;
        previewCanvas.height = highlightedCanvas.height;
        previewContext.clearRect(
          0,
          0,
          previewCanvas.width,
          previewCanvas.height,
        );
        previewContext.drawImage(highlightedCanvas, 0, 0);
      } catch {
        previewCanvas.width = videoEl.videoWidth;
        previewCanvas.height = videoEl.videoHeight;
        previewContext.drawImage(
          videoEl,
          0,
          0,
          previewCanvas.width,
          previewCanvas.height,
        );
      }
    }, PREVIEW_INTERVAL_MS);

    return () => {
      if (previewIntervalRef.current !== null) {
        window.clearInterval(previewIntervalRef.current);
        previewIntervalRef.current = null;
      }
    };
  }, [cameraReady, runtimeReady]);

  useEffect(() => {
    return () => {
      if (previewIntervalRef.current !== null) {
        window.clearInterval(previewIntervalRef.current);
      }
      stopStream(streamRef.current);
    };
  }, []);

  const handleCapture = async () => {
    const runtime = runtimeRef.current;
    const videoEl = videoRef.current;

    if (!runtime || !videoEl || !cameraReady) return;

    setIsCapturing(true);
    setCameraError(null);

    try {
      const frameCanvas = getFrameCanvas(videoEl);
      const { width, height } = getScanDimensions(
        frameCanvas.width,
        frameCanvas.height,
      );

      const extractedCanvas =
        runtime.scanner.extractPaper(frameCanvas, width, height) ?? frameCanvas;
      const flattenedCanvas = flattenCanvas(extractedCanvas);

      setPages((currentPages) => [
        ...currentPages,
        {
          id: createPageId(),
          imageDataUrl: flattenedCanvas.toDataURL("image/jpeg", 0.92),
          width: flattenedCanvas.width,
          height: flattenedCanvas.height,
        },
      ]);
    } catch (error) {
      setCameraError(
        toError(error, "Unable to capture the current document frame.").message,
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const handleFinish = () => {
    if (pages.length === 0) return;
    onComplete({ document: { pages } });
  };

  const handleRetryCamera = () => {
    setCameraAttempt((value) => value + 1);
  };

  const handleToggleCamera = () => {
    setFacingMode((mode) => (mode === "environment" ? "user" : "environment"));
  };

  const handleRemovePage = (pageId: string) => {
    setPages((currentPages) =>
      currentPages.filter((page) => page.id !== pageId),
    );
  };

  useEffect(() => {
    if (runtimeError) {
      onError(new Error(runtimeError));
    }
  }, [onError, runtimeError]);

  return (
    <div className="fixed inset-0 z-120 bg-bg/95 backdrop-blur-sm">
      <div className="flex h-dvh flex-col bg-bg text-text-primary">
        <div className="flex items-center justify-between border-b border-border px-4 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-accent">
              Smart Scan
            </p>
            <h2 className="mt-1 text-lg font-semibold">Capture document</h2>
            <p className="text-xs text-text-secondary">
              Powered by jscanify with local OpenCV processing.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-border bg-surface"
            aria-label="Close scanner"
          >
            <Icon name="x" size={18} color="#F8FAFC" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 touch-scroll">
          <div className="relative overflow-hidden rounded-[28px] border border-border bg-black shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
            <div className="aspect-3/4 max-h-[68dvh] min-h-88 w-full bg-black">
              <video
                ref={videoRef}
                className="hidden"
                autoPlay
                muted
                playsInline
              />
              <canvas
                ref={previewCanvasRef}
                className="h-full w-full object-contain"
              />
            </div>

            <div className="pointer-events-none absolute inset-0 border-[1.5px] border-white/10" />
            <div className="pointer-events-none absolute inset-x-6 top-6 rounded-2xl border border-white/12 bg-black/35 px-4 py-3 backdrop-blur-sm">
              <p className="text-sm font-medium text-white">
                Align the page on a flat, contrasting surface.
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Multi-page capture is supported. Each tap adds another page.
              </p>
            </div>
            <div className="pointer-events-none absolute inset-x-6 bottom-6 flex items-center justify-between rounded-2xl border border-white/12 bg-black/35 px-4 py-3 text-xs text-slate-200 backdrop-blur-sm">
              <span>Perspective correction</span>
              <span>Edge highlighting</span>
              <span>
                {pages.length} page{pages.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          {!runtimeReady && (
            <div className="rounded-2xl border border-border bg-surface px-4 py-4 text-sm text-text-secondary">
              Preparing the scanner runtime...
            </div>
          )}

          {cameraError && (
            <div className="rounded-2xl border border-danger/25 bg-danger/10 px-4 py-4">
              <div className="flex items-start gap-3">
                <Icon
                  name="alert-triangle"
                  size={16}
                  color="#F87171"
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-danger">{cameraError}</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={handleRetryCamera}
                      className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-text-primary"
                    >
                      Retry camera
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleCamera}
                      className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-text-primary"
                    >
                      Switch camera
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {pages.length > 0 && (
            <div className="rounded-3xl border border-border bg-surface px-4 py-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    Captured pages
                  </p>
                  <p className="text-xs text-text-secondary">
                    Remove any page before creating the PDF.
                  </p>
                </div>
                <span className="rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">
                  {pages.length} page{pages.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-1 touch-scroll">
                {pages.map((page, index) => (
                  <div
                    key={page.id}
                    className="relative min-w-34 overflow-hidden rounded-2xl border border-border bg-bg"
                  >
                    <img
                      src={page.imageDataUrl}
                      alt={`Scanned page ${index + 1}`}
                      className="aspect-3/4 h-40 w-full object-cover"
                    />
                    <div className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-1 text-[11px] font-semibold text-white">
                      Page {index + 1}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePage(page.id)}
                      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/70"
                      aria-label={`Remove page ${index + 1}`}
                    >
                      <Icon name="trash-2" size={14} color="#F8FAFC" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-border bg-bg/95 px-4 py-4">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm font-medium text-text-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleToggleCamera}
                className="flex items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3 text-sm font-medium text-text-primary"
              >
                <Icon name="refresh-cw" size={14} color="#94A3B8" />
                Switch
              </button>
            </div>

            <button
              type="button"
              onClick={handleCapture}
              disabled={!cameraReady || isCapturing || !runtimeReady}
              className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white/15 bg-accent shadow-[0_20px_50px_rgba(99,102,241,0.35)] transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55"
              aria-label="Capture page"
            >
              <Icon name="camera" size={30} color="#FFFFFF" />
            </button>

            <button
              type="button"
              onClick={handleFinish}
              disabled={pages.length === 0}
              className="justify-self-end rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-[0_16px_40px_rgba(99,102,241,0.28)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Use {pages.length || ""} scan{pages.length === 1 ? "" : "s"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export async function launchDocumentScanner(): Promise<DocumentScannerResult | null> {
  if (typeof document === "undefined") {
    return null;
  }

  await ensureScannerRuntime();

  const { createRoot } = await import("react-dom/client");
  const container = document.createElement("div");
  document.body.appendChild(container);

  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  const root = createRoot(container);

  return new Promise<DocumentScannerResult | null>((resolve, reject) => {
    const cleanup = () => {
      root.unmount();
      document.body.style.overflow = previousOverflow;
      container.remove();
    };

    root.render(
      <DocumentScannerModal
        onCancel={() => {
          cleanup();
          resolve(null);
        }}
        onComplete={(result) => {
          cleanup();
          resolve(result);
        }}
        onError={(error) => {
          cleanup();
          reject(error);
        }}
      />,
    );
  });
}

export async function exportDocumentToPdf(
  document: ScannedDocument,
): Promise<File> {
  if (document.pages.length === 0) {
    throw new Error("No scanned pages were provided.");
  }

  const { jsPDF } = await import("jspdf");
  const [firstPage, ...remainingPages] = document.pages;
  const initialOrientation =
    firstPage.width > firstPage.height ? "landscape" : "portrait";

  const pdf = new jsPDF({
    format: [firstPage.width, firstPage.height],
    orientation: initialOrientation,
    unit: "px",
    compress: true,
  });

  pdf.addImage(
    firstPage.imageDataUrl,
    "JPEG",
    0,
    0,
    firstPage.width,
    firstPage.height,
    undefined,
    "FAST",
  );

  for (const page of remainingPages) {
    const orientation = page.width > page.height ? "landscape" : "portrait";
    pdf.addPage([page.width, page.height], orientation);
    pdf.addImage(
      page.imageDataUrl,
      "JPEG",
      0,
      0,
      page.width,
      page.height,
      undefined,
      "FAST",
    );
  }

  const blob = pdf.output("blob");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return new File([blob], `scan-${timestamp}.pdf`, {
    type: "application/pdf",
  });
}
