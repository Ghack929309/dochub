declare module "jscanify/client" {
  export interface JscanifyCornerPoint {
    x: number;
    y: number;
  }

  export interface JscanifyCornerPoints {
    topLeftCorner: JscanifyCornerPoint;
    topRightCorner: JscanifyCornerPoint;
    bottomLeftCorner: JscanifyCornerPoint;
    bottomRightCorner: JscanifyCornerPoint;
  }

  export default class Jscanify {
    constructor();
    findPaperContour(img: unknown): unknown | null;
    getCornerPoints(contour: unknown): JscanifyCornerPoints;
    highlightPaper(
      image: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
      options?: { color?: string; thickness?: number },
    ): HTMLCanvasElement;
    extractPaper(
      image: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
      resultWidth: number,
      resultHeight: number,
      cornerPoints?: JscanifyCornerPoints,
    ): HTMLCanvasElement | null;
  }
}
