import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import { BottomSheet } from "~/components/BottomSheet";
import { FilterSheet } from "~/components/FilterSheet";
import { ChatPill } from "~/components/chat/ChatPill";
import {
  DEFAULT_DOCUMENT_SORT,
  getDefaultDocumentFilters,
  getDocumentOrderBy,
  parsePreservedDocumentFilters,
  usePreservedDocumentFilters,
} from "~/hooks/usePreservedDocumentFilters";
import { prisma } from "~/services/db.server";
import { fetchDocuments, deleteDocuments, retryDocument } from "~/services/api";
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
import type { Route } from "./+types/documents";
import { authService } from "~/services/auth";

const PAGE_SIZE = 20;

const CATEGORY_CHIPS = [
  "All",
  "Financial",
  "Legal",
  "Medical",
  "Technical",
  "Educational",
  "Personal",
  "Business",
  "Government",
  "Other",
];

const DOCUMENT_FILTER_OPTIONS = {
  allowedCategories: CATEGORY_CHIPS,
  defaultCategory: "All",
  includeCategory: true,
  includeDateRange: true,
} as const;
const DEFAULT_FILTERS = getDefaultDocumentFilters(DOCUMENT_FILTER_OPTIONS);
const MS_PER_DAY = 86400000;

function normalizeDoc(d: ApiDocument) {
  return {
    id: d.id,
    title: d.title,
    category: d.category,
    categoryColor: "#6366F1",
    icon: "file-text",
    fileType: d.file_type,
    fileSize: d.file_size,
    source: d.source,
    status: d.status as "PENDING_UPLOAD" | "PROCESSING" | "READY" | "FAILED",
    createdAt: d.created_at ?? new Date().toISOString(),
  };
}

function getCreatedAtFilter(dateFrom: string, dateTo: string) {
  if (!dateFrom && !dateTo) {
    return null;
  }

  return {
    ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
    ...(dateTo
      ? { lte: new Date(new Date(dateTo).getTime() + MS_PER_DAY - 1) }
      : {}),
  };
}

