import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router";
import { BackButton } from "~/components/backButton";
import { Icon } from "~/components/Icon";
import {
  searchDocuments,
  searchDocumentsStream,
  type SearchResultItem,
} from "~/services/api";
import { authService } from "~/services/auth";
import { getConfidenceMeta } from "~/utils/confidence";
import { formatDateTime } from "~/utils/date";
import type { Route } from "./+types/search";

export async function loader({ request }: Route.LoaderArgs) {
  await authService.requireAuth(request);
  return null;
}

const SUGGESTIONS = [
  "Show my tax documents from 2024",
  "Find all bank statements",
  "What's my insurance ID?",
  "Documents expiring soon",
  "Receipts over $500",
  "Recent legal documents",
];

const CATEGORY_STYLE: Record<
  string,
  { icon: string; color: string; bg: string }
> = {
  Financial: { icon: "receipt", color: "#FBBF24", bg: "#FBBF2418" },
  Tax: { icon: "receipt", color: "#FBBF24", bg: "#FBBF2418" },
  Banking: { icon: "landmark", color: "#34D399", bg: "#34D39918" },
  Legal: { icon: "scale", color: "#F87171", bg: "#F8717118" },
  Medical: { icon: "heart-pulse", color: "#60A5FA", bg: "#60A5FA18" },
  Employment: { icon: "briefcase", color: "#A78BFA", bg: "#A78BFA18" },
  Technical: { icon: "cpu", color: "#6366F1", bg: "#6366F118" },
  Educational: { icon: "graduation-cap", color: "#FB923C", bg: "#FB923C18" },
  Government: { icon: "building-2", color: "#FB923C", bg: "#FB923C18" },
  Business: { icon: "building", color: "#34D399", bg: "#34D39918" },
  Personal: { icon: "user", color: "#A78BFA", bg: "#A78BFA18" },
  Receipts: { icon: "shopping-bag", color: "#94A3B8", bg: "#94A3B818" },
  Other: { icon: "file-text", color: "#6366F1", bg: "#6366F118" },
};

function getCat(category: string) {
  return CATEGORY_STYLE[category] ?? CATEGORY_STYLE.Other;
}

