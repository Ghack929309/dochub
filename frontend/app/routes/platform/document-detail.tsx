import { Link } from "react-router";
import { Icon } from "~/components/Icon";
import { prisma } from "~/services/db.server";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/document-detail";

export function meta() {
  return [{ title: "Document Detail - DocOrganizer" }];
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

export async function loader({ request, params }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { document: null };

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!params.id || !uuidRegex.test(params.id)) return { document: null };

  const doc = await prisma.document.findFirst({
    where: { id: params.id, userId: user.id },
    select: {
      id: true,
      title: true,
      filename: true,
      category: true,
      categoryColor: true,
      icon: true,
      fileType: true,
      fileSize: true,
      source: true,
      status: true,
      summary: true,
      tags: true,
      confidence: true,
      documentType: true,
      issuingOrg: true,
      documentDate: true,
      createdAt: true,
    },
  });

  if (!doc) return { document: null };

  return {
    document: {
      ...doc,
      fileSize: Number(doc.fileSize),
      createdAt: doc.createdAt.toISOString(),
      documentDate: doc.documentDate?.toISOString() ?? null,
    },
  };
}

export default function DocumentDetail({ loaderData }: Route.ComponentProps) {
  const { document: doc } = loaderData;

  if (!doc) {
    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center gap-4">
        <Icon name="file-x" size={48} color="#94A3B8" />
        <p className="text-text-secondary">Document not found</p>
        <Link to="/documents" className="text-accent text-sm font-medium">
          Back to documents
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg flex flex-col">
      {/* Nav Bar */}
      <div className="flex items-center justify-between h-12 px-4">
        <Link to="/documents">
          <Icon name="arrow-left" size={24} color="#F1F5F9" />
        </Link>
        <span className="text-base font-semibold text-text-primary truncate max-w-[60%]">
          {doc.title}
        </span>
        <Icon name="ellipsis" size={24} color="#F1F5F9" />
      </div>

      {/* Preview Area */}
      <div className="relative bg-surface h-[300px] flex items-center justify-center">
        <div className="w-40 bg-surface-2 rounded-lg p-4 flex flex-col gap-1.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-2 rounded-full bg-border"
              style={{ width: `${60 + Math.random() * 40}%` }}
            />
          ))}
        </div>
        <button className="absolute top-3 right-3 w-10 h-10 rounded-xl bg-surface-2 flex items-center justify-center opacity-90">
          <Icon name="search" size={18} color="#F1F5F9" />
        </button>
      </div>

      {/* Bottom Panel */}
      <div className="flex-1 bg-bg rounded-t-3xl -mt-4 relative z-10 overflow-y-auto scrollbar-hide">
        <div className="flex flex-col gap-5 p-5 pb-8">
          {/* AI Analysis */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-lg font-bold text-text-primary">
                AI Analysis
              </span>
              <div className="flex items-center gap-1.5 bg-[#A78BFA20] rounded-full px-2.5 py-1">
                <Icon name="sparkles" size={14} color="#A78BFA" />
                <span className="text-[11px] font-semibold text-accent-light">
                  Powered by AI
                </span>
              </div>
            </div>

            {/* Metadata Grid */}
            <div className="flex flex-col gap-2.5">
              <div className="flex gap-2.5">
                <div className="flex-1 flex items-center gap-2.5 bg-surface rounded-xl p-3 h-16">
                  <Icon name="tag" size={16} color="#6366F1" />
                  <div>
                    <p className="text-[11px] text-text-secondary">Category</p>
                    <p className="text-sm font-semibold text-text-primary">
                      {doc.category}
                    </p>
                  </div>
                </div>
                <div className="flex-1 flex flex-col justify-center bg-surface rounded-xl p-3 h-16">
                  <p className="text-[11px] text-text-secondary">Confidence</p>
                  <p className="text-sm font-semibold text-accent">
                    {doc.confidence
                      ? `${Math.round(doc.confidence * 100)}%`
                      : "—"}
                  </p>
                </div>
              </div>
              <div className="flex gap-2.5">
                <div className="flex-1 flex flex-col justify-center bg-surface rounded-xl p-3 h-16">
                  <p className="text-[11px] text-text-secondary">Type</p>
                  <p className="text-sm font-semibold text-text-primary">
                    {doc.documentType ?? doc.fileType}
                  </p>
                </div>
                <div className="flex-1 flex flex-col justify-center bg-surface rounded-xl p-3 h-16">
                  <p className="text-[11px] text-text-secondary">Size</p>
                  <p className="text-sm font-semibold text-text-primary">
                    {formatFileSize(doc.fileSize)}
                  </p>
                </div>
              </div>
              <div className="flex gap-2.5">
                <div className="flex-1 flex flex-col justify-center bg-surface rounded-xl p-3 h-16">
                  <p className="text-[11px] text-text-secondary">Source</p>
                  <p className="text-sm font-semibold text-text-primary">
                    {doc.source}
                  </p>
                </div>
                <div className="flex-1 flex flex-col justify-center bg-surface rounded-xl p-3 h-16">
                  <p className="text-[11px] text-text-secondary">Uploaded</p>
                  <p className="text-sm font-semibold text-text-primary">
                    {formatDate(new Date(doc.createdAt))}
                  </p>
                </div>
              </div>
            </div>

            {/* AI Summary */}
            {doc.summary && (
              <div className="bg-surface rounded-xl p-3.5">
                <p className="text-[13px] text-text-secondary leading-relaxed">
                  {doc.summary}
                </p>
              </div>
            )}

            {/* Feedback Row */}
            <div className="flex items-center justify-between bg-surface rounded-xl px-3.5 py-3">
              <span className="text-[13px] font-medium text-text-secondary">
                Is this categorization correct?
              </span>
              <div className="flex items-center gap-3">
                <Icon name="thumbs-up" size={20} color="#34D399" />
                <Icon name="thumbs-down" size={20} color="#F87171" />
              </div>
            </div>
          </div>

          {/* Tags */}
          {doc.tags && doc.tags.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <span className="text-base font-bold text-text-primary">
                Tags
              </span>
              <div className="flex flex-wrap gap-2">
                {doc.tags.map((tag) => (
                  <span
                    key={tag}
                    className="bg-surface-2 rounded-full px-3 py-1.5 text-xs font-medium text-text-primary"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Document Info */}
          <div className="flex flex-col gap-2.5">
            <span className="text-base font-bold text-text-primary">
              Document Info
            </span>
            <div className="bg-surface rounded-xl overflow-hidden">
              {[
                { label: "Filename", value: doc.filename ?? "—" },
                { label: "Category", value: doc.category },
                { label: "File Type", value: doc.fileType },
                { label: "Status", value: doc.status },
                ...(doc.issuingOrg
                  ? [{ label: "Issuing Org", value: doc.issuingOrg }]
                  : []),
                ...(doc.documentDate
                  ? [
                      {
                        label: "Document Date",
                        value: formatDate(new Date(doc.documentDate)),
                      },
                    ]
                  : []),
              ].map((field, i, arr) => (
                <div
                  key={field.label}
                  className={`flex items-center justify-between px-3.5 py-3.5 ${
                    i < arr.length - 1 ? "border-b border-border" : ""
                  }`}
                >
                  <span className="text-[13px] font-medium text-text-secondary">
                    {field.label}
                  </span>
                  <span className="text-[13px] font-medium text-text-primary">
                    {field.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-3 pt-4">
            <button className="flex items-center justify-center gap-2 h-[52px] rounded-xl border-[1.5px] border-accent">
              <Icon name="share" size={20} color="#6366F1" />
              <span className="text-base font-semibold text-accent">Share</span>
            </button>
            <button className="flex items-center justify-center gap-2 h-[52px] rounded-xl bg-accent">
              <Icon name="download" size={20} color="#FFFFFF" />
              <span className="text-base font-semibold text-white">
                Download
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
