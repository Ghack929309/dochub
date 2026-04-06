import { Link, redirect } from "react-router";
import { createSupabaseClient } from "~/services/supabase.server";
import { Icon } from "~/components/Icon";
import { TabBar } from "~/components/TabBar";
import { DocumentCard } from "~/components/DocumentCard";
import { CategoryCard } from "~/components/CategoryCard";
import { documents, categories, connectedSources, stats } from "~/data/mock";
import type { Route } from "./+types/home";

export function meta() {
  return [
    { title: "DocOrganizer" },
    { name: "description", content: "Your documents, finally intelligent." },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    throw redirect("/dashboard", { headers });
  }

  return Response.json(null, { headers });
}

export default function Home() {
  const recentDocs = documents.slice(0, 3);

  return (
    <div className="min-h-screen bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between h-14 px-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-accent">
            <span className="text-sm font-bold text-white">A</span>
          </div>
          <span className="text-lg font-semibold text-text-primary">
            Good morning, Alex
          </span>
        </div>
        <Link to="/notifications" className="relative w-8 h-8">
          <Icon
            name="bell"
            size={24}
            color="#94A3B8"
            className="absolute top-1 left-1"
          />
          <div className="absolute top-0.5 right-1.5 w-2 h-2 rounded-full bg-accent" />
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
                {stats.documents}
              </span>
              <span className="text-[11px] font-medium text-text-secondary">
                Documents
              </span>
            </div>
            <div className="flex-1 flex flex-col gap-2 bg-surface rounded-2xl p-3.5">
              <Icon name="folder" size={20} color="#6366F1" />
              <span className="text-lg font-bold text-text-primary">
                {stats.categories}
              </span>
              <span className="text-[11px] font-medium text-text-secondary">
                Categories
              </span>
            </div>
            <div className="flex-1 flex flex-col gap-2 bg-surface rounded-2xl p-3.5">
              <Icon name="link" size={20} color="#6366F1" />
              <span className="text-lg font-bold text-text-primary">
                {stats.sources}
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
            {recentDocs.map((doc) => (
              <DocumentCard key={doc.id} doc={doc} />
            ))}
          </div>

          {/* Categories */}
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
              {[0, 2, 4, 6].map((i) => (
                <div key={i} className="flex gap-3">
                  <CategoryCard category={categories[i]} />
                  {categories[i + 1] && (
                    <CategoryCard category={categories[i + 1]} />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Connected Sources */}
          <div className="flex flex-col gap-3 px-6">
            <span className="text-lg font-semibold text-text-primary">
              Connected Sources
            </span>
            <div className="flex gap-2.5 flex-wrap">
              {connectedSources.map((source) => (
                <div
                  key={source.name}
                  className="flex items-center gap-2 bg-surface rounded-full px-3.5 py-2 border border-border"
                >
                  <div
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: source.color }}
                  />
                  <span className="text-[13px] font-medium text-text-primary">
                    {source.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* FAB */}
      <Link
        to="/dashboard"
        className="fixed bottom-28 right-5 w-14 h-14 rounded-full bg-accent flex items-center justify-center shadow-lg shadow-accent/20 z-50"
      >
        <Icon name="plus" size={24} color="#FFFFFF" />
      </Link>

      <TabBar />
    </div>
  );
}
