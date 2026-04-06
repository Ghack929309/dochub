import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import { BottomSheet } from "~/components/BottomSheet";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import { fetchDocuments } from "~/services/api";
import type { Route } from "./+types/category-detail";

const PAGE_SIZE = 20;

const CATEGORY_STYLE: Record<
  string,
  { icon: string; color: string; bgColor: string }
> = {
  Financial: { icon: "wallet", color: "#FBBF24", bgColor: "#FBBF241A" },
  Legal: { icon: "scale", color: "#F87171", bgColor: "#F871711A" },
  Medical: { icon: "heart-pulse", color: "#60A5FA", bgColor: "#60A5FA1A" },
  Technical: { icon: "cpu", color: "#A78BFA", bgColor: "#A78BFA1A" },
  Educational: { icon: "book-open", color: "#34D399", bgColor: "#34D3991A" },
  Personal: { icon: "user", color: "#FB923C", bgColor: "#FB923C1A" },
  Business: { icon: "briefcase", color: "#818CF8", bgColor: "#818CF81A" },
  Government: { icon: "building-2", color: "#94A3B8", bgColor: "#94A3B81A" },
  Other: { icon: "file-text", color: "#6366F1", bgColor: "#6366F11A" },
};

type SortKey =
  | "date-desc"
  | "date-asc"
  | "title-asc"
  | "title-desc"
  | "size-desc"
  | "size-asc";

const SORT_OPTIONS: { key: SortKey; label: string; icon: string }[] = [
  { key: "date-desc", label: "Newest First", icon: "arrow-down-wide-narrow" },
  { key: "date-asc", label: "Oldest First", icon: "arrow-up-wide-narrow" },
  { key: "title-asc", label: "Title A–Z", icon: "arrow-up-a-z" },
  { key: "title-desc", label: "Title Z–A", icon: "arrow-down-z-a" },
  { key: "size-desc", label: "Largest First", icon: "hard-drive-download" },
  { key: "size-asc", label: "Smallest First", icon: "hard-drive-upload" },
];

const FILE_TYPES = ["PDF", "DOCX", "XLSX", "Image", "TXT", "CSV"];

const IMAGE_EXTENSIONS = ["PNG", "JPG", "JPEG", "HEIC"];

function expandFileTypes(types: string[]): string[] {
  return types.flatMap((t) => (t === "Image" ? IMAGE_EXTENSIONS : [t]));
}

function matchesFileType(docType: string, filterTypes: string[]): boolean {
  return filterTypes.some((ft) =>
    ft === "Image" ? IMAGE_EXTENSIONS.includes(docType) : ft === docType,
  );
}

