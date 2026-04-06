import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import { BottomSheet } from "~/components/BottomSheet";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import { fetchDocuments } from "~/services/api";
import type { ApiDocument } from "~/services/api";
import type { Route } from "./+types/documents";

const PAGE_SIZE = 20;

const CATEGORIES = [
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

const FILE_TYPES = ["PDF", "DOC", "DOCX", "Image", "XLS", "XLSX", "Other"];

const MS_PER_DAY = 86400000;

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
  const sentinelRef = useRef<HTMLDivElement>(null);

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
          ...(fileTypes.length > 0 && { file_types: fileTypes }),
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
        ...(appliedFileTypes.length > 0 && { file_types: appliedFileTypes }),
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

  // IntersectionObserver for infinite scroll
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
    refetchWithFilters(cat, appliedSort, appliedFileTypes, appliedDateFrom, appliedDateTo);
  }

  function togglePendingFileType(ft: string) {
    setPendingFileTypes((prev) =>
      prev.includes(ft) ? prev.filter((x) => x !== ft) : [...prev, ft],
    );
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
      docs = docs.filter((d) => appliedFileTypes.includes(d.fileType));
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

    // Sort
    docs.sort((a, b) => {
      switch (appliedSort) {
        case "date-desc": return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case "date-asc":  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case "title-asc": return a.title.localeCompare(b.title);
        case "title-desc": return b.title.localeCompare(a.title);
        case "size-desc": return b.fileSize - a.fileSize;
        case "size-asc":  return a.fileSize - b.fileSize;
        default: return 0;
      }
    });
    return docs;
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

  return (
    <div className="min-h-screen bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between h-[52px] px-6">
        <span className="text-[22px] font-bold text-text-primary">
          Documents
        </span>
        <div className="flex items-center gap-3">
          {/* Advanced filter button */}
          <button
            onClick={openFilter}
            className="relative w-9 h-9 flex items-center justify-center rounded-xl bg-surface"
            aria-label="Filter and sort"
          >
            <Icon name="sliders-horizontal" size={20} color={advancedFilterCount > 0 ? "#6366F1" : "#94A3B8"} />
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
        {CATEGORIES.map((cat) => (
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
                onClick={() =>
                  setAppliedFileTypes((prev) => prev.filter((x) => x !== ft))
                }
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
                onClick={() => setAppliedDateFrom("")}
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
                onClick={() => setAppliedDateTo("")}
                aria-label="Remove date to filter"
              >
                <Icon name="x" size={12} color="#6366F1" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Document List */}
      <div className="flex flex-col gap-0.5 px-6 pb-28">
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
          displayedDocs.map((doc) => {
            const catStyle = getCategoryStyle(doc.category);
            return (
              <Link
                key={doc.id}
                to={`/documents/${doc.id}`}
                className="flex items-center gap-3 bg-surface rounded-2xl px-3.5 py-3 h-[72px]"
              >
                <div className="flex items-center justify-center w-10 h-12 rounded-lg bg-surface-2">
                  <Icon name={catStyle.icon} size={20} color={catStyle.color} />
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

        {/* Infinite scroll sentinel */}
        {hasMore && (
          <div ref={sentinelRef} className="flex justify-center py-4">
            {loadingMore && <Icon name="loader" size={20} color="#6366F1" />}
          </div>
        )}
      </div>

      {/* Advanced Filter Bottom Sheet */}
      <BottomSheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filter & Sort">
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

        {/* Date Uploaded Range */}
        <div className="mb-5">
          <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">
            Date Uploaded
          </p>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-[11px] text-text-secondary mb-1 block">
                From
              </label>
              <input
                type="date"
                value={pendingDateFrom}
                onChange={(e) => setPendingDateFrom(e.target.value)}
                className="w-full bg-surface border border-border rounded-xl px-3 py-2.5 text-[13px] text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
            <div className="flex-1">
              <label className="text-[11px] text-text-secondary mb-1 block">
                To
              </label>
              <input
                type="date"
                value={pendingDateTo}
                onChange={(e) => setPendingDateTo(e.target.value)}
                className="w-full bg-surface border border-border rounded-xl px-3 py-2.5 text-[13px] text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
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
