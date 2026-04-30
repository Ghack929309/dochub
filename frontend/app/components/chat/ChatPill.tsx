import { Link } from "react-router";
import { Icon } from "~/components/Icon";

/**
 * Top-of-dashboard chat entry pill — replaces the search pill on the
 * "Chat - Mobile Home with Pill" frame.
 */
export function ChatPill({ to = "/chat" }: { to?: string }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 h-[52px] rounded-full bg-surface border border-border px-6 active:scale-[0.99] transition-transform"
    >
      <Icon name="sparkles" size={20} color="#A78BFA" />
      <span className="flex-1 text-[15px] text-text-muted">
        Ask anything about your documents…
      </span>
      <Icon name="arrow-right" size={18} color="#6366F1" />
    </Link>
  );
}
