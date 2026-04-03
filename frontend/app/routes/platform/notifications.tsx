import { useState } from "react";
import { Link } from "react-router";
import { Icon } from "~/components/Icon";
import { TabBar } from "~/components/TabBar";
import { notifications } from "~/data/mock";

const filters = ["All", "Processing", "Sync", "Insights"];

export function meta() {
  return [{ title: "Activity - DocOrganizer" }];
}

export default function Notifications() {
  const [activeFilter, setActiveFilter] = useState("All");

  return (
    <div className="min-h-screen bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between px-5 h-12">
        <span className="text-[22px] font-bold text-text-primary">
          Activity
        </span>
        <button className="text-[13px] font-medium text-accent">
          Mark all read
        </button>
      </div>

      {/* Processing Card */}
      <div className="px-5 pt-4">
        <div className="bg-surface rounded-2xl overflow-hidden">
          <div className="flex items-center gap-3.5 p-4">
            <div className="flex items-center justify-center w-12 h-14 rounded-lg bg-surface-2">
              <div className="flex flex-col gap-0.5 items-center">
                <Icon name="file-text" size={16} color="#6366F1" />
                <span className="text-[9px] text-accent font-medium">PDF</span>
              </div>
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-text-primary">
                Processing document...
              </p>
              <p className="text-xs text-text-secondary mt-1">
                Analyzing Bank_Statement_Feb.pdf
              </p>
              <p className="text-[11px] text-accent mt-1">75% complete</p>
            </div>
          </div>
          <div className="h-[3px] bg-surface-2">
            <div
              className="h-full bg-gradient-to-r from-accent to-accent-light rounded-full"
              style={{ width: "75%" }}
            />
          </div>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex gap-2 px-5 py-4 overflow-x-auto scrollbar-hide">
        {filters.map((filter) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(filter)}
            className={`px-4 py-2 rounded-full text-[13px] whitespace-nowrap border transition-colors ${
              activeFilter === filter
                ? "bg-accent text-white font-semibold border-transparent"
                : "bg-surface text-text-secondary font-medium border-border"
            }`}
          >
            {filter}
          </button>
        ))}
      </div>

      {/* Notification List */}
      <div className="flex flex-col px-5 pb-28">
        {notifications.map((notif, i) => (
          <div
            key={notif.id}
            className={`flex items-start gap-3 py-3.5 ${
              i < notifications.length - 1 ? "border-b border-border" : ""
            }`}
          >
            <div
              className="flex items-center justify-center w-10 h-10 rounded-full shrink-0"
              style={{ backgroundColor: notif.iconBg }}
            >
              <Icon name={notif.icon} size={18} color={notif.iconColor} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-text-primary">
                {notif.title}
              </p>
              <p className="text-xs text-text-secondary mt-1">
                {notif.description}
              </p>
              <p className="text-[11px] text-text-muted mt-1">{notif.time}</p>
            </div>
            {notif.unread && (
              <div className="w-1.5 h-1.5 rounded-full bg-accent mt-2 shrink-0" />
            )}
          </div>
        ))}
      </div>

      <TabBar />
    </div>
  );
}
