import { useState } from "react";
import { Icon } from "~/components/Icon";
import { TabBar } from "~/components/TabBar";
import { DocumentRow } from "~/components/DocumentCard";
import { documents } from "~/data/mock";

const filterChips = ["All", "Tax", "Banking", "Legal", "Medical"];

export function meta() {
  return [{ title: "Documents - DocOrganizer" }];
}

export default function Documents() {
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
          <Icon name="sliders-horizontal" size={22} color="#94A3B8" />
          <Icon name="layout-list" size={22} color="#94A3B8" />
        </div>
      </div>

      {/* Sort Row */}
      <div className="flex items-center justify-between px-6 py-1">
        <span className="text-[13px] text-text-secondary">
          {filteredDocs.length} documents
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
        {filteredDocs.map((doc) => (
          <DocumentRow key={doc.id} doc={doc} />
        ))}
      </div>

      <TabBar />
    </div>
  );
}