function sortKeyToApiParams(key: SortKey): {
  sort_by: "date" | "title" | "size";
  sort_order: "asc" | "desc";
} {
  const map: Record<
    SortKey,
    { sort_by: "date" | "title" | "size"; sort_order: "asc" | "desc" }
  > = {
    "date-desc": { sort_by: "date", sort_order: "desc" },
    "date-asc": { sort_by: "date", sort_order: "asc" },
    "title-asc": { sort_by: "title", sort_order: "asc" },
    "title-desc": { sort_by: "title", sort_order: "desc" },
    "size-desc": { sort_by: "size", sort_order: "desc" },
    "size-asc": { sort_by: "size", sort_order: "asc" },
  };
  return map[key];
}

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

  if (!user)
    return {
      documents: [],
      hasMore: false,
      categoryName: params.name,
      totalCount: 0,
    };

  // Capitalize the category name for DB matching
  const categoryName =
    params.name.charAt(0).toUpperCase() + params.name.slice(1);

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
  const {
    documents,
    hasMore: initialHasMore,
    categoryName,
    totalCount,
  } = loaderData;
  const { accessToken } = useOutletContext<{ accessToken: string }>();
  const [allDocs, setAllDocs] = useState(documents);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [filterOpen, setFilterOpen] = useState(false);

  // Filter/sort state (pending = shown in sheet; applied = used for display)
  const [appliedSort, setAppliedSort] = useState<SortKey>("date-desc");
  const [appliedFileTypes, setAppliedFileTypes] = useState<string[]>([]);
  const [pendingSort, setPendingSort] = useState<SortKey>("date-desc");
  const [pendingFileTypes, setPendingFileTypes] = useState<string[]>([]);

  const sentinelRef = useRef<HTMLDivElement>(null);

  const displayName =
    categoryName.charAt(0).toUpperCase() + categoryName.slice(1);
  const style = getCatStyle(displayName);

  useEffect(() => {
    setAllDocs(documents);
    setHasMore(initialHasMore);
  }, [documents, initialHasMore]);

  const refetchWithFilters = useCallback(
    async (sort: SortKey, fileTypes: string[]) => {
      setLoadingMore(true);
      try {
        const { sort_by, sort_order } = sortKeyToApiParams(sort);
        const apiDocs = await fetchDocuments(accessToken, {
          limit: PAGE_SIZE,
          offset: 0,
          category: displayName,
          sort_by,
          sort_order,
          ...(fileTypes.length > 0 && {
            file_types: expandFileTypes(fileTypes),
          }),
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
        setAllDocs(normalized);
        setHasMore(apiDocs.length >= PAGE_SIZE);
      } catch {
        setHasMore(false);
      } finally {
        setLoadingMore(false);
      }
    },
    [accessToken, displayName],
  );

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const { sort_by, sort_order } = sortKeyToApiParams(appliedSort);
      const apiDocs = await fetchDocuments(accessToken, {
        limit: PAGE_SIZE,
        offset: allDocs.length,
        category: displayName,
        sort_by,
        sort_order,
        ...(appliedFileTypes.length > 0 && {
          file_types: expandFileTypes(appliedFileTypes),
        }),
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
  }, [
    loadingMore,
    hasMore,
    allDocs.length,
    accessToken,
    displayName,
    appliedSort,
    appliedFileTypes,
  ]);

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

  // Open filter sheet: copy applied state into pending
  function openFilter() {
    setPendingSort(appliedSort);
    setPendingFileTypes(appliedFileTypes);
    setFilterOpen(true);
  }

  function applyFilters() {
    setAppliedSort(pendingSort);
    setAppliedFileTypes(pendingFileTypes);
    setFilterOpen(false);
    refetchWithFilters(pendingSort, pendingFileTypes);
  }

  function resetFilters() {
    setPendingSort("date-desc");
    setPendingFileTypes([]);
  }

  function clearAllFilters() {
    setAppliedSort("date-desc");
    setAppliedFileTypes([]);
    refetchWithFilters("date-desc", []);
  }

  function togglePendingFileType(ft: string) {
    setPendingFileTypes((prev) =>
      prev.includes(ft) ? prev.filter((x) => x !== ft) : [...prev, ft],
    );
  }

  // Derive sorted + filtered docs from allDocs
  const displayedDocs = (() => {
    let docs = [...allDocs];
    // File type filter
    if (appliedFileTypes.length > 0) {
      docs = docs.filter((d) => matchesFileType(d.fileType, appliedFileTypes));
    }
    // Sort
    docs.sort((a, b) => {
      switch (appliedSort) {
        case "date-desc":
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        case "date-asc":
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        case "title-asc":
          return a.title.localeCompare(b.title);
        case "title-desc":
          return b.title.localeCompare(a.title);
        case "size-desc":
          return b.fileSize - a.fileSize;
        case "size-asc":
          return a.fileSize - b.fileSize;
        default:
          return 0;
      }
    });
    return docs;
  })();

  const activeFilterCount =
    (appliedSort !== "date-desc" ? 1 : 0) + appliedFileTypes.length;

  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.key === appliedSort)?.label ?? "Sort";

  return (
    <div className="flex flex-col h-screen bg-bg overflow-hidden">
      {/* Header Banner */}
      <div
        className="flex flex-col items-center justify-center gap-2.5 px-6 py-6 shrink-0"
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
          <button
            onClick={openFilter}
            className="w-10 h-10 flex items-center justify-center relative"
            aria-label="Filter and sort"
          >
            <Icon name="sliders-horizontal" size={22} color="#94A3B8" />
            {activeFilterCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-accent flex items-center justify-center text-[10px] font-bold text-white leading-none">
                {activeFilterCount}
              </span>
            )}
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
      <div className="flex items-center justify-between h-11 px-6 shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setViewMode("list")}
            className="w-9 h-9 rounded-lg flex items-center justify-center"
            style={{
              backgroundColor: viewMode === "list" ? "#1A1A24" : "transparent",
            }}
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
            style={{
              backgroundColor: viewMode === "grid" ? "#1A1A24" : "transparent",
            }}
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
          >
            <Icon
              name="grid-2x2"
              size={18}
              color={viewMode === "grid" ? "#6366F1" : "#94A3B8"}
            />
          </button>
          <span className="text-[13px] text-text-secondary ml-1">
            {displayedDocs.length} doc{displayedDocs.length !== 1 ? "s" : ""}
          </span>
        </div>
        <button
          onClick={openFilter}
          className="flex items-center gap-1.5 bg-[#1A1A24] rounded-lg px-3 py-2"
          aria-label="Sort and filter"
        >
          <Icon name="arrow-up-down" size={16} color="#94A3B8" />
          <span className="text-[13px] font-medium text-text-secondary">
            {activeSortLabel}
          </span>
          {activeFilterCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-accent flex items-center justify-center text-[10px] font-bold text-white leading-none">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Document List — scrolls independently */}
      <div className="flex-1 overflow-y-auto px-6 pb-28">
        {displayedDocs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center">
              <Icon name={style.icon} size={28} color={style.color} />
            </div>
            <p className="text-sm text-text-secondary text-center">
              {allDocs.length === 0
                ? `No ${displayName.toLowerCase()} documents yet.`
                : "No documents match your filters."}
            </p>
            {allDocs.length > 0 && (
              <button
                onClick={clearAllFilters}
                className="text-[13px] font-medium text-accent"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : viewMode === "list" ? (
          displayedDocs.map((doc, i) => (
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
                    {doc.fileType && (
                      <>
                        <span className="w-[3px] h-[3px] rounded-full bg-text-secondary" />
                        <span className="text-xs font-medium text-text-secondary uppercase">
                          {doc.fileType}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Chevron */}
                <Icon name="chevron-right" size={20} color="#94A3B8" />
              </Link>
              {/* Divider (except last) */}
              {i < displayedDocs.length - 1 && (
                <div className="h-px bg-border" />
              )}
            </div>
          ))
        ) : (
          /* Grid View */
          <div className="grid grid-cols-2 gap-3 pt-2">
            {displayedDocs.map((doc) => (
              <Link
                key={doc.id}
                to={`/documents/${doc.id}`}
                className="flex flex-col bg-surface rounded-2xl p-3.5 gap-2"
              >
                <div
                  className="w-full h-20 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: "#1A1A24" }}
                >
                  <Icon name={style.icon} size={28} color={style.color} />
                </div>
                <span className="text-[13px] font-semibold text-text-primary truncate">
                  {doc.title}
                </span>
                <span className="text-[11px] text-text-secondary">
                  {formatDate(new Date(doc.createdAt))}
                </span>
              </Link>
            ))}
          </div>
        )}

        {/* Infinite scroll sentinel */}
        {hasMore && (
          <div ref={sentinelRef} className="flex justify-center py-4">
            {loadingMore && <Icon name="loader" size={20} color="#6366F1" />}
          </div>
        )}
      </div>

      {/* Filter / Sort Bottom Sheet */}
      <BottomSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Sort & Filter"
      >
        {/* Sort Section */}
        <div className="mb-5">
          <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">
            Sort by
          </p>
          <div className="grid grid-cols-2 gap-2">
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                onClick={() => setPendingSort(opt.key)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-colors ${
                  pendingSort === opt.key
                    ? "border-accent bg-accent/10"
                    : "border-border bg-surface"
                }`}
              >
                <Icon
                  name={opt.icon}
                  size={16}
                  color={pendingSort === opt.key ? "#6366F1" : "#94A3B8"}
                />
                <span
                  className={`text-[13px] font-medium ${
                    pendingSort === opt.key
                      ? "text-accent"
                      : "text-text-secondary"
                  }`}
                >
                  {opt.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* File Type Section */}
        <div className="mb-6">
          <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">
            File Type
          </p>
          <div className="flex flex-wrap gap-2">
            {FILE_TYPES.map((ft) => (
              <button
                key={ft}
                onClick={() => togglePendingFileType(ft)}
                className={`px-4 py-2 rounded-full text-[13px] font-medium border transition-colors ${
                  pendingFileTypes.includes(ft)
                    ? "bg-accent text-white border-transparent"
                    : "bg-surface text-text-secondary border-border"
                }`}
              >
                {ft}
              </button>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={resetFilters}
            className="flex-1 py-3 rounded-xl border border-border text-[14px] font-semibold text-text-secondary"
          >
            Reset
          </button>
          <button
            onClick={applyFilters}
            className="flex-1 py-3 rounded-xl bg-accent text-[14px] font-semibold text-white"
          >
            Apply
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