/** Highlight query words within text by wrapping matches in <mark> */
function HighlightedSnippet({ text, query }: { text: string; query: string }) {
  const words = query
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return <span>{text}</span>;

  const regex = new RegExp(`(${words.join("|")})`, "gi");
  const parts = text.split(regex);

  return (
    <span>
      {parts.map((part, i) =>
        regex.test(part) ? (
          <mark
            key={i}
            className="bg-indigo-500/30 text-text-primary rounded-sm px-0.5"
          >
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </span>
  );
}

function SearchResultCard({
  item,
  query,
}: {
  item: SearchResultItem;
  query: string;
}) {
  const cat = getCat(item.category);
  const confidence = getConfidenceMeta(item.score);

  return (
    <Link
      to={`/documents/${item.document_id}`}
      className="flex flex-col gap-2.5 bg-surface rounded-2xl p-4"
    >
      {/* Header row */}
      <div className="flex items-start gap-3">
        <div
          className="flex items-center justify-center w-10 h-10 rounded-xl shrink-0"
          style={{ backgroundColor: cat.bg }}
        >
          <Icon name={cat.icon} size={18} color={cat.color} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-text-primary leading-snug line-clamp-2">
            {item.title}
          </p>
          {item.created_at && (
            <span className="text-xs text-text-muted mt-0.5 block">
              {formatDateTime(item.created_at)}
            </span>
          )}
        </div>
        {confidence && (
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span className="text-[9px] font-semibold tracking-[0.45px] text-text-muted">
              CONFIDENCE
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${confidence.badgeClass}`}
            >
              {confidence.label} {confidence.pct}%
            </span>
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
              <span
                className={`block h-full rounded-full ${confidence.barClass}`}
                style={{ width: `${confidence.pct}%` }}
              />
            </span>
          </div>
        )}
      </div>

      {/* Snippet */}
      {item.snippet && (
        <p className="text-[13px] leading-relaxed text-text-secondary line-clamp-3">
          <HighlightedSnippet text={item.snippet} query={query} />
        </p>
      )}

      {/* Chips */}
      <div className="flex flex-wrap gap-1.5">
        <span
          className="text-[11px] font-medium rounded-full px-2.5 py-0.5"
          style={{ color: cat.color, backgroundColor: cat.bg }}
        >
          {item.category}
        </span>
        {item.tags.slice(0, 3).map((tag) => (
          <span
            key={tag}
            className="text-[11px] font-medium text-text-muted bg-surface-2 rounded-full px-2.5 py-0.5"
          >
            {tag}
          </span>
        ))}
      </div>
    </Link>
  );
}

const SEARCH_CACHE_KEY = "searchCache:v2";

function getCachedResults(q: string): SearchResultItem[] | null {
  try {
    const raw = sessionStorage.getItem(SEARCH_CACHE_KEY);
    if (!raw) return null;
    const cache = JSON.parse(raw);
    if (cache.query === q) return cache.results;
  } catch {}
  return null;
}

function setCachedResults(q: string, results: SearchResultItem[]) {
  try {
    sessionStorage.setItem(
      SEARCH_CACHE_KEY,
      JSON.stringify({ query: q, results }),
    );
  } catch {}
}

function getRecentSearches(): string[] {
  try {
    return JSON.parse(localStorage.getItem("recentSearches") || "[]");
  } catch {
    return [];
  }
}

function saveRecentSearch(q: string) {
  const recent = getRecentSearches().filter((s) => s !== q);
  recent.unshift(q);
  localStorage.setItem("recentSearches", JSON.stringify(recent.slice(0, 5)));
}

export function meta() {
  return [
    { title: "Search - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

function SkeletonCard() {
  return (
    <div className="flex flex-col gap-2.5 bg-surface rounded-2xl p-4 animate-pulse">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-surface-2" />
        <div className="flex-1 min-w-0 space-y-2">
          <div className="h-4 bg-surface-2 rounded-md w-3/4" />
          <div className="h-3 bg-surface-2 rounded-md w-1/3" />
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="h-3 bg-surface-2 rounded-md w-full" />
        <div className="h-3 bg-surface-2 rounded-md w-5/6" />
      </div>
      <div className="flex gap-1.5">
        <div className="h-5 bg-surface-2 rounded-full w-16" />
        <div className="h-5 bg-surface-2 rounded-full w-12" />
      </div>
    </div>
  );
}

export default function Search() {
  const { accessToken } = useOutletContext<{ accessToken: string | null }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [streamPhase, setStreamPhase] = useState<"idle" | "content" | "done">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const abortRef = useRef<AbortController | null>(null);

  // On mount: restore cached results if we have a query in the URL
  useEffect(() => {
    setRecentSearches(getRecentSearches());

    if (initialQuery) {
      const cached = getCachedResults(initialQuery);
      if (cached) {
        setResults(cached);
        setSearched(true);
      } else if (accessToken) {
        doSearch(initialQuery);
      }
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      abortRef.current?.abort();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const doSearchFallback = useCallback(
    async (trimmed: string) => {
      if (!accessToken) throw new Error("Not signed in");
      const res = await searchDocuments(accessToken, trimmed);
      setResults(res.results);
      setCachedResults(trimmed, res.results);
      saveRecentSearch(trimmed);
      setRecentSearches(getRecentSearches());
      setStreamPhase("done");
    },
    [accessToken],
  );

  const doSearch = useCallback(
    async (q: string) => {
      if (!q.trim() || !accessToken) {
        setResults([]);
        setSearched(false);
        setStreamPhase("idle");
        return;
      }
      const trimmed = q.trim();

      // Cancel any in-flight stream
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setSearchParams({ q: trimmed }, { replace: true });
      setLoading(true);
      setSearched(true);
      setError(null);
      setStreamPhase("idle");

      try {
        let gotFinal = false;
        for await (const phase of searchDocumentsStream(
          accessToken,
          trimmed,
          20,
          undefined,
          controller.signal,
        )) {
          if (controller.signal.aborted) break;

          if (phase.phase === "content" && phase.results?.length) {
            setResults(phase.results);
            setStreamPhase("content");
            setLoading(false);
          } else if (phase.phase === "final" && phase.results) {
            setResults(phase.results);
            setCachedResults(trimmed, phase.results);
            saveRecentSearch(trimmed);
            setRecentSearches(getRecentSearches());
            setStreamPhase("done");
            setLoading(false);
            gotFinal = true;
          } else if (phase.phase === "error") {
            throw new Error(phase.detail || "Stream error");
          }
        }
        if (!gotFinal && !controller.signal.aborted) {
          await doSearchFallback(trimmed);
        }
      } catch (err) {
        // If a newer search replaced us, bail out silently
        if (abortRef.current !== controller) return;
        // Stream failed — fallback to regular POST /search
        try {
          await doSearchFallback(trimmed);
        } catch (fallbackErr) {
          setResults([]);
          setError(
            fallbackErr instanceof Error && fallbackErr.message
              ? fallbackErr.message
              : "Something went wrong. Please try again.",
          );
          setStreamPhase("idle");
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, setSearchParams, doSearchFallback],
  );

  const handleInputChange = (value: string) => {
    setQuery(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!value.trim()) {
      abortRef.current?.abort();
      abortRef.current = null;
      setResults([]);
      setSearched(false);
      setError(null);
      setStreamPhase("idle");
      setSearchParams({}, { replace: true });
      return;
    }
    timerRef.current = setTimeout(() => doSearch(value), 500);
  };

  const handleSuggestionClick = (suggestion: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setQuery(suggestion);
    doSearch(suggestion);
  };

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-bg">
      <div className="shrink-0 bg-bg/95 backdrop-blur-sm">
        <div className="flex items-center gap-3 h-18 lg:h-20 px-5 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full">
          <BackButton />
          <div className="flex-1 flex items-center gap-2.5 h-11 lg:h-12 rounded-xl bg-surface px-3.5 border border-border">
            <Icon name="search" size={18} color="#475569" />
            <input
              type="text"
              placeholder="Ask anything..."
              value={query}
              onChange={(e) => handleInputChange(e.target.value)}
              className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
              autoFocus
            />
            {query && (
              <button
                onClick={() => handleInputChange("")}
                className="flex items-center justify-center w-5 h-5 rounded-full bg-text-muted/20 shrink-0 transition-opacity hover:opacity-80 active:scale-95"
                aria-label="Clear search"
              >
                <Icon name="x" size={12} color="#94A3B8" />
              </button>
            )}
            <span className="flex items-center gap-1 text-[10px] font-medium text-indigo-400 bg-indigo-500/10 rounded-full px-2 py-0.5">
              <Icon name="sparkles" size={12} color="#6366F1" />
              AI
            </span>
          </div>
        </div>
        <div className="h-px bg-border" />
      </div>

      <div className="touch-scroll min-h-0 flex-1 overflow-y-auto overscroll-y-contain scrollbar-hide">
        <div className="flex flex-col gap-7 p-5 lg:px-10 lg:py-8 lg:max-w-7xl lg:mx-auto lg:w-full pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-10">
          {searched && (
            <div className="flex flex-col gap-3">
              {/* Status header */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-text-secondary tracking-[0.5px]">
                  {loading
                    ? "SEARCHING..."
                    : streamPhase === "content"
                      ? "REFINING RESULTS..."
                      : `${results.length} RESULT${results.length !== 1 ? "S" : ""}`}
                </span>
                {(loading || streamPhase === "content") && (
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-indigo-400 bg-indigo-500/10 rounded-full px-2.5 py-0.5 animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                    {loading ? "Searching" : "Refining"}
                  </span>
                )}
              </div>

              {/* Skeleton cards while loading */}
              {loading && results.length === 0 && (
                <div className="flex flex-col gap-3">
                  <SkeletonCard />
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              )}

              {/* Error state */}
              {error && !loading && (
                <div className="flex flex-col items-center gap-3 py-6">
                  <div className="flex items-center justify-center w-12 h-12 rounded-full bg-red-500/10">
                    <Icon name="alert-triangle" size={24} color="#F87171" />
                  </div>
                  <p className="text-sm text-text-secondary text-center">
                    {error}
                  </p>
                  <button
                    onClick={() => doSearch(query)}
                    className="flex items-center gap-2 text-sm font-medium text-indigo-400 bg-indigo-500/10 rounded-xl px-4 py-2"
                  >
                    <Icon name="refresh-cw" size={14} color="#818CF8" />
                    Try again
                  </button>
                </div>
              )}

              {/* Empty state */}
              {results.length === 0 && !loading && !error && (
                <p className="text-sm text-text-secondary py-4 text-center">
                  No documents found for &ldquo;{query}&rdquo;
                </p>
              )}

              {/* Results */}
              {results.map((item) => (
                <SearchResultCard
                  key={item.document_id}
                  item={item}
                  query={query}
                />
              ))}
            </div>
          )}

          {!searched && (
            <div className="flex flex-col gap-7 lg:grid lg:grid-cols-2 lg:gap-10">
              {recentSearches.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-text-secondary tracking-[0.5px] mb-2">
                    RECENT SEARCHES
                  </span>
                  {recentSearches.map((search) => (
                    <button
                      key={search}
                      onClick={() => handleSuggestionClick(search)}
                      className="flex items-center gap-3 h-11 px-1 text-left hover:text-text-primary"
                    >
                      <Icon name="clock-3" size={18} color="#4A4A50" />
                      <span className="flex-1 text-[15px] text-text-secondary">
                        {search}
                      </span>
                      <Icon name="arrow-up-left" size={18} color="#4A4A50" />
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-3">
                <span className="text-[11px] font-semibold text-text-secondary tracking-[0.5px]">
                  TRY ASKING...
                </span>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => handleSuggestionClick(suggestion)}
                      className="flex items-center gap-2 text-left text-[13px] font-medium text-text-secondary bg-surface border border-border rounded-xl px-3.5 py-3 hover:border-accent/40 hover:text-text-primary transition-colors"
                    >
                      <Icon name="sparkles" size={14} color="#A78BFA" />
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
