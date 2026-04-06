import ScanbotSDK from "scanbot-web-sdk/ui";

type SDK = Awaited<ReturnType<typeof ScanbotSDK.initialize>>;

let sdkInstance: SDK | null = null;
let initPromise: Promise<SDK> | null = null;

async function ensureSDK() {
  if (sdkInstance) return sdkInstance;
  if (initPromise) return initPromise;

  initPromise = ScanbotSDK.initialize({
    licenseKey:
      "D6OjVafsmVbfUM5etzceXhGS79CtJF" +
      "8ZBhWY73Pc9wuJzcmQDTtlK5f/bbiI" +
      "DVWJC/dObIK4fbx++iEcUU9AsnEoxE" +
      "SY2FryeLJxJ5hd7vfp9PqRBTgiKQku" +
      "H8eUF7CEWIf/aCfbnT/GZxKPupOdDI" +
      "8hQe6BCA3wTvvyGgah3xIUFTIeNoXj" +
      "dGXsZRnftXIJf07Z6nHS8QQvxoENXw" +
      "iYBIHRmufVrqUKnv9FdCfHCNxkf2qo" +
      "d5sKl7biAGBWZUWJpXrMF4igIIOUWU" +
      "ZlnSiD97sveXxR0XJ4B2E0aXQOem1U" +
      "AobMzAfmmQBF28WbiMdAJB6JL440Ew" +
      "8s5CIVDc3EZA==\nU2NhbmJvdFNESw" +
      "psb2NhbGhvc3R8amVmZkBuZ3Jvay1m" +
      "cmVlLmFwcAoxNzc2MTI0Nzk5CjgzOD" +
      "g2MDcKOA==\n",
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