export function meta() {
  return [
    { title: "Documents - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await authService.requireAuth(request);
  const url = new URL(request.url);
  const filters = parsePreservedDocumentFilters(
    url.searchParams,
    DOCUMENT_FILTER_OPTIONS,
  );
  const createdAtFilter = getCreatedAtFilter(filters.dateFrom, filters.dateTo);
  const docs = await prisma.document.findMany({
    where: {
      userId: user.id,
      ...(filters.category !== DEFAULT_FILTERS.category
        ? { category: filters.category }
        : {}),
      ...(filters.fileTypes.length > 0
        ? { fileType: { in: expandFileTypes(filters.fileTypes) } }
        : {}),
      ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
    },
    orderBy: getDocumentOrderBy(filters.sort),
    take: PAGE_SIZE + 1,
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

  const hasMore = docs.length > PAGE_SIZE;
  const page = hasMore ? docs.slice(0, PAGE_SIZE) : docs;

  return {
    documents: page.map((d) => ({
      ...d,
      fileSize: Number(d.fileSize),
      createdAt: d.createdAt.toISOString(),
    })),
    hasMore,
  };
}

export default function Documents({ loaderData }: Route.ComponentProps) {
  const { documents, hasMore: initialHasMore } = loaderData;
  const { accessToken, openUpload, setChildSheetOpen } = useOutletContext<{
    accessToken: string | null;
    openUpload: () => void;
    setChildSheetOpen: (open: boolean) => void;
  }>();
  const {
    filters: activeFilters,
    updateFilters,
    clearFilters,
  } = usePreservedDocumentFilters(DOCUMENT_FILTER_OPTIONS);
  const {
    category: activeCategory,
    sort: appliedSort,
    fileTypes: appliedFileTypes,
    dateFrom: appliedDateFrom,
    dateTo: appliedDateTo,
  } = activeFilters;

  const [allDocs, setAllDocs] = useState(documents);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [filterOpen, setFilterOpen] = useState(false);

  // Pending filters (inside sheet before Apply)
  const [pendingSort, setPendingSort] = useState<SortKey>(appliedSort);
  const [pendingFileTypes, setPendingFileTypes] = useState<string[]>([]);
  const [pendingDateFrom, setPendingDateFrom] = useState("");
  const [pendingDateTo, setPendingDateTo] = useState("");

  // Selection mode
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [retryingIds, setRetryingIds] = useState<Set<string>>(new Set());

  // Notify layout when filter sheet opens/closes so FAB can hide
  useEffect(() => {
    setChildSheetOpen(filterOpen);
  }, [filterOpen, setChildSheetOpen]);

  // Ensure FAB is visible again when leaving this route
  useEffect(() => {
    return () => setChildSheetOpen(false);
  }, [setChildSheetOpen]);

  // Reset when loader data changes (e.g. navigation)
  useEffect(() => {
    setAllDocs(documents);
    setHasMore(initialHasMore);
    setSelectionMode(false);
    setSelectedIds(new Set());
    setConfirmDelete(false);
  }, [documents, initialHasMore]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || !accessToken) return;
    setLoadingMore(true);
    try {
      const { sort_by, sort_order } = sortKeyToApiParams(appliedSort);
      const apiDocs = await fetchDocuments(accessToken, {
        limit: PAGE_SIZE,
        offset: allDocs.length,
        ...(activeCategory !== "All" && { category: activeCategory }),
        sort_by,
        sort_order,
        ...(appliedFileTypes.length > 0 && {
          file_types: expandFileTypes(appliedFileTypes),
        }),
        ...(appliedDateFrom && { date_from: appliedDateFrom }),
        ...(appliedDateTo && { date_to: appliedDateTo }),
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
    appliedSort,
    activeCategory,
    appliedFileTypes,
    appliedDateFrom,
    appliedDateTo,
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
    setPendingDateFrom(appliedDateFrom);
    setPendingDateTo(appliedDateTo);
    setFilterOpen(true);
  }

  function applyFilters() {
    setFilterOpen(false);
    updateFilters({
      sort: pendingSort,
      fileTypes: pendingFileTypes,
      dateFrom: pendingDateFrom,
      dateTo: pendingDateTo,
    });
  }

  function resetFilters() {
    setPendingSort(DEFAULT_DOCUMENT_SORT);
    setPendingFileTypes([]);
    setPendingDateFrom("");
    setPendingDateTo("");
  }

  function handleCategoryChange(cat: string) {
    updateFilters({ category: cat });
  }

  function togglePendingFileType(ft: string) {
    setPendingFileTypes((prev) =>
      prev.includes(ft) ? prev.filter((x) => x !== ft) : [...prev, ft],
    );
  }

  // ── Selection helpers ─────────────────────────────────────────────────
  function enterSelectionMode() {
    setSelectionMode(true);
    setSelectedIds(new Set());
  }

  function exitSelectionMode() {
    setSelectionMode(false);
    setSelectedIds(new Set());
    setConfirmDelete(false);
  }

  function toggleSelection(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleBulkDelete() {
    if (!accessToken || selectedIds.size === 0) return;
    setIsDeleting(true);
    try {
      await deleteDocuments(accessToken, Array.from(selectedIds));
      // Remove deleted docs from local state
      setAllDocs((prev) => prev.filter((d) => !selectedIds.has(d.id)));
      exitSelectionMode();
    } catch {
      // keep selection mode so user can retry
    } finally {
      setIsDeleting(false);
      setConfirmDelete(false);
    }
  }

  async function handleRetry(docId: string) {
    if (!accessToken || retryingIds.has(docId)) return;
    setRetryingIds((prev) => new Set(prev).add(docId));
    try {
      await retryDocument(accessToken, docId);
      // Update local state to show processing
      setAllDocs((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, status: "PROCESSING" } : d)),
      );
    } catch {
      // keep failed state so user can retry again
    } finally {
      setRetryingIds((prev) => {
        const next = new Set(prev);
        next.delete(docId);
        return next;
      });
    }
  }

  const displayedDocs = allDocs;

  const advancedFilterCount =
    (appliedSort !== DEFAULT_DOCUMENT_SORT ? 1 : 0) +
    appliedFileTypes.length +
    (appliedDateFrom ? 1 : 0) +
    (appliedDateTo ? 1 : 0);

  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.key === appliedSort)?.label ?? "Sort";

  const hasAnyActiveFilter =
    activeCategory !== "All" || advancedFilterCount > 0;
  const allVisibleSelected =
    displayedDocs.length > 0 && selectedIds.size === displayedDocs.length;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <div className="shrink-0 border-b border-border/50 bg-bg/95 backdrop-blur-sm">
        <div className="flex h-14 lg:h-20 items-center justify-between px-6 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full">
          {selectionMode ? (
            <>
              <button
                onClick={exitSelectionMode}
                className="flex items-center gap-2"
              >
                <Icon name="x" size={20} color="#94A3B8" />
                <span className="text-[16px] font-semibold text-text-primary">
                  {selectedIds.size} selected
                </span>
              </button>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    if (allVisibleSelected) {
                      setSelectedIds(new Set());
                      return;
                    }
                    setSelectedIds(new Set(displayedDocs.map((doc) => doc.id)));
                  }}
                  className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-accent"
                >
                  {allVisibleSelected ? "Deselect All" : "Select All"}
                </button>
                <button
                  onClick={() => setConfirmDelete(true)}
                  disabled={selectedIds.size === 0 || isDeleting}
                  className="w-9 h-9 flex items-center justify-center rounded-xl bg-red-500/10 disabled:opacity-40"
                  aria-label="Delete selected"
                >
                  <Icon
                    name="trash-2"
                    size={18}
                    color={selectedIds.size > 0 ? "#EF4444" : "#94A3B8"}
                  />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col">
                <span className="text-[22px] lg:text-[26px] font-bold text-text-primary">
                  Documents
                </span>
                <span className="hidden lg:block text-[13px] text-text-secondary mt-0.5">
                  {displayedDocs.length} document
                  {displayedDocs.length !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={enterSelectionMode}
                  className="flex h-9 items-center gap-2 rounded-full border border-border bg-surface px-3 shadow-[0_0_0_1px_rgba(148,163,184,0.05)]"
                  aria-label="Select documents"
                >
                  <Icon name="check-square" size={16} color="#6366F1" />
                  <span className="text-[13px] font-medium text-text-primary">
                    Select
                  </span>
                </button>
                <button
                  onClick={openFilter}
                  className="relative flex h-9 items-center gap-2 rounded-full border border-border bg-surface px-3"
                  aria-label="Filter and sort"
                >
                  <Icon
                    name="sliders-horizontal"
                    size={16}
                    color={advancedFilterCount > 0 ? "#6366F1" : "#94A3B8"}
                  />
                  <span className="text-[13px] font-medium text-text-primary">
                    Filter
                  </span>
                  {advancedFilterCount > 0 && (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-white">
                      {advancedFilterCount}
                    </span>
                  )}
                </button>
              </div>
            </>
          )}
        </div>

        {!selectionMode && (
          <>
            <div className="flex items-center justify-between px-6 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full py-1.5 lg:hidden">
              <span className="text-[13px] text-text-secondary">
                {displayedDocs.length} document
                {displayedDocs.length !== 1 ? "s" : ""}
              </span>
              <div className="flex items-center gap-3">
                <span className="text-[13px] font-medium text-text-primary">
                  {activeSortLabel}
                </span>
                {hasAnyActiveFilter && (
                  <button
                    onClick={clearFilters}
                    className="text-[13px] font-medium text-accent"
                  >
                    Clear all
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto px-6 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full pb-3 lg:pt-3 scrollbar-hide">
              {CATEGORY_CHIPS.map((cat) => (
                <button
                  key={cat}
                  onClick={() => handleCategoryChange(cat)}
                  className={`px-4 py-2 rounded-full text-[13px] whitespace-nowrap border transition-colors ${
                    activeCategory === cat
                      ? "bg-accent text-white font-semibold border-transparent"
                      : "bg-surface text-text-secondary font-medium border-border"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {(appliedFileTypes.length > 0 ||
              appliedDateFrom ||
              appliedDateTo) && (
              <div className="flex gap-2 overflow-x-auto px-6 pb-3 scrollbar-hide">
                {appliedFileTypes.map((fileType) => (
                  <span
                    key={fileType}
                    className="flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[12px] font-medium text-accent"
                  >
                    {fileType}
                    <button
                      onClick={() =>
                        updateFilters({
                          fileTypes: appliedFileTypes.filter(
                            (currentType) => currentType !== fileType,
                          ),
                        })
                      }
                      aria-label={`Remove ${fileType} filter`}
                    >
                      <Icon name="x" size={12} color="#6366F1" />
                    </button>
                  </span>
                ))}
                {appliedDateFrom && (
                  <span className="flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[12px] font-medium text-accent">
                    From {appliedDateFrom}
                    <button
                      onClick={() => updateFilters({ dateFrom: "" })}
                      aria-label="Remove date from filter"
                    >
                      <Icon name="x" size={12} color="#6366F1" />
                    </button>
                  </span>
                )}
                {appliedDateTo && (
                  <span className="flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[12px] font-medium text-accent">
                    To {appliedDateTo}
                    <button
                      onClick={() => updateFilters({ dateTo: "" })}
                      aria-label="Remove date to filter"
                    >
                      <Icon name="x" size={12} color="#6366F1" />
                    </button>
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto pb-28 lg:pb-10"
      >
        <div className="px-6 pb-4 lg:hidden">
          <ChatPill />
        </div>
        {displayedDocs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
            <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center">
              <Icon name="file-text" size={28} color="#94A3B8" />
            </div>
            <p className="text-sm text-text-secondary">
              {hasAnyActiveFilter ? (
                "No documents match your filters."
              ) : (
                <>
                  No documents yet.
                  <br />
                  <button
                    onClick={openUpload}
                    className="text-accent font-medium underline-offset-2 hover:underline"
                  >
                    Upload your first document
                  </button>
                </>
              )}
            </p>
            {hasAnyActiveFilter && (
              <button
                onClick={clearFilters}
                className="text-[13px] font-medium text-accent"
              >
                Clear all filters
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3 lg:gap-1.5 px-6 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full py-4 lg:py-6">
            {displayedDocs.map((doc) => {
              const catStyle = getCategoryStyle(doc.category);
              const isSelected = selectedIds.has(doc.id);

              const rowContent = (
                <>
                  {selectionMode && (
                    <div
                      className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? "bg-accent border-accent"
                          : "border-border bg-transparent"
                      }`}
                    >
                      {isSelected && (
                        <Icon name="check" size={14} color="#FFFFFF" />
                      )}
                    </div>
                  )}
                  <div className="flex items-center justify-center w-10 h-12 rounded-lg bg-surface-2">
                    <Icon
                      name={catStyle.icon}
                      size={20}
                      color={catStyle.color}
                    />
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
                  {doc.status === "FAILED" && !selectionMode && (
                    <button
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handleRetry(doc.id);
                      }}
                      disabled={retryingIds.has(doc.id)}
                      className="flex items-center gap-1.5 rounded-lg bg-red-500/10 px-2.5 py-1 shrink-0 disabled:opacity-50"
                    >
                      <Icon
                        name={retryingIds.has(doc.id) ? "loader" : "rotate-cw"}
                        size={12}
                        color="#EF4444"
                      />
                      <span className="text-xs font-medium text-red-400">
                        {retryingIds.has(doc.id)
                          ? "Retrying…"
                          : "Failed · Retry"}
                      </span>
                    </button>
                  )}
                  {doc.status === "FAILED" && selectionMode && (
                    <span className="text-xs text-red-400 shrink-0">
                      Failed
                    </span>
                  )}
                  {!selectionMode && (
                    <Icon name="chevron-right" size={18} color="#94A3B8" />
                  )}
                </>
              );

              if (selectionMode) {
                return (
                  <button
                    key={doc.id}
                    onClick={() => toggleSelection(doc.id)}
                    className="flex h-18 w-full items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 text-left"
                  >
                    {rowContent}
                  </button>
                );
              }

              return (
                <Link
                  key={doc.id}
                  to={`/documents/${doc.id}`}
                  className="flex h-18 items-center gap-3 rounded-2xl bg-surface px-3.5 py-3"
                >
                  {rowContent}
                </Link>
              );
            })}

            {hasMore && <div ref={sentinelRef} className="h-1" />}

            {loadingMore && (
              <div className="flex justify-center py-2">
                <Icon name="loader" size={20} color="#6366F1" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Advanced Filter Bottom Sheet */}
      <FilterSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        pendingSort={pendingSort}
        onSortChange={setPendingSort}
        pendingFileTypes={pendingFileTypes}
        onFileTypeToggle={togglePendingFileType}
        onApply={applyFilters}
        onReset={resetFilters}
        dateRange={{
          from: pendingDateFrom,
          to: pendingDateTo,
          onFromChange: setPendingDateFrom,
          onToChange: setPendingDateTo,
        }}
      />

      {/* Delete Confirmation Bottom Sheet */}
      <BottomSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete Documents"
      >
        <div className="flex flex-col items-center gap-4 pt-2">
          <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center">
            <Icon name="trash-2" size={28} color="#EF4444" />
          </div>
          <p className="text-sm text-text-secondary text-center">
            Are you sure you want to delete{" "}
            <span className="font-semibold text-text-primary">
              {selectedIds.size}
            </span>{" "}
            document{selectedIds.size !== 1 ? "s" : ""}? This action cannot be
            undone.
          </p>
          <div className="flex gap-3 w-full mt-2">
            <button
              onClick={() => setConfirmDelete(false)}
              className="flex-1 py-3 rounded-xl border border-border text-[14px] font-semibold text-text-secondary"
            >
              Cancel
            </button>
            <button
              onClick={handleBulkDelete}
              disabled={isDeleting}
              className="flex-1 py-3 rounded-xl bg-red-500 text-[14px] font-semibold text-white disabled:opacity-50"
            >
              {isDeleting ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
