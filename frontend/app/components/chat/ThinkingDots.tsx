/**
 * Animated three-dot indicator displayed while retrieval is in flight or
 * the model hasn't yielded its first content token. Pure CSS, no JS.
 */
export function ThinkingDots({ label = "Thinking" }: { label?: string }) {
  return (
    <div
      className="flex items-center gap-2 text-text-secondary text-sm"
      role="status"
      aria-live="polite"
    >
      <span className="flex gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-accent-light animate-[chatpulse_1.2s_ease-in-out_infinite]" />
        <span className="w-1.5 h-1.5 rounded-full bg-accent-light animate-[chatpulse_1.2s_ease-in-out_0.15s_infinite]" />
        <span className="w-1.5 h-1.5 rounded-full bg-accent-light animate-[chatpulse_1.2s_ease-in-out_0.3s_infinite]" />
      </span>
      <span>{label}…</span>
      <style>{`@keyframes chatpulse {
        0%, 100% { opacity: 0.25; transform: scale(0.85); }
        50% { opacity: 1; transform: scale(1.0); }
      }`}</style>
    </div>
  );
}
