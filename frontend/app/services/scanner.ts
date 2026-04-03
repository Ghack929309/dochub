import { jsPDF } from "jspdf";

export async function startCamera(
  videoEl: HTMLVideoElement,
  facingMode: "environment" | "user" = "environment",
): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false,
  });
  videoEl.srcObject = stream;
  await videoEl.play();
  return stream;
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

export async function assemblePagesToPdf(pages: string[]): Promise<File> {
  const doc = new jsPDF({ orientation: "portrait", unit: "px" });

  for (let i = 0; i < pages.length; i++) {
    if (i > 0) doc.addPage();
    const img = new Image();
    img.src = pages[i];
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const scale = Math.min(pageWidth / img.width, pageHeight / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    const x = (pageWidth - w) / 2;
    const y = (pageHeight - h) / 2;

    doc.addImage(pages[i], "JPEG", x, y, w, h);
  }

  const blob = doc.output("blob");
  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .slice(0, 19);
  return new File([blob], `scan-${timestamp}.pdf`, {
    type: "application/pdf",
  });
}
