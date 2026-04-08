import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  type CSSProperties,
} from "react";
import { Link, useOutletContext } from "react-router";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { Icon } from "~/components/Icon";
import { BottomSheet } from "~/components/BottomSheet";
import { FilterSheet } from "~/components/FilterSheet";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import { fetchDocuments, deleteDocuments, retryDocument } from "~/services/api";
import type { ApiDocument } from "~/services/api";
import {
  type SortKey,
  SORT_OPTIONS,
  getCategoryStyle,
  expandFileTypes,
  matchesFileType,
  sortKeyToApiParams,
  sortDocs,
  formatFileSize,
  formatDate,
} from "~/utils/document-filters";
import type { Route } from "./+types/documents";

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

export function meta() {
  return [{ title: "Documents - DocOrganizer" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { documents: [], hasMore: false };

  const docs = await prisma.document.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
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

  const [allDocs, setAllDocs] = useState(documents);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const parentOffsetRef = useRef(0);

  // Category chip filter
  const [activeCategory, setActiveCategory] = useState("All");

  // Advanced filter sheet state
  const [filterOpen, setFilterOpen] = useState(false);

  // Applied filters
  const [appliedSort, setAppliedSort] = useState<SortKey>("date-desc");
  const [appliedFileTypes, setAppliedFileTypes] = useState<string[]>([]);
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [appliedDateTo, setAppliedDateTo] = useState("");

  // Pending filters (inside sheet before Apply)
  const [pendingSort, setPendingSort] = useState<SortKey>("date-desc");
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
  }, [documents, initialHasMore]);

  // Re-fetch from the backend with the given filter params (resets pagination)
  const refetchWithFilters = useCallback(
    async (
      cat: string,
      sort: SortKey,
      fileTypes: string[],
      dateFrom: string,
      dateTo: string,
    ) => {
      setLoadingMore(true);
      if (!accessToken) {
        setLoadingMore(false);
        return;
      }
      try {
        const { sort_by, sort_order } = sortKeyToApiParams(sort);
        const docs = await fetchDocuments(accessToken, {
          limit: PAGE_SIZE,
          offset: 0,
          ...(cat !== "All" && { category: cat }),
          sort_by,
          sort_order,
          ...(fileTypes.length > 0 && {
            file_types: expandFileTypes(fileTypes),
          }),
          ...(dateFrom && { date_from: dateFrom }),
          ...(dateTo && { date_to: dateTo }),
        });
        setAllDocs(docs.map(normalizeDoc));
        setHasMore(docs.length >= PAGE_SIZE);
      } catch {
        setHasMore(false);
      } finally {
        setLoadingMore(false);
      }
    },
    [accessToken],
  );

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

  function openFilter() {
    setPendingSort(appliedSort);
    setPendingFileTypes(appliedFileTypes);
    setPendingDateFrom(appliedDateFrom);
    setPendingDateTo(appliedDateTo);
    setFilterOpen(true);
  }

  function applyFilters() {
    setAppliedSort(pendingSort);
    setAppliedFileTypes(pendingFileTypes);
    setAppliedDateFrom(pendingDateFrom);
    setAppliedDateTo(pendingDateTo);
    setFilterOpen(false);
    refetchWithFilters(
      activeCategory,
      pendingSort,
      pendingFileTypes,
      pendingDateFrom,
      pendingDateTo,
    );
  }

  function resetFilters() {
    setPendingSort("date-desc");
    setPendingFileTypes([]);
    setPendingDateFrom("");
    setPendingDateTo("");
  }

  function handleCategoryChange(cat: string) {
    setActiveCategory(cat);
    refetchWithFilters(
      cat,
      appliedSort,
      appliedFileTypes,
      appliedDateFrom,
      appliedDateTo,
    );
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

  // Derive displayed docs by applying all filters
  const displayedDocs = (() => {
    let docs = [...allDocs];

    // Category chip filter
    if (activeCategory !== "All") {
      docs = docs.filter((d) => d.category === activeCategory);
    }

    // File type filter
    if (appliedFileTypes.length > 0) {
      docs = docs.filter((d) => matchesFileType(d.fileType, appliedFileTypes));
    }

    // Date range filter (upload date)
    if (appliedDateFrom) {
      const from = new Date(appliedDateFrom).getTime();
      docs = docs.filter((d) => new Date(d.createdAt).getTime() >= from);
    }
    if (appliedDateTo) {
      const to = new Date(appliedDateTo).getTime() + MS_PER_DAY; // inclusive end of day
      docs = docs.filter((d) => new Date(d.createdAt).getTime() <= to);
    }

    return sortDocs(docs, appliedSort);
  })();

  const advancedFilterCount =
    (appliedSort !== "date-desc" ? 1 : 0) +
    appliedFileTypes.length +
    (appliedDateFrom ? 1 : 0) +
    (appliedDateTo ? 1 : 0);

  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.key === appliedSort)?.label ?? "Sort";

  const hasAnyActiveFilter =
    activeCategory !== "All" || advancedFilterCount > 0;

  // Virtualizer — measures list offset then virtualizes document rows
  useLayoutEffect(() => {
    parentOffsetRef.current = listRef.current?.offsetTop ?? 0;
  });

  const virtualizer = useWindowVirtualizer({
    count: displayedDocs.length,
    estimateSize: () => 74, // 72px row + 2px gap
    overscan: 5,
    scrollMargin: parentOffsetRef.current,
  });

  const virtualItems = virtualizer.getVirtualItems();

  // Trigger infinite scroll when last virtual item reaches end of list
  useEffect(() => {
    const lastItem = virtualItems[virtualItems.length - 1];
    if (!lastItem) return;
    if (lastItem.index >= displayedDocs.length - 1 && hasMore && !loadingMore) {
      loadMore();
    }
  }, [virtualItems, displayedDocs.length, hasMore, loadingMore, loadMore]);

  return (
    <div className="min-h-screen bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between h-13 px-6">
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
              {/* Select all / deselect all */}
              <button
                onClick={() => {
                  if (selectedIds.size === displayedDocs.length) {
                    setSelectedIds(new Set());
                  } else {
                    setSelectedIds(new Set(displayedDocs.map((d) => d.id)));
                  }
                }}
                className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-accent"
              >
                {selectedIds.size === displayedDocs.length
                  ? "Deselect All"
                  : "Select All"}
              </button>
              {/* Delete button */}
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
            <span className="text-[22px] font-bold text-text-primary">
              Documents
            </span>
            <div className="flex items-center gap-3">
              {/* Select mode toggle */}
              <button
                onClick={enterSelectionMode}
                className="w-9 h-9 flex items-center justify-center rounded-xl bg-surface"
                aria-label="Select documents"
              >
                <Icon name="check-square" size={20} color="#94A3B8" />
              </button>
              {/* Advanced filter button */}
              <button
                onClick={openFilter}
                className="relative w-9 h-9 flex items-center justify-center rounded-xl bg-surface"
                aria-label="Filter and sort"
              >
                <Icon
                  name="sliders-horizontal"
                  size={20}
                  color={advancedFilterCount > 0 ? "#6366F1" : "#94A3B8"}
                />
                {advancedFilterCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-accent flex items-center justify-center text-[10px] font-bold text-white leading-none">
                    {advancedFilterCount}
                  </span>
                )}
              </button>
              <button onClick={openUpload} aria-label="Upload document">
                <Icon name="plus" size={22} color="#6366F1" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Sort + count Row */}
      <div className="flex items-center justify-between px-6 py-1">
        <span className="text-[13px] text-text-secondary">
          {displayedDocs.length} document{displayedDocs.length !== 1 ? "s" : ""}
        </span>
        <button
          onClick={openFilter}
          className="flex items-center gap-1.5"
          aria-label="Sort documents"
        >
          <Icon name="arrow-up-down" size={14} color="#94A3B8" />
          <span className="text-[13px] font-medium text-text-primary">
            {activeSortLabel}
          </span>
          <Icon name="chevron-down" size={14} color="#94A3B8" />
        </button>
      </div>

      {/* Category Filter Chips */}
      <div className="flex gap-2 px-6 py-3 overflow-x-auto scrollbar-hide">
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

      {/* Active filter pills (date range / file types) */}
      {(appliedFileTypes.length > 0 || appliedDateFrom || appliedDateTo) && (
        <div className="flex gap-2 px-6 pb-2 overflow-x-auto scrollbar-hide">
          {appliedFileTypes.map((ft) => (
            <span
              key={ft}
              className="flex items-center gap-1.5 px-3 py-1 bg-accent/10 rounded-full text-[12px] font-medium text-accent border border-accent/30"
            >
              {ft}
              <button
                onClick={() => {
                  const next = appliedFileTypes.filter((x) => x !== ft);
                  setAppliedFileTypes(next);
                  refetchWithFilters(
                    activeCategory,
                    appliedSort,
                    next,
                    appliedDateFrom,
                    appliedDateTo,
                  );
                }}
                aria-label={`Remove ${ft} filter`}
              >
                <Icon name="x" size={12} color="#6366F1" />
              </button>
            </span>
          ))}
          {appliedDateFrom && (
            <span className="flex items-center gap-1.5 px-3 py-1 bg-accent/10 rounded-full text-[12px] font-medium text-accent border border-accent/30">
              From {appliedDateFrom}
              <button
                onClick={() => {
                  setAppliedDateFrom("");
                  refetchWithFilters(
                    activeCategory,
                    appliedSort,
                    appliedFileTypes,
                    "",
                    appliedDateTo,
                  );
                }}
                aria-label="Remove date from filter"
              >
                <Icon name="x" size={12} color="#6366F1" />
              </button>
            </span>
          )}
          {appliedDateTo && (
            <span className="flex items-center gap-1.5 px-3 py-1 bg-accent/10 rounded-full text-[12px] font-medium text-accent border border-accent/30">
              To {appliedDateTo}
              <button
                onClick={() => {
                  setAppliedDateTo("");
                  refetchWithFilters(
                    activeCategory,
                    appliedSort,
                    appliedFileTypes,
                    appliedDateFrom,
                    "",
                  );
                }}
                aria-label="Remove date to filter"
              >
                <Icon name="x" size={12} color="#6366F1" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Document List */}
      <div className="pb-28">
        {displayedDocs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center">
              <Icon name="file-text" size={28} color="#94A3B8" />
            </div>
            <p className="text-sm text-text-secondary text-center">
              {allDocs.length === 0 ? (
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
              ) : (
                "No documents match your filters."
              )}
            </p>
            {hasAnyActiveFilter && allDocs.length > 0 && (
              <button
                onClick={() => {
                  setActiveCategory("All");
                  setAppliedSort("date-desc");
                  setAppliedFileTypes([]);
                  setAppliedDateFrom("");
                  setAppliedDateTo("");
                  refetchWithFilters("All", "date-desc", [], "", "");
                }}
                className="text-[13px] font-medium text-accent"
              >
                Clear all filters
              </button>
            )}
          </div>
        ) : (
          <div
            ref={listRef}
            className="relative"
            style={{ height: virtualizer.getTotalSize() }}
          >
            {virtualItems.map((vItem) => {
              const doc = displayedDocs[vItem.index];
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
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleRetry(doc.id);
                      }}
                      disabled={retryingIds.has(doc.id)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 shrink-0 disabled:opacity-50"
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

              const itemStyle: CSSProperties = {
                position: "absolute",
                top: 0,
                left: "1.5rem",
                right: "1.5rem",
                height: 72,
                transform: `translateY(${vItem.start - virtualizer.options.scrollMargin}px)`,
              };

              if (selectionMode) {
                return (
                  <div key={vItem.key} style={itemStyle}>
                    <button
                      onClick={() => toggleSelection(doc.id)}
                      className="flex items-center gap-3 bg-surface rounded-2xl px-3.5 py-3 h-18 w-full text-left"
                    >
                      {rowContent}
                    </button>
                  </div>
                );
              }

              return (
                <div key={vItem.key} style={itemStyle}>
                  <Link
                    to={`/documents/${doc.id}`}
                    className="flex items-center gap-3 bg-surface rounded-2xl px-3.5 py-3 h-18"
                  >
                    {rowContent}
                  </Link>
                </div>
              );
            })}
          </div>
        )}

        {loadingMore && (
          <div className="flex justify-center py-4">
            <Icon name="loader" size={20} color="#6366F1" />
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
