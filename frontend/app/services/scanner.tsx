import openCvScriptUrl from "@techstark/opencv-js/dist/opencv.js?url";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "~/components/Icon";

// ─── Constants ───────────────────────────────────────────────────────────────

const SCAN_LONG_SIDE = 2200;
const SCAN_SHORT_SIDE = Math.round(SCAN_LONG_SIDE / Math.SQRT2);
const OPEN_CV_INIT_TIMEOUT_MS = 15_000;
const OPEN_CV_SCRIPT_ID = "document-organizer-opencv-runtime";

// Detection tuning
const DETECT_WIDTH = 960;
const DETECT_FRAME_INTERVAL = 3;
const STABILITY_THRESHOLD_PX = 14;
const STABLE_FRAMES_HIGHLIGHT = 4;
const STABLE_FRAMES_AUTOCAPTURE = 24;
const MIN_DOC_AREA_RATIO = 0.05;
const MAX_DOC_AREA_RATIO = 0.98;
const MIN_QUAD_ANGLE_DEG = 60;
const MAX_QUAD_ANGLE_DEG = 135;

type FacingMode = "environment" | "user";
type DetectionStatus = "searching" | "detecting" | "stable";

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

interface CornerPoints {
  topLeftCorner: { x: number; y: number };
  topRightCorner: { x: number; y: number };
  bottomLeftCorner: { x: number; y: number };
  bottomRightCorner: { x: number; y: number };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface OpenCvLike {
  Mat?: unknown;
  imread?: (el: HTMLCanvasElement) => any;
  MatVector?: new () => any;
  Size?: new (w: number, h: number) => any;
  Scalar?: new (...args: number[]) => any;
  cvtColor?: (src: any, dst: any, code: number) => void;
  GaussianBlur?: (
    src: any,
    dst: any,
    ksize: any,
    sigmaX: number,
    sigmaY: number,
    borderType: number,
  ) => void;
  bilateralFilter?: (
    src: any,
    dst: any,
    d: number,
    sigmaColor: number,
    sigmaSpace: number,
    borderType: number,
  ) => void;
  Canny?: (src: any, dst: any, threshold1: number, threshold2: number) => void;
  dilate?: (
    src: any,
    dst: any,
    kernel: any,
    anchor: any,
    iterations: number,
  ) => void;
  getStructuringElement?: (shape: number, ksize: any) => any;
  threshold?: (
    src: any,
    dst: any,
    thresh: number,
    maxval: number,
    type: number,
  ) => void;
  findContours?: (
    image: any,
    contours: any,
    hierarchy: any,
    mode: number,
    method: number,
  ) => void;
  contourArea?: (contour: any) => number;
  arcLength?: (curve: any, closed: boolean) => number;
  approxPolyDP?: (
    curve: any,
    approxCurve: any,
    epsilon: number,
    closed: boolean,
  ) => void;
  isContourConvex?: (contour: any) => boolean;
  COLOR_RGBA2GRAY?: number;
  BORDER_DEFAULT?: number;
  THRESH_BINARY?: number;
  THRESH_OTSU?: number;
  RETR_LIST?: number;
  RETR_CCOMP?: number;
  CHAIN_APPROX_SIMPLE?: number;
  MORPH_RECT?: number;
  onRuntimeInitialized?: (() => void) | null;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

interface OpenCvModule extends OpenCvLike {
  calledRun?: boolean;
  then?: ((onFulfilled: (cv: OpenCvModule) => void) => unknown) | undefined;
}

interface JscanifyInstance {
  findPaperContour(img: unknown): { delete(): void } | null;
  getCornerPoints(contour: unknown): CornerPoints;
  highlightPaper(
    image: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
    options?: { color?: string; thickness?: number },
  ): HTMLCanvasElement;
  extractPaper(
    image: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
    resultWidth: number,
    resultHeight: number,
    cornerPoints?: CornerPoints,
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

// ─── Detection Engine ────────────────────────────────────────────────────────

function pointDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function maxCornerShift(a: CornerPoints, b: CornerPoints): number {
  return Math.max(
    pointDistance(a.topLeftCorner, b.topLeftCorner),
    pointDistance(a.topRightCorner, b.topRightCorner),
    pointDistance(a.bottomLeftCorner, b.bottomLeftCorner),
    pointDistance(a.bottomRightCorner, b.bottomRightCorner),
  );
}

function scaleCorners(corners: CornerPoints, factor: number): CornerPoints {
  return {
    topLeftCorner: {
      x: corners.topLeftCorner.x * factor,
      y: corners.topLeftCorner.y * factor,
    },
    topRightCorner: {
      x: corners.topRightCorner.x * factor,
      y: corners.topRightCorner.y * factor,
    },
    bottomLeftCorner: {
      x: corners.bottomLeftCorner.x * factor,
      y: corners.bottomLeftCorner.y * factor,
    },
    bottomRightCorner: {
      x: corners.bottomRightCorner.x * factor,
      y: corners.bottomRightCorner.y * factor,
    },
  };
}

function quadArea(corners: CornerPoints): number {
  const pts = [
    corners.topLeftCorner,
    corners.topRightCorner,
    corners.bottomRightCorner,
    corners.bottomLeftCorner,
  ];
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(area) / 2;
}

function angleBetween(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
): number {
  const ab = { x: a.x - b.x, y: a.y - b.y };
  const cb = { x: c.x - b.x, y: c.y - b.y };
  const dot = ab.x * cb.x + ab.y * cb.y;
  const cross = ab.x * cb.y - ab.y * cb.x;
  return Math.abs(Math.atan2(cross, dot) * (180 / Math.PI));
}

function orderCornerPoints(
  pts: { x: number; y: number }[],
): CornerPoints | null {
  if (pts.length !== 4) return null;

  // Sort by y (top-to-bottom), break ties by x
  const sorted = [...pts].sort((a, b) => a.y - b.y || a.x - b.x);
  const [a, b, c, d] = sorted;
  // Top two points: leftmost is topLeft, other is topRight
  const topLeft = a.x <= b.x ? a : b;
  const topRight = a.x <= b.x ? b : a;
  // Bottom two points: leftmost is bottomLeft, other is bottomRight
  const bottomLeft = c.x <= d.x ? c : d;
  const bottomRight = c.x <= d.x ? d : c;

  return {
    topLeftCorner: topLeft,
    topRightCorner: topRight,
    bottomLeftCorner: bottomLeft,
    bottomRightCorner: bottomRight,
  };
}

function validateQuadAngles(corners: CornerPoints): boolean {
  const pts = [
    corners.topLeftCorner,
    corners.topRightCorner,
    corners.bottomRightCorner,
    corners.bottomLeftCorner,
  ];
  for (let i = 0; i < 4; i++) {
    const angle = angleBetween(pts[(i + 3) % 4], pts[i], pts[(i + 1) % 4]);
    if (angle < MIN_QUAD_ANGLE_DEG || angle > MAX_QUAD_ANGLE_DEG) {
      return false;
    }
  }
  return true;
}

function detectCorners(
  _scanner: JscanifyInstance,
  cv: OpenCvLike,
  canvas: HTMLCanvasElement,
  minAreaRatio: number,
): CornerPoints | null {
  if (
    !cv.imread ||
    !cv.cvtColor ||
    !cv.GaussianBlur ||
    !cv.Canny ||
    !cv.dilate ||
    !cv.findContours ||
    !cv.contourArea ||
    !cv.arcLength ||
    !cv.approxPolyDP ||
    !cv.isContourConvex ||
    !cv.MatVector ||
    !cv.Size ||
    !cv.getStructuringElement
  ) {
    return null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mats: any[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const safeDelete = (m: any) => {
    try {
      m?.delete?.();
    } catch {
      /* noop */
    }
  };

  try {
    const img = cv.imread(canvas);
    mats.push(img);

    const gray = new (cv.Mat as unknown as new () => typeof img)();
    mats.push(gray);
    cv.cvtColor(img, gray, cv.COLOR_RGBA2GRAY!);

    // Adaptive preprocessing: blur to reduce noise while keeping edges
    const blurred = new (cv.Mat as unknown as new () => typeof img)();
    mats.push(blurred);
    cv.GaussianBlur(
      gray,
      blurred,
      new cv.Size!(5, 5),
      0,
      0,
      cv.BORDER_DEFAULT!,
    );

    // Canny edge detection with adaptive thresholds
    const edges = new (cv.Mat as unknown as new () => typeof img)();
    mats.push(edges);
    cv.Canny(blurred, edges, 30, 120);

    // Dilate edges to close gaps
    const dilated = new (cv.Mat as unknown as new () => typeof img)();
    mats.push(dilated);
    const kernel = cv.getStructuringElement(cv.MORPH_RECT!, new cv.Size!(3, 3));
    mats.push(kernel);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const anchor = { x: -1, y: -1 } as any;
    cv.dilate(edges, dilated, kernel, anchor, 1);

    // Find all contours
    const contours = new cv.MatVector();
    mats.push(contours);
    const hierarchy = new (cv.Mat as unknown as new () => typeof img)();
    mats.push(hierarchy);
    cv.findContours(
      dilated,
      contours,
      hierarchy,
      cv.RETR_LIST!,
      cv.CHAIN_APPROX_SIMPLE!,
    );

    const frameArea = canvas.width * canvas.height;
    let bestCorners: CornerPoints | null = null;
    let bestArea = 0;

    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      try {
        const area = cv.contourArea(contour);
        const ratio = area / frameArea;

        // Filter by area
        if (ratio < minAreaRatio || ratio > MAX_DOC_AREA_RATIO) continue;
        if (area <= bestArea) continue;

        // Approximate polygon
        const peri = cv.arcLength(contour, true);
        const approx = new (cv.Mat as unknown as new () => typeof img)();
        try {
          cv.approxPolyDP(contour, approx, 0.02 * peri, true);

          // Must be a quadrilateral
          if (approx.rows === 4 && cv.isContourConvex(approx)) {
            const pts: { x: number; y: number }[] = [];
            for (let j = 0; j < 4; j++) {
              pts.push({
                x: approx.data32S[j * 2],
                y: approx.data32S[j * 2 + 1],
              });
            }

            const ordered = orderCornerPoints(pts);
            if (ordered && validateQuadAngles(ordered)) {
              bestCorners = ordered;
              bestArea = area;
            }
          }
        } finally {
          approx.delete();
        }
      } finally {
        contour.delete();
      }
    }

    return bestCorners;
  } catch {
    return null;
  } finally {
    for (let i = mats.length - 1; i >= 0; i--) {
      safeDelete(mats[i]);
    }
  }
}

function drawEdgeOverlay(
  ctx: CanvasRenderingContext2D,
  corners: CornerPoints,
  stableFrames: number,
): void {
  const {
    topLeftCorner: tl,
    topRightCorner: tr,
    bottomRightCorner: br,
    bottomLeftCorner: bl,
  } = corners;

  const isStable = stableFrames >= STABLE_FRAMES_HIGHLIGHT;
  const strokeColor = isStable ? "#34D399" : "#FBBF24";
  const fillColor = isStable
    ? "rgba(52,211,153,0.07)"
    : "rgba(251,191,36,0.05)";

  ctx.save();

  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();

  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(3, ctx.canvas.width / 200);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();

  const r = Math.max(6, ctx.canvas.width / 100);
  for (const pt of [tl, tr, br, bl]) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fillStyle = strokeColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
  }

  ctx.restore();
}

// ─── Camera ──────────────────────────────────────────────────────────────────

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
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const currentCornersRef = useRef<CornerPoints | null>(null);
  const stableCountRef = useRef(0);
  const isCapturingRef = useRef(false);
  const autoCapturedRef = useRef(false);
  const autoCaptureRef = useRef(true);
  const flashTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [facingMode, setFacingMode] = useState<FacingMode>("environment");
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const [detectionStatus, setDetectionStatus] =
    useState<DetectionStatus>("searching");
  const [stabilityProgress, setStabilityProgress] = useState(0);
  const [showFlash, setShowFlash] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [autoCapture, setAutoCapture] = useState(true);

  // Keep ref in sync so the animation-frame loop reads the latest value
  useEffect(() => {
    autoCaptureRef.current = autoCapture;
    // Reset latch so toggling auto-capture back on can re-trigger capture
    autoCapturedRef.current = false;
  }, [autoCapture]);

  // ── Runtime init ─────────────────────────────────────────────────────────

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
        setRuntimeError(
          toError(error, "Unable to initialize the document scanner.").message,
        );
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // ── Camera stream ────────────────────────────────────────────────────────

  useEffect(() => {
    if (!runtimeReady || !videoRef.current) return;

    let cancelled = false;
    setCameraReady(false);
    setCameraError(null);
    setTorchOn(false);
    setTorchAvailable(false);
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

        // Check torch support
        const track = stream.getVideoTracks()[0];
        if (track) {
          try {
            const caps = track.getCapabilities() as Record<string, unknown>;
            if (caps.torch) setTorchAvailable(true);
          } catch {
            /* not supported */
          }
        }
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

  // ── Detection render loop ────────────────────────────────────────────────

  useEffect(() => {
    if (!runtimeReady || !cameraReady) return;

    const video = videoRef.current;
    const displayCanvas = displayCanvasRef.current;
    if (!video || !displayCanvas) return;

    const detectCanvas = document.createElement("canvas");
    let detectCtx: CanvasRenderingContext2D | null = null;
    let displayCtx: CanvasRenderingContext2D | null = null;
    let frameCount = 0;
    let prevCorners: CornerPoints | null = null;
    let localStableCount = 0;
    let prevStatus: DetectionStatus = "searching";
    let prevProgress = 0;

    const loop = () => {
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
        animFrameRef.current = requestAnimationFrame(loop);
        return;
      }

      // Lazily init detection canvas on first valid frame
      if (!detectCtx) {
        const scale = DETECT_WIDTH / video.videoWidth;
        detectCanvas.width = DETECT_WIDTH;
        detectCanvas.height = Math.round(video.videoHeight * scale);
        detectCtx = detectCanvas.getContext("2d", {
          willReadFrequently: true,
        });
      }

      if (!displayCtx) {
        displayCtx = displayCanvas.getContext("2d");
      }

      if (!detectCtx || !displayCtx) {
        animFrameRef.current = requestAnimationFrame(loop);
        return;
      }

      // Match display canvas to video resolution
      if (
        displayCanvas.width !== video.videoWidth ||
        displayCanvas.height !== video.videoHeight
      ) {
        displayCanvas.width = video.videoWidth;
        displayCanvas.height = video.videoHeight;
      }

      // Draw video feed
      displayCtx.drawImage(video, 0, 0);

      // Run detection at reduced frame rate
      frameCount++;
      if (frameCount % DETECT_FRAME_INTERVAL === 0) {
        const runtime = runtimeRef.current;
        if (runtime) {
          const scaleFactor = DETECT_WIDTH / video.videoWidth;
          detectCtx.drawImage(
            video,
            0,
            0,
            detectCanvas.width,
            detectCanvas.height,
          );

          const corners = detectCorners(
            runtime.scanner,
            runtime.cv,
            detectCanvas,
            MIN_DOC_AREA_RATIO,
          );

          if (corners) {
            const scaled = scaleCorners(corners, 1 / scaleFactor);

            if (
              prevCorners &&
              maxCornerShift(scaled, prevCorners) < STABILITY_THRESHOLD_PX
            ) {
              localStableCount++;
            } else {
              localStableCount = 1;
            }
            prevCorners = scaled;
            currentCornersRef.current = scaled;
          } else {
            localStableCount = 0;
            prevCorners = null;
            currentCornersRef.current = null;
          }

          stableCountRef.current = localStableCount;

          // Update React state only when values change
          const newStatus: DetectionStatus = !prevCorners
            ? "searching"
            : localStableCount >= STABLE_FRAMES_AUTOCAPTURE
              ? "stable"
              : "detecting";

          if (newStatus !== prevStatus) {
            prevStatus = newStatus;
            setDetectionStatus(newStatus);
          }

          const newProgress = Math.min(
            localStableCount / STABLE_FRAMES_AUTOCAPTURE,
            1,
          );
          const rounded = Math.round(newProgress * 100) / 100;
          if (rounded !== prevProgress) {
            prevProgress = rounded;
            setStabilityProgress(rounded);
          }

          // Auto-capture when stable (only when auto-capture is enabled)
          if (
            autoCaptureRef.current &&
            localStableCount === STABLE_FRAMES_AUTOCAPTURE &&
            !isCapturingRef.current &&
            !autoCapturedRef.current
          ) {
            autoCapturedRef.current = true;
            doCapture(prevCorners);
          }

          // Reset auto-capture lock when stability breaks
          if (localStableCount < STABLE_FRAMES_HIGHLIGHT) {
            autoCapturedRef.current = false;
          }
        }
      }

      // Draw edge overlay
      if (prevCorners) {
        drawEdgeOverlay(displayCtx, prevCorners, localStableCount);
      }

      animFrameRef.current = requestAnimationFrame(loop);
    };

    animFrameRef.current = requestAnimationFrame(loop);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraReady, runtimeReady]);

  // ── Cleanup ──────────────────────────────────────────────────────────────

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
      if (flashTimeoutRef.current !== null) {
        clearTimeout(flashTimeoutRef.current);
      }
      stopStream(streamRef.current);
    };
  }, []);

  // ── Capture logic ────────────────────────────────────────────────────────

  const doCapture = useCallback(
    (corners: CornerPoints | null) => {
      const runtime = runtimeRef.current;
      const video = videoRef.current;
      if (!runtime || !video || !cameraReady || isCapturingRef.current) return;

      isCapturingRef.current = true;
      setIsCapturing(true);

      try {
        setShowFlash(true);
        if (flashTimeoutRef.current !== null) {
          clearTimeout(flashTimeoutRef.current);
        }
        flashTimeoutRef.current = setTimeout(() => {
          flashTimeoutRef.current = null;
          setShowFlash(false);
        }, 300);

        try {
          navigator.vibrate?.(50);
        } catch {
          /* not supported */
        }

        const frameCanvas = getFrameCanvas(video);
        const { width, height } = getScanDimensions(
          frameCanvas.width,
          frameCanvas.height,
        );

        const extracted = corners
          ? runtime.scanner.extractPaper(frameCanvas, width, height, corners)
          : runtime.scanner.extractPaper(frameCanvas, width, height);

        const result = extracted ?? frameCanvas;
        const flat = flattenCanvas(result);

        setPages((curr) => [
          ...curr,
          {
            id: createPageId(),
            imageDataUrl: flat.toDataURL("image/jpeg", 0.92),
            width: flat.width,
            height: flat.height,
          },
        ]);
      } catch {
        setCameraError("Failed to capture. Please try again.");
      } finally {
        isCapturingRef.current = false;
        setIsCapturing(false);
        stableCountRef.current = 0;
      }
    },
    [cameraReady],
  );

  const handleCapture = () => doCapture(currentCornersRef.current);

  const handleFinish = () => {
    if (pages.length === 0) return;
    onComplete({ document: { pages } });
  };

  const handleRetryCamera = () => {
    setCameraAttempt((v) => v + 1);
  };

  const handleToggleCamera = () => {
    setFacingMode((m) => (m === "environment" ? "user" : "environment"));
  };

  const handleRemovePage = (pageId: string) => {
    setPages((curr) => curr.filter((p) => p.id !== pageId));
  };

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      /* not supported */
    }
  };

  useEffect(() => {
    if (runtimeError) {
      onError(new Error(runtimeError));
    }
  }, [onError, runtimeError]);

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="fixed inset-0 z-[120] bg-black">
      {/* Hidden video source */}
      <video ref={videoRef} className="hidden" autoPlay muted playsInline />

      {/* Display canvas fills the screen */}
      <canvas
        ref={displayCanvasRef}
        className="absolute inset-0 h-full w-full object-contain"
      />

      {/* Capture flash */}
      {showFlash && (
        <div
          className="pointer-events-none absolute inset-0 z-30 bg-white"
          style={{ animation: "scanFlash 300ms ease-out forwards" }}
        />
      )}

      {/* ── Top floating controls ──────────────────────────────────────── */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onCancel}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 backdrop-blur-md"
          aria-label="Close scanner"
        >
          <Icon name="x" size={20} color="#FFFFFF" />
        </button>

        <div className="flex items-center gap-2">
          {/* Auto-capture toggle */}
          <button
            type="button"
            onClick={() => setAutoCapture((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium backdrop-blur-md ${
              autoCapture
                ? "bg-emerald-500/30 text-emerald-300"
                : "bg-black/50 text-white/70"
            }`}
          >
            <Icon
              name={autoCapture ? "zap" : "zap-off"}
              size={14}
              color="currentColor"
            />
            Auto
          </button>

          {/* Torch toggle */}
          {torchAvailable && (
            <button
              type="button"
              onClick={handleToggleTorch}
              className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md ${
                torchOn ? "bg-yellow-400/30" : "bg-black/50"
              }`}
              aria-label={torchOn ? "Turn off flash" : "Turn on flash"}
            >
              <Icon
                name="sun"
                size={18}
                color={torchOn ? "#FBBF24" : "#FFFFFF"}
              />
            </button>
          )}

          {/* Camera switch */}
          <button
            type="button"
            onClick={handleToggleCamera}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 backdrop-blur-md"
            aria-label="Switch camera"
          >
            <Icon name="refresh-cw" size={18} color="#FFFFFF" />
          </button>
        </div>
      </div>

      {/* ── Status guidance ────────────────────────────────────────────── */}
      <div className="pointer-events-none absolute inset-x-0 bottom-52 z-20 flex flex-col items-center gap-2">
        <div className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 backdrop-blur-md">
          <div
            className={`h-2 w-2 rounded-full ${
              detectionStatus === "searching"
                ? "bg-white/40"
                : detectionStatus === "detecting"
                  ? "animate-pulse bg-amber-400"
                  : "bg-emerald-400"
            }`}
          />
          <span className="text-sm font-medium text-white/90">
            {detectionStatus === "searching" && "Point at a document"}
            {detectionStatus === "detecting" && "Hold steady\u2026"}
            {detectionStatus === "stable" &&
              (autoCapture ? "Capturing\u2026" : "Ready \u2014 tap to capture")}
          </span>
        </div>

        {/* Stability progress bar */}
        {detectionStatus !== "searching" && (
          <div className="h-1 w-40 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all duration-150 ${
                stabilityProgress >= 1 ? "bg-emerald-400" : "bg-amber-400"
              }`}
              style={{ width: `${stabilityProgress * 100}%` }}
            />
          </div>
        )}
      </div>

      {/* ── Runtime loading overlay ────────────────────────────────────── */}
      {!runtimeReady && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80">
          <div className="flex flex-col items-center gap-4">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
            <p className="text-sm font-medium text-white/80">
              Preparing scanner\u2026
            </p>
          </div>
        </div>
      )}

      {/* ── Camera error overlay ───────────────────────────────────────── */}
      {cameraError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-6">
          <div className="max-w-sm rounded-2xl border border-white/10 bg-black/90 p-6 text-center">
            <div className="mb-4 flex justify-center">
              <Icon name="alert-triangle" size={32} color="#F87171" />
            </div>
            <p className="mb-4 text-sm text-white/80">{cameraError}</p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={handleRetryCamera}
                className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={handleToggleCamera}
                className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white"
              >
                Switch camera
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Bottom bar ─────────────────────────────────────────────────── */}
      <div className="absolute inset-x-0 bottom-0 z-20">
        {/* Page thumbnails strip */}
        {pages.length > 0 && (
          <div className="touch-scroll flex items-center gap-2 overflow-x-auto px-4 pb-3">
            {pages.map((page, i) => (
              <div key={page.id} className="relative shrink-0">
                <img
                  src={page.imageDataUrl}
                  alt={`Page ${i + 1}`}
                  className="h-14 w-10 rounded-lg border border-white/15 object-cover"
                />
                <button
                  type="button"
                  onClick={() => handleRemovePage(page.id)}
                  className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 shadow-lg"
                  aria-label={`Remove page ${i + 1}`}
                >
                  <Icon name="x" size={10} color="#FFFFFF" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Controls row */}
        <div className="flex items-center justify-between bg-black/70 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur-xl">
          <button
            type="button"
            onClick={onCancel}
            className="w-20 text-left text-sm font-medium text-white/70"
          >
            Cancel
          </button>

          {/* Shutter button with progress ring */}
          <div className="relative flex items-center justify-center">
            <svg className="absolute h-[76px] w-[76px]" viewBox="0 0 76 76">
              <circle
                cx="38"
                cy="38"
                r="35"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="3"
              />
              {stabilityProgress > 0 && autoCapture && (
                <circle
                  cx="38"
                  cy="38"
                  r="35"
                  fill="none"
                  stroke={stabilityProgress >= 1 ? "#34D399" : "#FBBF24"}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={`${stabilityProgress * 220} 220`}
                  transform="rotate(-90 38 38)"
                  style={{ transition: "stroke-dasharray 150ms" }}
                />
              )}
            </svg>

            <button
              type="button"
              onClick={handleCapture}
              disabled={!cameraReady || isCapturing || !runtimeReady}
              className="relative flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-white/90 bg-transparent transition-transform active:scale-95 disabled:opacity-40"
              aria-label="Capture page"
            >
              <div className="h-[52px] w-[52px] rounded-full bg-white" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleFinish}
            disabled={pages.length === 0}
            className="w-20 text-right"
          >
            <span
              className={`text-sm font-semibold ${
                pages.length > 0 ? "text-emerald-400" : "text-white/30"
              }`}
            >
              Done{pages.length > 0 ? ` (${pages.length})` : ""}
            </span>
          </button>
        </div>
      </div>

      {/* CSS animation for capture flash */}
      <style>{`
        @keyframes scanFlash {
          0% { opacity: 0.7; }
          100% { opacity: 0; }
        }
      `}</style>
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
