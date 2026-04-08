export type ConfidenceTone = "high" | "medium" | "low";

export interface ConfidenceMeta {
  pct: number;
  label: "High" | "Medium" | "Low";
  tone: ConfidenceTone;
  valueClass: string;
  badgeClass: string;
  surfaceClass: string;
  barClass: string;
}

function clampConfidence(score: number): number {
  return Math.min(1, Math.max(0, score));
}

export function getConfidenceMeta(
  score: number | null | undefined,
): ConfidenceMeta | null {
  if (score == null || Number.isNaN(score)) return null;

  const pct = Math.round(clampConfidence(score) * 100);

  if (pct >= 80) {
    return {
      pct,
      label: "High",
      tone: "high",
      valueClass: "text-emerald-300",
      badgeClass:
        "border border-emerald-400/25 bg-emerald-500/12 text-emerald-300",
      surfaceClass: "border border-emerald-400/15 bg-emerald-500/6",
      barClass: "bg-emerald-400",
    };
  }

  if (pct >= 60) {
    return {
      pct,
      label: "Medium",
      tone: "medium",
      valueClass: "text-amber-300",
      badgeClass: "border border-amber-400/25 bg-amber-500/12 text-amber-300",
      surfaceClass: "border border-amber-400/15 bg-amber-500/6",
      barClass: "bg-amber-400",
    };
  }

  return {
    pct,
    label: "Low",
    tone: "low",
    valueClass: "text-rose-300",
    badgeClass: "border border-rose-400/25 bg-rose-500/12 text-rose-300",
    surfaceClass: "border border-rose-400/15 bg-rose-500/6",
    barClass: "bg-rose-400",
  };
}
