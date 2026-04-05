// Scanner utilities — legacy file.
// Camera scanning is now handled by Scanbot SDK (see scanbot.ts).
// This file is kept for potential future use.

export function startCamera(
  videoEl: HTMLVideoElement,
  facingMode: "environment" | "user" = "environment",
): Promise<MediaStream> {
  return navigator.mediaDevices
    .getUserMedia({
      video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    })
    .then((stream) => {
      videoEl.srcObject = stream;
      return videoEl.play().then(() => stream);
    });
}

export function stopCamera(stream: MediaStream) {
  stream.getTracks().forEach((t) => t.stop());
}

export function captureFrame(videoEl: HTMLVideoElement): string {
  const canvas = document.createElement("canvas");
  canvas.width = videoEl.videoWidth;
  canvas.height = videoEl.videoHeight;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(videoEl, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.92);
}
