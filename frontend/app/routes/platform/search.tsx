import { Link } from "react-router";
import { Icon } from "~/components/Icon";
import { TabBar } from "~/components/TabBar";
import { recentSearches, searchSuggestions } from "~/data/mock";

export function meta() {
  return [{ title: "Search - DocOrganizer" }];
}

export default function Search() {
  return (
    <div className="min-h-screen bg-bg">
      {/* Search Bar */}
      <div className="flex items-center gap-3 h-[72px] px-5">
        <Link to="/">
          <Icon name="arrow-left" size={24} color="#F1F5F9" />
        </Link>
        <div className="flex-1 flex items-center gap-2.5 h-11 rounded-xl bg-surface px-3.5">
          <Icon name="search" size={18} color="#475569" />
          <input
            type="text"
            placeholder="Search documents..."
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
        {/* Recent Searches */}
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-text-secondary tracking-[0.5px] mb-2">
            RECENT SEARCHES
          </span>
          {recentSearches.map((search) => (
            <div
              key={search}
              className="flex items-center gap-3 h-11 px-1"
            >
              <Icon name="clock-3" size={18} color="#4A4A50" />
              <span className="flex-1 text-[15px] text-text-secondary">
                {search}
              </span>
              <Icon name="arrow-up-left" size={18} color="#4A4A50" />
            </div>
          ))}
        </div>

        {/* Try Asking */}
        <div className="flex flex-col gap-3">
          <span className="text-[11px] font-semibold text-text-secondary tracking-[0.5px]">
            TRY ASKING...
          </span>
          <div className="flex flex-col gap-2.5">
            {[0, 2, 4].map((i) => (
              <div key={i} className="flex gap-2.5">
                {searchSuggestions.slice(i, i + 2).map((suggestion) => (
                  <button
                    key={suggestion}
                    className="flex-1 text-left text-[13px] font-medium text-text-secondary bg-surface border border-border rounded-xl px-3.5 py-3"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <TabBar />
    </div>
  );
}
