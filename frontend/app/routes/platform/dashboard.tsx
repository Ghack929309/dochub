import { Link, redirect, useOutletContext } from "react-router";
import { Icon } from "~/components/Icon";
import { DocumentCard } from "~/components/DocumentCard";
import { CategoryCard } from "~/components/CategoryCard";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/dashboard";

export function meta() {
  return [{ title: "Dashboard - DocOrganizer" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw redirect("/auth/login", { headers });
  }

  const [docs, allDocs] = await Promise.all([
    prisma.document.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 3,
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
    prisma.document.findMany({
      where: { userId: user.id },
      select: { category: true, source: true },
    }),
  ]);

  // Aggregate category counts
  const countMap = new Map<string, number>();
  const sourceSet = new Set<string>();
  for (const d of allDocs) {
    countMap.set(d.category, (countMap.get(d.category) || 0) + 1);
    sourceSet.add(d.source);
  }

  const categoryCounts = Array.from(countMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  return {
    recentDocs: docs.map((d) => ({
      id: d.id,
      title: d.title,
      category: d.category,
      fileType: d.fileType,
      fileSize: Number(d.fileSize),
      source: d.source,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
    })),
    categoryCounts,
    totalDocs: allDocs.length,
    totalSources: sourceSet.size,
    userName: user.email?.split("@")[0] ?? "there",
  };
}

const CATEGORY_STYLE: Record<
  string,
  { icon: string; color: string; bgColor: string }
> = {
  Financial: { icon: "wallet", color: "#FBBF24", bgColor: "#FBBF2420" },
  Legal: { icon: "scale", color: "#F87171", bgColor: "#F8717120" },
  Medical: { icon: "heart-pulse", color: "#60A5FA", bgColor: "#60A5FA20" },
  Technical: { icon: "cpu", color: "#A78BFA", bgColor: "#A78BFA20" },
  Educational: { icon: "book-open", color: "#34D399", bgColor: "#34D39920" },
  Personal: { icon: "user", color: "#FB923C", bgColor: "#FB923C20" },
  Business: { icon: "briefcase", color: "#818CF8", bgColor: "#818CF820" },
  Government: { icon: "building-2", color: "#94A3B8", bgColor: "#94A3B820" },
  Other: { icon: "file-text", color: "#6366F1", bgColor: "#6366F120" },
};

function getCatStyle(name: string) {
  return CATEGORY_STYLE[name] ?? CATEGORY_STYLE.Other;
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { recentDocs, categoryCounts, totalDocs, totalSources, userName } =
    loaderData;
  const { openUpload } = useOutletContext<{ openUpload: () => void }>();

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="min-h-screen bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between h-14 px-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-accent">
            <span className="text-sm font-bold text-white">
              {userName.charAt(0).toUpperCase()}
            </span>
          </div>
          <span className="text-lg font-semibold text-text-primary">
            {greeting}, {userName}
          </span>
        </div>
        <Link to="/notifications" className="relative w-8 h-8">
          <Icon
            name="bell"
            size={24}
            color="#94A3B8"
            className="absolute top-1 left-1"
          />
        </Link>
      </div>

      {/* Scrollable Content */}
      <div className="overflow-y-auto pb-28 scrollbar-hide">
        <div className="flex flex-col gap-6">
          {/* Search Bar */}
          <div className="px-6">
            <Link
              to="/search"
              className="flex items-center gap-3 h-[52px] rounded-full bg-surface border border-border px-6"
            >
              <Icon name="search" size={20} color="#475569" />
              <span className="flex-1 text-[15px] text-text-muted">
                Ask anything...
              </span>
              <Icon name="sparkles" size={20} color="#6366F1" />
            </Link>
          </div>

          {/* Quick Stats */}
          <div className="flex gap-3 px-6">
            <div className="flex-1 flex flex-col gap-2 bg-surface rounded-2xl p-3.5">
              <Icon name="file-text" size={20} color="#6366F1" />
              <span className="text-lg font-bold text-text-primary">
                {totalDocs}
              </span>
              <span className="text-[11px] font-medium text-text-secondary">
                Documents
              </span>
            </div>
            <div className="flex-1 flex flex-col gap-2 bg-surface rounded-2xl p-3.5">
              <Icon name="folder" size={20} color="#6366F1" />
              <span className="text-lg font-bold text-text-primary">
                {categoryCounts.length}
              </span>
              <span className="text-[11px] font-medium text-text-secondary">
                Categories
              </span>
            </div>
            <div className="flex-1 flex flex-col gap-2 bg-surface rounded-2xl p-3.5">
              <Icon name="link" size={20} color="#6366F1" />
              <span className="text-lg font-bold text-text-primary">
                {totalSources}
              </span>
              <span className="text-[11px] font-medium text-text-secondary">
                Sources
              </span>
            </div>
          </div>

          {/* Recently Added */}
          <div className="flex flex-col gap-3 px-6">
            <div className="flex items-center justify-between">
              <span className="text-lg font-semibold text-text-primary">
                Recently Added
              </span>
              <Link
                to="/documents"
                className="text-[13px] font-medium text-accent"
              >
                See All
              </Link>
            </div>
            {recentDocs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 gap-3">
                <Icon name="file-text" size={28} color="#94A3B8" />
                <p className="text-sm text-text-secondary">
                  No documents yet.{" "}
                  <button
                    onClick={openUpload}
                    className="text-accent font-medium underline-offset-2 hover:underline"
                  >
                    Upload your first
                  </button>
                </p>
              </div>
            ) : (
              recentDocs.map((doc) => <DocumentCard key={doc.id} doc={doc} />)
            )}
          </div>

          {/* Categories */}
          {categoryCounts.length > 0 && (
            <div className="flex flex-col gap-3 px-6">
              <div className="flex items-center justify-between">
                <span className="text-lg font-semibold text-text-primary">
                  Categories
                </span>
                <Link
                  to="/documents"
                  className="text-[13px] font-medium text-accent"
                >
                  See All
                </Link>
              </div>
              <div className="flex flex-col gap-3">
                {Array.from({
                  length: Math.ceil(categoryCounts.length / 2),
                }).map((_, i) => {
                  const a = categoryCounts[i * 2];
                  const b = categoryCounts[i * 2 + 1];
                  const sa = getCatStyle(a.name);
                  const sb = b ? getCatStyle(b.name) : null;
                  return (
                    <div key={i} className="flex gap-3">
                      <CategoryCard
                        category={{
                          id: a.name.toLowerCase(),
                          name: a.name,
                          icon: sa.icon,
                          color: sa.color,
                          bgColor: sa.bgColor,
                          count: a.count,
                        }}
                      />
                      {b && sb && (
                        <CategoryCard
                          category={{
                            id: b.name.toLowerCase(),
                            name: b.name,
                            icon: sb.icon,
                            color: sb.color,
                            bgColor: sb.bgColor,
                            count: b.count,
                          }}
                        />
                      )}
                      {!b && <div className="flex-1" />}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
