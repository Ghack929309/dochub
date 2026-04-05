import ScanbotSDK from "scanbot-web-sdk/ui";

type SDK = Awaited<ReturnType<typeof ScanbotSDK.initialize>>;

let sdkInstance: SDK | null = null;
let initPromise: Promise<SDK> | null = null;

async function ensureSDK() {
  if (sdkInstance) return sdkInstance;
  if (initPromise) return initPromise;

  initPromise = ScanbotSDK.initialize({
    licenseKey:
      "F1phinxa/9u2Mf1Pi1vdcxs7jsOvC6" +
      "3/QmdBznckAwaazk1SUmzJ2q8YQrh1" +
      "HilHJi3g9TwuhlgXxSzbeiSVdONoVZ" +
      "5h858s2fwvw+5LhIcPR5kUItGcZwPP" +
      "k8SH9OEOa/DkKsxpFnTKFW8M398OC/" +
      "qSVH2cdBhEWl5TDjpvSCKFXG9g8lyz" +
      "c2anTubhuZ01ZahmBDN+iRYE+EYXeP" +
      "2fxCChEDwXFgy13IPzHW/2+cPawZwd" +
      "FCi56x6rr6MsO+jyjDIGP+RcJQRxCn" +
      "2kKGl0NBhG15EIXliyNwb+0l5jdy/1" +
      "+Ggq50oJSOF9Z2wz3mV/AP1GtT3TTX" +
      "jnn+KbS6zoyw==\nU2NhbmJvdFNESw" +
      "psb2NhbGhvc3R8am9uYXRoYW4uY2Fs" +
      "aXh0ZUB0ZWNobm9sb2dlZWsuY2EKMT" +
      "c3NjAzODM5OQo4Mzg4NjA3Cjg=\n",
    enginePath: "/wasm/",
  }).then((sdk) => {
    sdkInstance = sdk;
    return sdk;
  });

  return initPromise;
}

export async function launchDocumentScanner() {
  const sdk = await ensureSDK();

  const config = new ScanbotSDK.UI.Config.DocumentScanningFlow();

  // Dark palette matching app theme
  const palette = config.palette;
  palette.sbColorPrimary = "#6366F1";
  palette.sbColorPrimaryDisabled = "#3730A3";
  palette.sbColorNegative = "#F87171";
  palette.sbColorPositive = "#34D399";
  palette.sbColorWarning = "#FBBF24";
  palette.sbColorSecondary = "#1E1E2E";
  palette.sbColorSecondaryDisabled = "#111118";
  palette.sbColorOnPrimary = "#FFFFFF";
  palette.sbColorOnSecondary = "#F8FAFC";
  palette.sbColorSurface = "#111118";
  palette.sbColorOutline = "#1E1E2E";
  palette.sbColorOnSurfaceVariant = "#94A3B8";
  palette.sbColorOnSurface = "#F8FAFC";
  palette.sbColorSurfaceLow = "#260A0A0F";
  palette.sbColorSurfaceHigh = "#7A0A0A0F";
  palette.sbColorModalOverlay = "#A30A0A0F";

  const result = await ScanbotSDK.UI.createDocumentScanner(config);
  return result;
}

export async function exportDocumentToPdf(document: any): Promise<File> {
  const sdk = await ensureSDK();
  if (!sdk) throw new Error("Scanbot SDK failed to initialize");

  const pdfConfig = new ScanbotSDK.Config.PdfConfiguration();
  const engine = await sdk.beginPdf(pdfConfig);
  await engine.addPages(document);
  const pdfBuffer = await engine.complete();

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return new File([pdfBuffer], `scan-${timestamp}.pdf`, {
    type: "application/pdf",
  });
}
