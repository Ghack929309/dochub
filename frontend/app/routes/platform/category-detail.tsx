import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useOutletContext } from "react-router";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Icon } from "~/components/Icon";
import { FilterSheet } from "~/components/FilterSheet";
import {
  DEFAULT_DOCUMENT_SORT,
  getDefaultDocumentFilters,
  getDocumentOrderBy,
  parsePreservedDocumentFilters,
  usePreservedDocumentFilters,
} from "~/hooks/usePreservedDocumentFilters";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import { fetchDocuments } from "~/services/api";
import type { ApiDocument } from "~/services/api";
import {
  type SortKey,
  SORT_OPTIONS,
  getCategoryStyle,
  expandFileTypes,
  sortKeyToApiParams,
  formatFileSize,
  formatDate,
} from "~/utils/document-filters";
import type { Route } from "./+types/category-detail";

const PAGE_SIZE = 20;
const CATEGORY_FILTER_OPTIONS = {
  includeCategory: false,
  includeDateRange: false,
} as const;

function normalizeDoc(d: ApiDocument) {
  return {
    id: d.id,
    title: d.title,
    category: d.category,
    fileType: d.file_type,
    fileSize: d.file_size,
    source: d.source,
    status: d.status as "PENDING_UPLOAD" | "PROCESSING" | "READY" | "FAILED",
    createdAt: d.created_at ?? new Date().toISOString(),
  };
}

