import { useEffect, useRef, useState } from "react";
import { Icon } from "~/components/Icon";

/**
 * Auto-resizing input bar with send + stop affordance. Keeps height capped
 * (~5 lines) so the message list always stays visible above the keyboard
 * on mobile.
 */
export function Composer({
  onSend,
  onStop,
  busy,
  placeholder = "Ask anything…",
  initialValue = "",
  autoFocus = false,
}: {
  onSend: (text: string) => void;
  onStop?: () => void;
  busy: boolean;
  placeholder?: string;
  initialValue?: string;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState(initialValue);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (autoFocus && taRef.current) taRef.current.focus();
  }, [autoFocus]);

  // Grow with content up to a max-height
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    const next = Math.min(ta.scrollHeight, 140);
    ta.style.height = `${next}px`;
  }, [value]);

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    onSend(trimmed);
    setValue("");
    if (taRef.current) taRef.current.style.height = "auto";
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="group flex items-end gap-2 rounded-3xl border border-border/80 bg-surface/80 px-3 py-2 shadow-lg shadow-black/20 backdrop-blur-md transition-colors focus-within:border-accent/50 focus-within:shadow-accent/10"
    >
      <textarea
        ref={taRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        rows={1}
        placeholder={placeholder}
        className="flex-1 resize-none bg-transparent px-2 py-1.5 text-[15px] leading-relaxed text-text-primary outline-none placeholder:text-text-muted"
        aria-label="Message"
      />
      {busy && onStop ? (
        <button
          type="button"
          onClick={onStop}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 transition-colors hover:bg-danger/10 hover:border-danger/40"
          aria-label="Stop generating"
        >
          <Icon name="square" size={14} color="#F87171" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={!value.trim() || busy}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white shadow-sm shadow-accent/30 transition-all hover:bg-accent-light hover:shadow-accent/50 disabled:cursor-not-allowed disabled:opacity-30 disabled:shadow-none"
          aria-label="Send"
        >
          <Icon name="arrow-up" size={18} color="#FFFFFF" />
        </button>
      )}
    </form>
  );
}
