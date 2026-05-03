import { Link, redirect, useOutletContext } from "react-router";
import type { User } from "@supabase/supabase-js";
import { Icon } from "~/components/Icon";
import { DocumentCard } from "~/components/DocumentCard";
import { CategoryCard } from "~/components/CategoryCard";
import { ChatPill } from "~/components/chat/ChatPill";
import { GlobalChatFloating } from "~/components/GlobalChatFloating";
import { prisma } from "~/services/db.server";
import type { Route } from "./+types/dashboard";
import { authService } from "~/services/auth";

export function meta() {
  return [
    { title: "Dashboard - DocSavvy" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await authService.requireAuth(request);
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
  const { user, accessToken, openUpload } = useOutletContext<{
    user: User;
    accessToken: string | null;
    openUpload: () => void;
  }>();

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-bg">
      <div className="flex h-14 lg:h-20 shrink-0 items-center justify-between border-b border-border/50 bg-bg/95 px-6 lg:px-10 backdrop-blur-sm">
        <div className="flex items-center gap-3 lg:hidden">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-accent">
            <span className="text-sm font-bold text-white">
              {userName.charAt(0).toUpperCase()}
            </span>
          </div>
          <span className="text-lg font-semibold text-text-primary">
            {greeting}, {userName}
          </span>
        </div>
        <span className="hidden lg:block text-[26px] font-bold text-text-primary tracking-tight">
          {greeting}, {userName.charAt(0).toUpperCase() + userName.slice(1)}
        </span>
        <div className="flex items-center gap-3">
          <Link
            to="/search"
            className="hidden lg:flex items-center gap-2.5 h-10 w-72 rounded-xl bg-surface border border-border px-3.5 text-text-muted hover:text-text-secondary transition-colors"
          >
            <Icon name="search" size={16} color="#475569" />
            <span className="text-[13px]">Search your documents...</span>
            <span className="ml-auto flex items-center gap-1 text-[10px] font-medium text-accent-light bg-accent/10 rounded-full px-2 py-0.5">
              <Icon name="sparkles" size={11} color="#A78BFA" />
              AI
            </span>
          </Link>
          <Link
            to="/notifications"
            className="relative w-9 h-9 flex items-center justify-center rounded-lg lg:bg-surface lg:border lg:border-border lg:hover:bg-surface-2 transition-colors"
            aria-label="Notifications"
          >
            <Icon name="bell" size={18} color="#94A3B8" />
          </Link>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pb-28 lg:pb-10 scrollbar-hide">
        <div className="flex flex-col gap-6 lg:gap-5 lg:max-w-7xl lg:mx-auto lg:w-full lg:px-10 lg:pt-8">
          <div className="px-6 lg:px-0 lg:hidden">
            <ChatPill />
          </div>

          <div className="flex gap-3 lg:gap-4 px-6 lg:px-0">
            <div className="flex-1 flex flex-col gap-2 lg:gap-1.5 bg-surface rounded-2xl p-3.5 lg:p-5 lg:border lg:border-border/60">
              <div className="flex items-center justify-between">
                <span className="text-[10px] lg:text-[11px] font-semibold tracking-[1.2px] text-text-muted uppercase">
                  Documents
                </span>
                <div className="hidden lg:flex w-8 h-8 rounded-lg bg-accent/15 items-center justify-center">
                  <Icon name="file-text" size={16} color="#6366F1" />
                </div>
                <Icon
                  name="file-text"
                  size={20}
                  color="#6366F1"
                  className="lg:hidden"
                />
              </div>
              <span className="text-lg lg:text-[28px] font-bold text-text-primary">
                {totalDocs}
              </span>
            </div>
            <div className="flex-1 flex flex-col gap-2 lg:gap-1.5 bg-surface rounded-2xl p-3.5 lg:p-5 lg:border lg:border-border/60">
              <div className="flex items-center justify-between">
                <span className="text-[10px] lg:text-[11px] font-semibold tracking-[1.2px] text-text-muted uppercase">
                  Categories
                </span>
                <div className="hidden lg:flex w-8 h-8 rounded-lg bg-warning/15 items-center justify-center">
                  <Icon name="folder" size={16} color="#FBBF24" />
                </div>
                <Icon
                  name="folder"
                  size={20}
                  color="#6366F1"
                  className="lg:hidden"
                />
              </div>
              <span className="text-lg lg:text-[28px] font-bold text-text-primary">
                {categoryCounts.length}
              </span>
            </div>
            <div className="flex-1 flex flex-col gap-2 lg:gap-1.5 bg-surface rounded-2xl p-3.5 lg:p-5 lg:border lg:border-border/60">
              <div className="flex items-center justify-between">
                <span className="text-[10px] lg:text-[11px] font-semibold tracking-[1.2px] text-text-muted uppercase">
                  Sources
                </span>
                <div className="hidden lg:flex w-8 h-8 rounded-lg bg-success/15 items-center justify-center">
                  <Icon name="link" size={16} color="#34D399" />
                </div>
                <Icon
                  name="link"
                  size={20}
                  color="#6366F1"
                  className="lg:hidden"
                />
              </div>
              <span className="text-lg lg:text-[28px] font-bold text-text-primary">
                {totalSources}
              </span>
            </div>
          </div>

          <div className="lg:grid lg:grid-cols-[2fr_1fr] lg:gap-5 lg:items-start flex flex-col gap-6">
            <div className="flex flex-col gap-3 px-6 lg:px-0 lg:bg-surface lg:rounded-2xl lg:border lg:border-border/60 lg:p-5">
              <div className="flex items-center justify-between">
                <span className="text-base lg:text-[15px] font-semibold text-text-primary">
                  Recently Added
                </span>
                <Link
                  to="/documents"
                  className="text-[13px] font-medium text-accent hover:underline"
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
                <div className="flex flex-col gap-2 lg:divide-y lg:divide-border/40 lg:gap-0">
                  {recentDocs.map((doc) => (
                    <DocumentCard key={doc.id} doc={doc} />
                  ))}
                </div>
              )}
            </div>

            {categoryCounts.length > 0 && (
              <div className="flex flex-col gap-3 px-6 lg:px-0 lg:bg-surface lg:rounded-2xl lg:border lg:border-border/60 lg:p-5">
                <div className="flex items-center justify-between">
                  <span className="text-base lg:text-[15px] font-semibold text-text-primary">
                    Categories
                  </span>
                  <Link
                    to="/documents"
                    className="text-[13px] font-medium text-accent hover:underline"
                  >
                    See All
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {categoryCounts.slice(0, 6).map((cat) => {
                    const s = getCatStyle(cat.name);
                    return (
                      <CategoryCard
                        key={cat.name}
                        category={{
                          id: cat.name.toLowerCase(),
                          name: cat.name,
                          icon: s.icon,
                          color: s.color,
                          bgColor: s.bgColor,
                          count: cat.count,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Desktop floating global chat panel */}
      <GlobalChatFloating userId={user.id} accessToken={accessToken} />
    </div>
  );
}