export function meta({ params }: Route.MetaArgs) {
  const name = params.name.charAt(0).toUpperCase() + params.name.slice(1);
  return [
    { title: `${name} - DocSavvy` },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const filters = parsePreservedDocumentFilters(
    url.searchParams,
    CATEGORY_FILTER_OPTIONS,
  );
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
      where: {
        userId: user.id,
        category: categoryName,
        ...(filters.fileTypes.length > 0
          ? { fileType: { in: expandFileTypes(filters.fileTypes) } }
          : {}),
      },
      orderBy: getDocumentOrderBy(filters.sort),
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
  const { accessToken, setChildSheetOpen } = useOutletContext<{
    accessToken: string | null;
    setChildSheetOpen: (open: boolean) => void;
  }>();
  const {
    filters: activeFilters,
    updateFilters,
    clearFilters,
  } = usePreservedDocumentFilters(CATEGORY_FILTER_OPTIONS);
  const { sort: appliedSort, fileTypes: appliedFileTypes } = activeFilters;
  const [allDocs, setAllDocs] = useState(documents);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [filterOpen, setFilterOpen] = useState(false);

  const [pendingSort, setPendingSort] = useState<SortKey>(appliedSort);
  const [pendingFileTypes, setPendingFileTypes] = useState<string[]>([]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const displayName =
    categoryName.charAt(0).toUpperCase() + categoryName.slice(1);
  const style = getCategoryStyle(displayName);

  useEffect(() => {
    setAllDocs(documents);
    setHasMore(initialHasMore);
  }, [documents, initialHasMore]);

  useEffect(() => {
    setChildSheetOpen(filterOpen);
  }, [filterOpen, setChildSheetOpen]);

  useEffect(() => {
    return () => setChildSheetOpen(false);
  }, [setChildSheetOpen]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || !accessToken) return;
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
      setAllDocs((prev) => [...prev, ...apiDocs.map(normalizeDoc)]);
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
    const root = scrollContainerRef.current;
    const target = sentinelRef.current;
    if (!root || !target || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      {
        root,
        rootMargin: "200px 0px",
      },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [loadMore, hasMore, allDocs.length]);

  function openFilter() {
    setPendingSort(appliedSort);
    setPendingFileTypes(appliedFileTypes);
    setFilterOpen(true);
  }

  function applyFilters() {
    setFilterOpen(false);
    updateFilters({
      sort: pendingSort,
      fileTypes: pendingFileTypes,
    });
  }

  function resetFilters() {
    setPendingSort(DEFAULT_DOCUMENT_SORT);
    setPendingFileTypes([]);
  }

  function togglePendingFileType(ft: string) {
    setPendingFileTypes((prev) =>
      prev.includes(ft) ? prev.filter((x) => x !== ft) : [...prev, ft],
    );
  }

  const displayedDocs = allDocs;

  const activeFilterCount =
    (appliedSort !== DEFAULT_DOCUMENT_SORT ? 1 : 0) + appliedFileTypes.length;

  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.key === appliedSort)?.label ?? "Sort";

  const virtualRowCount =
    viewMode === "grid"
      ? Math.ceil(displayedDocs.length / 2)
      : displayedDocs.length;

  const virtualizer = useVirtualizer({
    count: virtualRowCount,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => (viewMode === "grid" ? 172 : 73),
    overscan: 6,
  });

  const virtualRows = virtualizer.getVirtualItems();

  return (
    <div className="flex flex-col h-dvh bg-bg overflow-hidden">
      <div
        className="flex flex-col items-center justify-center gap-2.5 px-6 lg:px-10 py-6 lg:py-10 lg:flex-row lg:items-center lg:gap-5 lg:max-w-7xl lg:mx-auto lg:w-full shrink-0"
        style={{ backgroundColor: style.bgColor, minHeight: 160 }}
      >
        <div className="flex items-center w-full lg:hidden">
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

        <div
          className="w-14 h-14 lg:w-16 lg:h-16 rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: `${style.color}20` }}
        >
          <Icon name={style.icon} size={28} color={style.color} />
        </div>

        <div className="flex flex-col items-center lg:items-start gap-1">
          <h1 className="text-2xl lg:text-[28px] font-bold text-text-primary tracking-tight">
            {displayName} Documents
          </h1>
          <p className="text-sm font-medium text-text-secondary">
            {totalCount} document{totalCount !== 1 ? "s" : ""}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between h-12 lg:h-14 px-6 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full shrink-0">
        <div className="flex items-center gap-2 rounded-full border border-border bg-surface px-1 py-1">
          <button
            onClick={() => setViewMode("list")}
            className={`flex h-9 items-center gap-1.5 rounded-full px-3 transition-colors ${
              viewMode === "list"
                ? "bg-surface-2 text-accent"
                : "text-text-secondary"
            }`}
            aria-label="List view"
            aria-pressed={viewMode === "list"}
          >
            <Icon
              name="layout-list"
              size={16}
              color={viewMode === "list" ? "#6366F1" : "#94A3B8"}
            />
            <span className="text-[13px] font-medium">List</span>
          </button>
          <button
            onClick={() => setViewMode("grid")}
            className={`flex h-9 items-center gap-1.5 rounded-full px-3 transition-colors ${
              viewMode === "grid"
                ? "bg-surface-2 text-accent"
                : "text-text-secondary"
            }`}
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
          >
            <Icon
              name="grid-2x2"
              size={16}
              color={viewMode === "grid" ? "#6366F1" : "#94A3B8"}
            />
            <span className="text-[13px] font-medium">Grid</span>
          </button>
          <span className="text-[13px] text-text-secondary ml-1">
            {displayedDocs.length} doc{displayedDocs.length !== 1 ? "s" : ""}
          </span>
        </div>
        <button
          onClick={openFilter}
          className="flex items-center gap-1.5 bg-surface-2 rounded-lg px-3 py-2"
          aria-label="Sort and filter"
        >
          <Icon name="sliders-horizontal" size={16} color="#94A3B8" />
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

      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto pb-28 lg:pb-10"
      >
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
                onClick={clearFilters}
                className="text-[13px] font-medium text-accent"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div
            className="relative"
            style={{ height: virtualizer.getTotalSize() }}
          >
            {viewMode === "list"
              ? virtualRows.map((row) => {
                  const doc = displayedDocs[row.index];
                  if (!doc) return null;

                  return (
                    <div
                      key={row.key}
                      className="absolute top-0 left-6 right-6"
                      style={{
                        height: 73,
                        transform: `translateY(${row.start}px)`,
                      }}
                    >
                      <Link
                        to={`/documents/${doc.id}`}
                        className="flex h-18 items-center gap-3.5"
                      >
                        <div
                          className="flex items-center justify-center w-11 h-13 rounded-lg"
                          style={{ backgroundColor: "#1A1A24" }}
                        >
                          <Icon
                            name={style.icon}
                            size={22}
                            color={style.color}
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <span className="text-[15px] font-semibold text-text-primary truncate">
                            {doc.title}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-text-secondary">
                              {formatDate(new Date(doc.createdAt))}
                            </span>
                            <span className="w-0.75 h-0.75 rounded-full bg-text-secondary" />
                            <span className="text-xs font-medium text-text-secondary">
                              {formatFileSize(doc.fileSize)}
                            </span>
                            {doc.fileType && (
                              <>
                                <span className="w-0.75 h-0.75 rounded-full bg-text-secondary" />
                                <span className="text-xs font-medium text-text-secondary uppercase">
                                  {doc.fileType}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <Icon name="chevron-right" size={20} color="#94A3B8" />
                      </Link>
                      {row.index < displayedDocs.length - 1 && (
                        <div className="h-px bg-border" />
                      )}
                    </div>
                  );
                })
              : virtualRows.map((row) => {
                  const startIndex = row.index * 2;
                  const rowDocs = displayedDocs.slice(
                    startIndex,
                    startIndex + 2,
                  );

                  return (
                    <div
                      key={row.key}
                      className="absolute top-0 left-6 right-6 grid grid-cols-2 gap-3"
                      style={{
                        height: 172,
                        transform: `translateY(${row.start}px)`,
                      }}
                    >
                      {rowDocs.map((doc) => (
                        <Link
                          key={doc.id}
                          to={`/documents/${doc.id}`}
                          className="flex h-40 flex-col gap-2 rounded-2xl bg-surface p-3.5"
                        >
                          <div
                            className="w-full h-20 rounded-xl flex items-center justify-center"
                            style={{ backgroundColor: "#1A1A24" }}
                          >
                            <Icon
                              name={style.icon}
                              size={28}
                              color={style.color}
                            />
                          </div>
                          <span className="text-[13px] font-semibold text-text-primary truncate">
                            {doc.title}
                          </span>
                          <span className="text-[11px] text-text-secondary">
                            {formatDate(new Date(doc.createdAt))}
                          </span>
                        </Link>
                      ))}
                      {rowDocs.length === 1 && <div />}
                    </div>
                  );
                })}
          </div>
        )}

        {hasMore && (
          <div ref={sentinelRef} className="flex justify-center py-4">
            {loadingMore && <Icon name="loader" size={20} color="#6366F1" />}
          </div>
        )}
      </div>

      <FilterSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        pendingSort={pendingSort}
        onSortChange={setPendingSort}
        pendingFileTypes={pendingFileTypes}
        onFileTypeToggle={togglePendingFileType}
        onApply={applyFilters}
        onReset={resetFilters}
      />
    </div>
  );
}
