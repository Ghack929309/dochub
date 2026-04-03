import { Link } from "react-router";
import { Icon } from "./Icon";
import type { Document } from "~/data/mock";

export function DocumentCard({ doc }: { doc: Document }) {
  return (
    <Link
      to={`/documents/${doc.id}`}
      className="flex items-center gap-3 bg-surface rounded-2xl p-3.5"
    >
      <div className="flex items-center justify-center w-10 h-12 rounded-lg bg-surface-2">
        <Icon name={doc.icon} size={20} color={doc.categoryColor} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-text-primary truncate">
          {doc.title}
        </p>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs text-text-secondary">{doc.category}</span>
          <span className="text-xs text-text-secondary">·</span>
          <span className="text-xs text-text-secondary">{doc.date}</span>
        </div>
      </div>
      <Icon name="chevron-right" size={18} color="#94A3B8" />
    </Link>
  );
}

export function DocumentRow({ doc }: { doc: Document }) {
  return (
    <Link
      to={`/documents/${doc.id}`}
      className="flex items-center gap-3 bg-surface rounded-2xl px-3.5 py-3 h-[72px]"
    >
      <div className="flex items-center justify-center w-10 h-12 rounded-lg bg-surface-2">
        <Icon name={doc.icon} size={20} color={doc.categoryColor} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-text-primary truncate">
          {doc.title}
        </p>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs text-text-secondary">{doc.category}</span>
          <span className="text-xs text-text-secondary">·</span>
          <span className="text-xs text-text-secondary">{doc.date}</span>
        </div>
      </div>
      <Icon name="chevron-right" size={18} color="#94A3B8" />
    </Link>
  );
}
