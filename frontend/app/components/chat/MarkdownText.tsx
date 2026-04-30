import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatSource } from "~/types/chat";

/**
 * Renders assistant chat output as polished markdown via
 * `react-markdown` + `remark-gfm` + `@tailwindcss/typography` prose styles.
 *
 * Layout, spacing, and colours are handled by the `prose prose-chat`
 * wrapper (see app.css for the `prose-chat` theme definition).
 *
 * We only keep custom component overrides for things prose can't do on
 * its own:
 *   - Citation injection: `[1]` / `[2][3]` markers → superscript pills
 *   - External links: force `target="_blank"` + `rel="noopener noreferrer"`
 *   - Code blocks: exact bg/border styling + `not-prose` to prevent
 *     double-styling from the typography plugin
 *   - Checkboxes: disabled with native accent-color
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
                    className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-md bg-accent/25 px-1 text-[10px] font-bold text-accent-light no-underline transition-colors hover:bg-accent/40"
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
  // Inject citations into every element that can contain text.
  const cite = (children: ReactNode, prefix = "c") =>
    transformCitations(children, validNs, prefix);

  return {
    // --- Citation injection (prose handles all the spacing/color) ---
    p({ children }) {
      return <p>{cite(children)}</p>;
    },
    h1({ children }) {
      return <h1>{cite(children, "h1")}</h1>;
    },
    h2({ children }) {
      return <h2>{cite(children, "h2")}</h2>;
    },
    h3({ children }) {
      return <h3>{cite(children, "h3")}</h3>;
    },
    h4({ children }) {
      return <h4>{cite(children, "h4")}</h4>;
    },
    li({ children, ...rest }) {
      // Preserve task-list className so prose can style it.
      return (
        <li className={(rest as { className?: string }).className}>
          {cite(children, "li")}
        </li>
      );
    },
    blockquote({ children }) {
      return <blockquote>{cite(children, "bq")}</blockquote>;
    },
    strong({ children }) {
      return <strong>{cite(children, "b")}</strong>;
    },
    th({ children, style }) {
      return <th style={style}>{cite(children, "th")}</th>;
    },
    td({ children, style }) {
      return <td style={style}>{cite(children, "td")}</td>;
    },

    // --- Open all links in a new tab ---
    a({ children, href }) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    },

    // --- Code / pre: custom dark styling, opt out of prose double-styling ---
    code({ className, children, ...rest }) {
      const isBlock = /language-/.test(className ?? "");
      if (!isBlock) {
        return (
          <code
            className="not-prose rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-accent-light"
            {...rest}
          >
            {children}
          </code>
        );
      }
      return <code className={className ?? ""}>{children}</code>;
    },
    pre({ children }) {
      return (
        <pre className="not-prose overflow-x-auto rounded-lg border border-border bg-surface-2/60 p-3 font-mono text-[13px] leading-relaxed text-text-primary">
          {children}
        </pre>
      );
    },

    // --- Task-list checkboxes ---
    input(props) {
      if (props.type === "checkbox") {
        return (
          <input
            {...props}
            disabled
            className="mt-1.25 h-4 w-4 shrink-0 accent-accent"
          />
        );
      }
      return <input {...props} />;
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
    <div className="prose prose-chat prose-sm max-w-none wrap-anywhere">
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
