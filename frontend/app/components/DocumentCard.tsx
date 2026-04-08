import { Link } from "react-router";
import { Icon } from "./Icon";
import { formatDateTime } from "~/utils/date";

export interface DocCardItem {
  id: string;
  title: string;
  category: string;
  fileType?: string;
  fileSize?: number;
  source?: string;
  status?: string;
  createdAt?: string;
  summary?: string;
  tags?: string[];
}

const CATEGORY_MAP: Record<string, { icon: string; color: string }> = {
  Financial: { icon: "wallet", color: "#FBBF24" },
  Tax: { icon: "receipt", color: "#FBBF24" },
  Banking: { icon: "landmark", color: "#34D399" },
  Legal: { icon: "scale", color: "#F87171" },
  Medical: { icon: "heart-pulse", color: "#60A5FA" },
  Technical: { icon: "cpu", color: "#A78BFA" },
  Educational: { icon: "book-open", color: "#34D399" },
  Employment: { icon: "briefcase", color: "#A78BFA" },
  Government: { icon: "building-2", color: "#FB923C" },
  Receipts: { icon: "shopping-bag", color: "#94A3B8" },
  Other: { icon: "file-text", color: "#6366F1" },
};

function getCategoryStyle(category: string) {
  return CATEGORY_MAP[category] ?? CATEGORY_MAP.Other;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentCard({ doc }: { doc: DocCardItem }) {
  const style = getCategoryStyle(doc.category);
  return (
    <Link
      to={`/documents/${doc.id}`}
      className="flex items-center gap-3 bg-surface rounded-2xl p-3.5"
    >
      <div className="flex items-center justify-center w-10 h-12 rounded-lg bg-surface-2">
        <Icon name={style.icon} size={20} color={style.color} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-text-primary truncate">
          {doc.title}
        </p>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs text-text-secondary">{doc.category}</span>
          {doc.createdAt && (
            <>
              <span className="text-xs text-text-secondary">·</span>
              <span className="text-xs text-text-secondary">
                {formatDateTime(doc.createdAt)}
              </span>
            </>
          )}
        </div>
      </div>
      {doc.status === "PROCESSING" || doc.status === "PENDING_PROCESSING" ? (
        <span className="text-xs text-yellow-400 shrink-0">Processing</span>
      ) : doc.status === "FAILED" ? (
        <span className="text-xs text-red-400 shrink-0">Failed</span>
      ) : null}
      <Icon name="chevron-right" size={18} color="#94A3B8" />
    </Link>
  );
}

export function DocumentRow({ doc }: { doc: DocCardItem }) {
  const style = getCategoryStyle(doc.category);
  return (
    <Link
      to={`/documents/${doc.id}`}
      className="flex items-center gap-3 bg-surface rounded-2xl px-3.5 py-3 h-[72px]"
    >
      <div className="flex items-center justify-center w-10 h-12 rounded-lg bg-surface-2">
        <Icon name={style.icon} size={20} color={style.color} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-text-primary truncate">
          {doc.title}
        </p>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs text-text-secondary">{doc.category}</span>
          {doc.createdAt && (
            <>
              <span className="text-xs text-text-secondary">·</span>
              <span className="text-xs text-text-secondary">
                {formatDateTime(doc.createdAt)}
              </span>
            </>
          )}
          {doc.fileSize != null && (
            <>
              <span className="text-xs text-text-secondary">·</span>
              <span className="text-xs text-text-secondary">
                {formatFileSize(doc.fileSize)}
              </span>
            </>
          )}
        </div>
      </div>
      {doc.status === "PROCESSING" || doc.status === "PENDING_PROCESSING" ? (
        <span className="text-xs text-yellow-400 shrink-0">Processing</span>
      ) : doc.status === "FAILED" ? (
        <span className="text-xs text-red-400 shrink-0">Failed</span>
      ) : null}
      <Icon name="chevron-right" size={18} color="#94A3B8" />
    </Link>
  );
}
