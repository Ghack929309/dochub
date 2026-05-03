import { useState } from "react";
import { Link } from "react-router";
import { Icon } from "~/components/Icon";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/notifications";
import { authService } from "~/services/auth";

const filters = ["All", "Processing", "Completed", "Failed"];

export function meta() {
  return [{ title: "Activity - DocOrganizer" }];
}

function timeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await authService.requireAuth(request);
  const jobs = await prisma.ingestionJob.findMany({
    where: {
      document: { userId: user.id },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      status: true,
      startedAt: true,
      completedAt: true,
      error: true,
      createdAt: true,
      document: {
        select: {
          id: true,
          title: true,
          filename: true,
          fileType: true,
        },
      },
    },
  });

  return {
    jobs: jobs.map((j) => ({
      id: j.id,
      status: j.status,
      startedAt: (j.startedAt ?? j.createdAt).toISOString(),
      completedAt: j.completedAt?.toISOString() ?? null,
      error: j.error,
      docId: j.document.id,
      docTitle: j.document.title,
      docFilename: j.document.filename,
      docFileType: j.document.fileType,
    })),
  };
}

export default function Notifications({ loaderData }: Route.ComponentProps) {
  const { jobs } = loaderData;
  const [activeFilter, setActiveFilter] = useState("All");

  const activeJobs = jobs.filter(
    (j) => j.status === "QUEUED" || j.status === "PROCESSING",
  );

  const filteredJobs = (() => {
    if (activeFilter === "All") return jobs;
    if (activeFilter === "Processing")
      return jobs.filter(
        (j) => j.status === "QUEUED" || j.status === "PROCESSING",
      );
    if (activeFilter === "Completed")
      return jobs.filter((j) => j.status === "COMPLETED");
    if (activeFilter === "Failed")
      return jobs.filter((j) => j.status === "FAILED");
    return jobs;
  })();

  return (
    <div className="min-h-screen lg:min-h-0 lg:h-dvh lg:overflow-y-auto bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between px-5 lg:px-10 h-12 lg:h-20 lg:max-w-7xl lg:mx-auto lg:w-full lg:border-b lg:border-border/50">
        <span className="text-[22px] lg:text-[26px] font-bold text-text-primary">
          Notifications
        </span>
        <button className="text-sm font-medium text-accent hover:underline">
          Mark all read
        </button>
      </div>

      {/* Active Processing Card */}
      {activeJobs.length > 0 && (
        <div className="px-5 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full pt-4 lg:pt-6">
          <div className="bg-surface rounded-2xl overflow-hidden">
            <div className="flex items-center gap-3.5 p-4">
              <div className="flex items-center justify-center w-12 h-14 rounded-lg bg-surface-2">
                <div className="flex flex-col gap-0.5 items-center">
                  <Icon name="file-text" size={16} color="#6366F1" />
                  <span className="text-[9px] text-accent font-medium">
                    {activeJobs[0].docFileType}
                  </span>
                </div>
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-text-primary">
                  Processing document...
                </p>
                <p className="text-xs text-text-secondary mt-1">
                  Analyzing{" "}
                  {activeJobs[0].docFilename ?? activeJobs[0].docTitle}
                </p>
                <p className="text-[11px] text-accent mt-1">
                  {activeJobs[0].status === "QUEUED" ? "Queued" : "Processing"}
                  {activeJobs.length > 1 && ` (+${activeJobs.length - 1} more)`}
                </p>
              </div>
            </div>
            <div className="h-[3px] bg-surface-2">
              <div
                className="h-full bg-gradient-to-r from-accent to-accent-light rounded-full animate-pulse"
                style={{
                  width: activeJobs[0].status === "QUEUED" ? "20%" : "60%",
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Filter Chips */}
      <div className="flex gap-2 px-5 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full py-4 overflow-x-auto scrollbar-hide">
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

      {/* Job List */}
      <div className="flex flex-col px-5 lg:px-10 lg:max-w-7xl lg:mx-auto lg:w-full pb-28 lg:pb-10">
        {filteredJobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Icon name="activity" size={28} color="#94A3B8" />
            <p className="text-sm text-text-secondary">No activity yet</p>
          </div>
        ) : (
          filteredJobs.map((job, i) => {
            const iconMap: Record<
              string,
              { name: string; bg: string; color: string }
            > = {
              COMPLETED: {
                name: "check-circle",
                bg: "#34D39915",
                color: "#34D399",
              },
              FAILED: {
                name: "alert-triangle",
                bg: "#F8717115",
                color: "#F87171",
              },
              QUEUED: { name: "clock-3", bg: "#6366F115", color: "#6366F1" },
              PROCESSING: { name: "loader", bg: "#FBBF2415", color: "#FBBF24" },
            };
            const ic = iconMap[job.status] ?? iconMap.QUEUED;

            const titleMap: Record<string, string> = {
              COMPLETED: "Document processed",
              FAILED: "Processing failed",
              QUEUED: "Queued for processing",
              PROCESSING: "Processing document",
            };

            return (
              <Link
                key={job.id}
                to={`/documents/${job.docId}`}
                className={`flex items-start gap-3 py-3.5 ${
                  i < filteredJobs.length - 1 ? "border-b border-border" : ""
                }`}
              >
                <div
                  className="flex items-center justify-center w-10 h-10 rounded-full shrink-0"
                  style={{ backgroundColor: ic.bg }}
                >
                  <Icon name={ic.name} size={18} color={ic.color} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-text-primary">
                    {titleMap[job.status]}
                  </p>
                  <p className="text-xs text-text-secondary mt-1 truncate">
                    {job.docTitle}
                    {job.error && ` — ${job.error}`}
                  </p>
                  <p className="text-[11px] text-text-muted mt-1">
                    {timeAgo(new Date(job.startedAt))}
                  </p>
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
