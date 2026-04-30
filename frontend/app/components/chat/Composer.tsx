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
      className="flex items-end gap-2 rounded-3xl border border-border bg-surface px-3 py-2"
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
        className="flex-1 resize-none bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none px-2 py-1.5 leading-relaxed"
        aria-label="Message"
      />
      {busy && onStop ? (
        <button
          type="button"
          onClick={onStop}
          className="flex shrink-0 items-center justify-center w-9 h-9 rounded-full bg-surface-2 border border-border"
          aria-label="Stop generating"
        >
          <Icon name="square" size={16} color="#F87171" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={!value.trim() || busy}
          className="flex shrink-0 items-center justify-center w-9 h-9 rounded-full bg-accent text-white disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Send"
        >
          <Icon name="arrow-up" size={18} color="#FFFFFF" />
        </button>
      )}
    </form>
  );
}
