/**
 * Streaming-status indicator. Renders a small dark pill with three
 * pulsing dots and an italic caption underneath (e.g. "Searching your
 * documents…"). Pure CSS animation — no JS timers.
 */
export function ThinkingDots({ label = "Thinking" }: { label?: string }) {
  return (
    <div
      className="flex flex-col items-start gap-2"
      role="status"
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-surface-2/80 px-3 py-2 shadow-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-accent-light animate-[chatpulse_1.2s_ease-in-out_infinite]" />
        <span className="h-1.5 w-1.5 rounded-full bg-accent-light animate-[chatpulse_1.2s_ease-in-out_0.15s_infinite]" />
        <span className="h-1.5 w-1.5 rounded-full bg-accent-light animate-[chatpulse_1.2s_ease-in-out_0.3s_infinite]" />
      </span>
      <span className="text-[12px] italic leading-snug text-text-secondary">
        {label}…
      </span>
      <style>{`@keyframes chatpulse {
        0%, 100% { opacity: 0.3; transform: scale(0.8); }
        50% { opacity: 1; transform: scale(1.0); }
      }`}</style>
    </div>
  );
}
