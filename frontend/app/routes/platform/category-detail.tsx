import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import { fetchDocuments } from "~/services/api";
import type { Route } from "./+types/category-detail";

const PAGE_SIZE = 20;

const CATEGORY_STYLE: Record<
  string,
  { icon: string; color: string; bgColor: string }
> = {
  Tax: { icon: "receipt", color: "#FBBF24", bgColor: "#FBBF241A" },
  Banking: { icon: "landmark", color: "#34D399", bgColor: "#34D3991A" },
  Legal: { icon: "scale", color: "#F87171", bgColor: "#F871711A" },
  Medical: { icon: "heart-pulse", color: "#60A5FA", bgColor: "#60A5FA1A" },
  Employment: { icon: "briefcase", color: "#A78BFA", bgColor: "#A78BFA1A" },
  Government: { icon: "building-2", color: "#FB923C", bgColor: "#FB923C1A" },
  Receipts: { icon: "shopping-bag", color: "#94A3B8", bgColor: "#94A3B81A" },
  Other: { icon: "file-text", color: "#6366F1", bgColor: "#6366F11A" },
};

function getCatStyle(name: string) {
  return CATEGORY_STYLE[name] ?? CATEGORY_STYLE.Other;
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

export function meta({ params }: Route.MetaArgs) {
  const name = params.name.charAt(0).toUpperCase() + params.name.slice(1);
  return [{ title: `${name} - DocOrganizer` }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { documents: [], hasMore: false, categoryName: params.name, totalCount: 0 };

  // Capitalize the category name for DB matching
  const categoryName = params.name.charAt(0).toUpperCase() + params.name.slice(1);

  const [docs, countResult] = await Promise.all([
    prisma.document.findMany({
      where: { userId: user.id, category: categoryName },
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE + 1,
      select: {
        id: true,
        title: true,
        category: true,
        fileType: true,
        fileSize: true,
        source: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.document.count({
      where: { userId: user.id, category: categoryName },
    }),
  ]);

  const hasMore = docs.length > PAGE_SIZE;
  const page = hasMore ? docs.slice(0, PAGE_SIZE) : docs;

  return {
    documents: page.map((d) => ({
      id: d.id,
      title: d.title,
      category: d.category,
      fileType: d.fileType,
      fileSize: Number(d.fileSize),
      source: d.source,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
    })),
    hasMore,
    categoryName,
    totalCount: countResult,
  };
}

export default function CategoryDetail({ loaderData }: Route.ComponentProps) {
  const { documents, hasMore: initialHasMore, categoryName, totalCount } = loaderData;
  const { accessToken } = useOutletContext<{ accessToken: string }>();
  const [allDocs, setAllDocs] = useState(documents);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const sentinelRef = useRef<HTMLDivElement>(null);

  const displayName = categoryName.charAt(0).toUpperCase() + categoryName.slice(1);
  const style = getCatStyle(displayName);

  useEffect(() => {
    setAllDocs(documents);
    setHasMore(initialHasMore);
  }, [documents, initialHasMore]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const apiDocs = await fetchDocuments(accessToken, {
        limit: PAGE_SIZE,
        offset: allDocs.length,
        category: displayName,
      });
      const normalized = apiDocs.map((d) => ({
        id: d.id,
        title: d.title,
        category: d.category,
        fileType: d.file_type,
        fileSize: d.file_size,
        source: d.source,
        status: d.status as
          | "PENDING_UPLOAD"
          | "PROCESSING"
          | "READY"
          | "FAILED",
        createdAt: d.created_at ?? new Date().toISOString(),
      }));
      setAllDocs((prev) => [...prev, ...normalized]);
      setHasMore(apiDocs.length >= PAGE_SIZE);
    } catch {
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, allDocs.length, accessToken, displayName]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  return (
    <div className="min-h-screen bg-bg">
      {/* Header Banner */}
      <div
        className="flex flex-col items-center justify-center gap-2.5 px-6 py-6"
        style={{ backgroundColor: style.bgColor, minHeight: 160 }}
      >
        {/* Back Row */}
        <div className="flex items-center w-full">
          <Link
            to="/dashboard"
            className="w-10 h-10 flex items-center justify-center"
            aria-label="Go back"
          >
            <Icon name="arrow-left" size={24} color="#F1F5F9" />
          </Link>
          <div className="flex-1" />
          <button className="w-10 h-10 flex items-center justify-center" aria-label="More options">
            <Icon name="ellipsis" size={24} color="#94A3B8" />
          </button>
        </div>

        {/* Category Icon */}
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: `${style.color}20` }}
        >
          <Icon name={style.icon} size={28} color={style.color} />
        </div>

        {/* Category Title */}
        <h1 className="text-2xl font-bold text-text-primary tracking-tight">
          {displayName} Documents
        </h1>
        <p className="text-sm font-medium text-text-secondary">
          {totalCount} document{totalCount !== 1 ? "s" : ""}
        </p>
      </div>

      {/* Toolbar Row */}
      <div className="flex items-center justify-between h-11 px-6">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setViewMode("list")}
            className="w-9 h-9 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: viewMode === "list" ? "#1A1A24" : "transparent" }}
            aria-label="List view"
            aria-pressed={viewMode === "list"}
          >
            <Icon
              name="list"
              size={18}
              color={viewMode === "list" ? "#6366F1" : "#94A3B8"}
            />
          </button>
          <button
            onClick={() => setViewMode("grid")}
            className="w-9 h-9 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: viewMode === "grid" ? "#1A1A24" : "transparent" }}
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
          >
            <Icon
              name="grid-2x2"
              size={18}
              color={viewMode === "grid" ? "#6366F1" : "#94A3B8"}
            />
          </button>
        </div>
        <button className="flex items-center gap-1.5 bg-[#1A1A24] rounded-lg px-3 py-2" aria-label="Sort by date added">
          <Icon name="arrow-up-down" size={16} color="#94A3B8" />
          <span className="text-[13px] font-medium text-text-secondary">
            Date Added
          </span>
        </button>
      </div>

      {/* Document List */}
      <div className="flex flex-col px-6 pb-28">
        {allDocs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center">
              <Icon name={style.icon} size={28} color={style.color} />
            </div>
            <p className="text-sm text-text-secondary text-center">
              No {displayName.toLowerCase()} documents yet.
            </p>
          </div>
        ) : (
          allDocs.map((doc, i) => (
            <div key={doc.id}>
              <Link
                to={`/documents/${doc.id}`}
                className="flex items-center gap-3.5 py-3 h-[72px]"
              >
                {/* Thumbnail */}
                <div
                  className="flex items-center justify-center w-11 h-[52px] rounded-lg"
                  style={{ backgroundColor: "#1A1A24" }}
                >
                  <Icon name={style.icon} size={22} color={style.color} />
                </div>

                {/* Text Column */}
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="text-[15px] font-semibold text-text-primary truncate">
                    {doc.title}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-text-secondary">
                      {formatDate(new Date(doc.createdAt))}
                    </span>
                    <span className="w-[3px] h-[3px] rounded-full bg-text-secondary" />
                    <span className="text-xs font-medium text-text-secondary">
                      {formatFileSize(doc.fileSize)}
                    </span>
                  </div>
                </div>

                {/* Chevron */}
                <Icon name="chevron-right" size={20} color="#94A3B8" />
              </Link>
              {/* Divider (except last) */}
              {i < allDocs.length - 1 && (
                <div className="h-px bg-border" />
              )}
            </div>
          ))
        )}

        {/* Infinite scroll sentinel */}
        {hasMore && (
          <div ref={sentinelRef} className="flex justify-center py-4">
            {loadingMore && <Icon name="loader" size={20} color="#6366F1" />}
          </div>
        )}
      </div>
    </div>
  );
}
