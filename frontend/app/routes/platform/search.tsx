import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import { TabBar } from "~/components/TabBar";
import { DocumentCard, type DocCardItem } from "~/components/DocumentCard";
import { fetchDocuments } from "~/services/api";

const SUGGESTIONS = [
  "Show my tax documents from 2024",
  "Find all bank statements",
  "What's my insurance ID?",
  "Documents expiring soon",
  "Receipts over $500",
  "Recent legal documents",
];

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
  return [{ title: "Search - DocOrganizer" }];
}

export default function Search() {
  const { accessToken } = useOutletContext<{ accessToken: string }>();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DocCardItem[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    setRecentSearches(getRecentSearches());
  }, []);

  const doSearch = useCallback(
    async (q: string) => {
      if (!q.trim() || !accessToken) {
        setResults([]);
        setSearched(false);
        return;
      }
      setLoading(true);
      setSearched(true);
      try {
        const docs = await fetchDocuments(accessToken, { search: q.trim() });
        setResults(
          docs.map((d) => ({
            id: d.id,
            title: d.title,
            category: d.category,
            fileType: d.file_type,
            fileSize: d.file_size,
            source: d.source,
            status: d.status,
            createdAt: d.created_at ?? undefined,
          })),
        );
        saveRecentSearch(q.trim());
        setRecentSearches(getRecentSearches());
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    },
    [accessToken],
  );

  const handleInputChange = (value: string) => {
    setQuery(value);
    clearTimeout(timerRef.current);
    if (!value.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }
    timerRef.current = setTimeout(() => doSearch(value), 300);
  };

  const handleSuggestionClick = (suggestion: string) => {
    setQuery(suggestion);
    doSearch(suggestion);
  };

  return (
    <div className="min-h-screen bg-bg">
      {/* Search Bar */}
      <div className="flex items-center gap-3 h-[72px] px-5">
        <Link to="/dashboard">
          <Icon name="arrow-left" size={24} color="#F1F5F9" />
        </Link>
        <div className="flex-1 flex items-center gap-2.5 h-11 rounded-xl bg-surface px-3.5">
          <Icon name="search" size={18} color="#475569" />
          <input
            type="text"
            placeholder="Search documents..."
            value={query}
            onChange={(e) => handleInputChange(e.target.value)}
            className="flex-1 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
            autoFocus
          />
          <Icon name="sparkles" size={18} color="#6366F1" />
        </div>
      </div>

      {/* Separator */}
      <div className="h-px bg-border" />

      {/* Content */}
      <div className="flex flex-col gap-7 p-5 pb-28">
        {/* Search Results */}
        {searched && (
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-semibold text-text-secondary tracking-[0.5px]">
              {loading
                ? "SEARCHING..."
                : `${results.length} RESULT${results.length !== 1 ? "S" : ""}`}
            </span>
            {results.length === 0 && !loading && (
              <p className="text-sm text-text-secondary py-4 text-center">
                No documents found for "{query}"
              </p>
            )}
            {results.map((doc) => (
              <DocumentCard key={doc.id} doc={doc} />
            ))}
          </div>
        )}

        {/* Recent Searches (only when not searched) */}
        {!searched && recentSearches.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-text-secondary tracking-[0.5px] mb-2">
              RECENT SEARCHES
            </span>
            {recentSearches.map((search) => (
              <button
                key={search}
                onClick={() => handleSuggestionClick(search)}
                className="flex items-center gap-3 h-11 px-1 text-left"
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

        {/* Try Asking (only when not searched) */}
        {!searched && (
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-semibold text-text-secondary tracking-[0.5px]">
              TRY ASKING...
            </span>
            <div className="flex flex-col gap-2.5">
              {[0, 2, 4].map((i) => (
                <div key={i} className="flex gap-2.5">
                  {SUGGESTIONS.slice(i, i + 2).map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => handleSuggestionClick(suggestion)}
                      className="flex-1 text-left text-[13px] font-medium text-text-secondary bg-surface border border-border rounded-xl px-3.5 py-3"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <TabBar />
    </div>
  );
}
