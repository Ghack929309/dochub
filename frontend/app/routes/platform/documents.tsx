import { useState } from "react";
import { Link } from "react-router";
import { Icon } from "~/components/Icon";
import { TabBar } from "~/components/TabBar";
import { FAB } from "~/components/FAB";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/documents";

const filterChips = [
  "All",
  "Tax",
  "Banking",
  "Legal",
  "Medical",
  "Employment",
  "Government",
  "Receipts",
  "Other",
];

export function meta() {
  return [{ title: "Documents - DocOrganizer" }];
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

const CATEGORY_MAP: Record<string, { icon: string; color: string }> = {
  Tax: { icon: "receipt", color: "#FBBF24" },
  Banking: { icon: "landmark", color: "#34D399" },
  Legal: { icon: "scale", color: "#F87171" },
  Medical: { icon: "heart-pulse", color: "#60A5FA" },
  Employment: { icon: "briefcase", color: "#A78BFA" },
  Government: { icon: "building-2", color: "#FB923C" },
  Receipts: { icon: "shopping-bag", color: "#94A3B8" },
  Other: { icon: "file-text", color: "#6366F1" },
};

function getCategoryStyle(category: string) {
  return CATEGORY_MAP[category] ?? CATEGORY_MAP.Other;
}

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { documents: [] };

  const docs = await prisma.document.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      category: true,
      categoryColor: true,
      icon: true,
      fileType: true,
      fileSize: true,
      source: true,
      status: true,
      createdAt: true,
    },
  });

  return {
    documents: docs.map((d) => ({
      ...d,
      fileSize: Number(d.fileSize),
      createdAt: d.createdAt.toISOString(),
    })),
  };
}

export default function Documents({ loaderData }: Route.ComponentProps) {
  const { documents } = loaderData;
  const [activeFilter, setActiveFilter] = useState("All");

  const filteredDocs =
    activeFilter === "All"
      ? documents
      : documents.filter((d) => d.category === activeFilter);

  return (
    <div className="min-h-screen bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between h-[52px] px-6">
        <span className="text-[22px] font-bold text-text-primary">
          Documents
        </span>
        <div className="flex items-center gap-4">
          <Link to="/upload">
            <Icon name="plus" size={22} color="#6366F1" />
          </Link>
        </div>
      </div>

      {/* Sort Row */}
      <div className="flex items-center justify-between px-6 py-1">
        <span className="text-[13px] text-text-secondary">
          {filteredDocs.length} document{filteredDocs.length !== 1 ? "s" : ""}
        </span>
        <button className="flex items-center gap-1.5">
          <span className="text-[13px] font-medium text-text-primary">
            Recently Added
          </span>
          <Icon name="chevron-down" size={16} color="#94A3B8" />
        </button>
      </div>

      {/* Filter Chips */}
      <div className="flex gap-2 px-6 py-3 overflow-x-auto scrollbar-hide">
        {filterChips.map((chip) => (
          <button
            key={chip}
            onClick={() => setActiveFilter(chip)}
            className={`px-4 py-2 rounded-full text-[13px] whitespace-nowrap border transition-colors ${
              activeFilter === chip
                ? "bg-accent text-white font-semibold border-transparent"
                : "bg-surface text-text-secondary font-medium border-border"
            }`}
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Document List */}
      <div className="flex flex-col gap-0.5 px-6 pb-28">
        {filteredDocs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center">
              <Icon name="file-text" size={28} color="#94A3B8" />
            </div>
            <p className="text-sm text-text-secondary text-center">
              No documents yet.
              <br />
              <Link to="/upload" className="text-accent font-medium">
                Upload your first document
              </Link>
            </p>
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const style = getCategoryStyle(doc.category);
            return (
              <Link
                key={doc.id}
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
                    <span className="text-xs text-text-secondary">
                      {doc.category}
                    </span>
                    <span className="text-xs text-text-secondary">·</span>
                    <span className="text-xs text-text-secondary">
                      {formatDate(new Date(doc.createdAt))}
                    </span>
                    <span className="text-xs text-text-secondary">·</span>
                    <span className="text-xs text-text-secondary">
                      {formatFileSize(doc.fileSize)}
                    </span>
                  </div>
                </div>
                {(doc.status === "PROCESSING" ||
                  doc.status === "PENDING_UPLOAD") && (
                  <span className="text-xs text-yellow-400 shrink-0">
                    Processing
                  </span>
                )}
                <Icon name="chevron-right" size={18} color="#94A3B8" />
              </Link>
            );
          })
        )}
      </div>

      <FAB />
      <TabBar />
    </div>
  );
}
