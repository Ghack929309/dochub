import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatSource } from "~/types/chat";

/**
 * Renders assistant chat output as polished markdown.
 *
 * Powered by `react-markdown` + `remark-gfm` so we get full CommonMark
 * plus tables, task lists, strikethrough and autolinks. Each block tag
 * is mapped to a Tailwind-styled component matching our dark theme.
 *
 * Inline `[1]` / `[2][3]` citation markers are post-processed into
 * superscript pills that map back to the `CitationList` entries. We do
 * this after react-markdown has produced its element tree by walking
 * `children` and rewriting bare text nodes — so citations work inside
 * paragraphs, list items, table cells and bold/italic runs alike.
 */

const CITATION_RE = /(\[\d+\](?:\s*\[\d+\])*)/g;
const SINGLE_CITE = /\[(\d+)\]/g;

function transformCitations(
  children: ReactNode,
  validNs: Set<number>,
  keyPrefix = "c",
): ReactNode {
  if (validNs.size === 0) return children;
  const out: ReactNode[] = [];
  let idx = 0;

  Children.forEach(children, (child) => {
    if (typeof child === "string") {
      const parts = child.split(CITATION_RE);
      parts.forEach((part) => {
        if (!part) return;
        if (/^\[\d+\]/.test(part)) {
          const nums = (part.match(SINGLE_CITE) ?? []).map((m) =>
            Number(m.slice(1, -1)),
          );
          if (nums.length && nums.every((n) => validNs.has(n))) {
            out.push(
              <span
                key={`${keyPrefix}-${idx++}`}
                className="ml-0.5 inline-flex gap-0.5 align-baseline"
              >
                {nums.map((n, j) => (
                  <a
                    key={j}
                    href={`#cite-${n}`}
                    className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-md bg-accent/25 px-1 text-[10px] font-bold text-accent-light no-underline transition-colors hover:bg-accent/40"
                  >
                    {n}
                  </a>
                ))}
              </span>,
            );
            return;
          }
        }
        out.push(part);
      });
    } else if (isValidElement(child)) {
      const props = child.props as { children?: ReactNode };
      const next = transformCitations(
        props.children,
        validNs,
        `${keyPrefix}-${idx}`,
      );
      out.push(
        cloneElement(child, {
          key: `${keyPrefix}-el-${idx++}`,
          ...props,
          children: next,
        } as never),
      );
    } else {
      out.push(child);
    }
  });

  return out;
}

function buildComponents(validNs: Set<number>): Components {
  return {
    p({ children }) {
      return (
        <p className="leading-relaxed">
          {transformCitations(children, validNs)}
        </p>
      );
    },
    h1({ children }) {
      return (
        <h1 className="mt-1 text-lg font-semibold tracking-tight">
          {transformCitations(children, validNs)}
        </h1>
      );
    },
    h2({ children }) {
      return (
        <h2 className="mt-1 text-base font-semibold tracking-tight">
          {transformCitations(children, validNs)}
        </h2>
      );
    },
    h3({ children }) {
      return (
        <h3 className="text-[15px] font-semibold">
          {transformCitations(children, validNs)}
        </h3>
      );
    },
    h4({ children }) {
      return (
        <h4 className="text-[14px] font-semibold">
          {transformCitations(children, validNs)}
        </h4>
      );
    },
    ul({ children }) {
      return (
        <ul className="list-disc space-y-1.5 pl-5 marker:text-accent-light/70">
          {children}
        </ul>
      );
    },
    ol({ children }) {
      return (
        <ol className="list-decimal space-y-1.5 pl-5 marker:text-text-secondary">
          {children}
        </ol>
      );
    },
    li({ children, ...rest }) {
      const taskList = (rest as { className?: string }).className?.includes(
        "task-list-item",
      );
      if (taskList) {
        return (
          <li className="flex items-start gap-2 leading-relaxed">
            {transformCitations(children, validNs)}
          </li>
        );
      }
      // Detect ordered list item (passed by react-markdown via index/parent
      // is not available, so we just render with a leading bullet for ul
      // and rely on list-decimal for ol).
      return (
        <li className="leading-relaxed">
          {transformCitations(children, validNs)}
        </li>
      );
    },
    blockquote({ children }) {
      return (
        <blockquote className="border-l-2 border-accent/50 bg-accent/5 px-3 py-2 text-text-secondary italic">
          {transformCitations(children, validNs)}
        </blockquote>
      );
    },
    a({ children, href }) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent-light underline decoration-accent-light/40 underline-offset-2 hover:decoration-accent-light"
        >
          {children}
        </a>
      );
    },
    strong({ children }) {
      return (
        <strong className="font-semibold text-text-primary">
          {transformCitations(children, validNs)}
        </strong>
      );
    },
    em({ children }) {
      return <em className="italic">{children}</em>;
    },
    del({ children }) {
      return <del className="text-text-muted line-through">{children}</del>;
    },
    hr() {
      return <hr className="border-border/60" />;
    },
    code({ className, children, ...rest }) {
      const isBlock = /language-/.test(className ?? "");
      if (!isBlock) {
        return (
          <code
            className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-accent-light"
            {...rest}
          >
            {children}
          </code>
        );
      }
      return (
        <code className={`${className ?? ""} font-mono text-text-primary`}>
          {children}
        </code>
      );
    },
    pre({ children }) {
      return (
        <pre className="overflow-x-auto rounded-lg border border-border bg-surface-2/60 p-3 text-[13px] leading-relaxed">
          {children}
        </pre>
      );
    },
    table({ children }) {
      return (
        <div className="overflow-x-auto rounded-lg border border-border/70">
          <table className="w-full border-collapse text-[13px]">
            {children}
          </table>
        </div>
      );
    },
    thead({ children }) {
      return <thead className="bg-surface-2/60">{children}</thead>;
    },
    th({ children, style }) {
      return (
        <th
          className="border-b border-border/70 px-3 py-2 text-left text-[12px] font-semibold text-text-secondary"
          style={style}
        >
          {transformCitations(children, validNs)}
        </th>
      );
    },
    td({ children, style }) {
      return (
        <td
          className="border-b border-border/40 px-3 py-2 align-top text-text-primary"
          style={style}
        >
          {transformCitations(children, validNs)}
        </td>
      );
    },
    input(props) {
      if (props.type === "checkbox") {
        return (
          <input
            {...props}
            disabled
            className="mt-[5px] h-4 w-4 shrink-0 accent-accent"
          />
        );
      }
      return <input {...props} />;
    },
    img({ src, alt }) {
      return (
        <img
          src={src as string}
          alt={alt ?? ""}
          className="my-2 max-w-full rounded-lg border border-border/60"
          loading="lazy"
        />
      );
    },
  };
}

const STRAY_CITE = /\[\d+\](?:\s*\[\d+\])*/g;

export function MarkdownText({
  text,
  sources,
}: {
  text: string;
  sources?: ChatSource[];
}) {
  const validNs = new Set((sources ?? []).map((s) => s.n));
  // While streaming and no sources have arrived, hide stray citation
  // markers entirely so users don't see flickering "[1]" before the
  // pill mapping is available.
  const safeText = validNs.size === 0 ? text.replace(STRAY_CITE, "") : text;

  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-text-primary [overflow-wrap:anywhere]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={buildComponents(validNs)}
      >
        {safeText}
      </ReactMarkdown>
    </div>
  );
}

export default MarkdownText;
