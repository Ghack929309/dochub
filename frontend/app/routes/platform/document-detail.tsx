import { Link, useParams } from "react-router";
import { Icon } from "~/components/Icon";
import { documents } from "~/data/mock";

export function meta() {
  return [{ title: "Document Detail - DocOrganizer" }];
}

export default function DocumentDetail() {
  const { id } = useParams();
  const doc = documents.find((d) => d.id === id) ?? documents[0];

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
                  <p className="text-sm font-semibold text-accent">94%</p>
                </div>
              </div>
              <div className="flex gap-2.5">
                <div className="flex-1 flex flex-col justify-center bg-surface rounded-xl p-3 h-16">
                  <p className="text-[11px] text-text-secondary">Language</p>
                  <p className="text-sm font-semibold text-text-primary">
                    English
                  </p>
                </div>
                <div className="flex-1 flex flex-col justify-center bg-surface rounded-xl p-3 h-16">
                  <p className="text-[11px] text-text-secondary">Pages</p>
                  <p className="text-sm font-semibold text-text-primary">2</p>
                </div>
              </div>
              <div className="flex gap-2.5">
                <div className="flex-1 flex flex-col justify-center bg-surface rounded-xl p-3 h-16">
                  <p className="text-[11px] text-text-secondary">Year</p>
                  <p className="text-sm font-semibold text-text-primary">
                    2024
                  </p>
                </div>
                <div className="flex-1 flex flex-col justify-center bg-surface rounded-xl p-3 h-16">
                  <p className="text-[11px] text-text-secondary">Amount</p>
                  <p className="text-sm font-semibold text-success">
                    $85,400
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

          {/* Detected Entities */}
          {doc.entities && (
            <div className="flex flex-col gap-2.5">
              <span className="text-base font-bold text-text-primary">
                Detected Entities
              </span>
              <div className="flex flex-wrap gap-2">
                {doc.entities.map((entity) => (
                  <div
                    key={entity.type}
                    className="flex items-center gap-1.5 bg-surface-2 rounded-full px-3 py-1.5"
                  >
                    <Icon
                      name={entity.icon}
                      size={14}
                      color={entity.color}
                    />
                    <span className="text-xs font-medium text-text-primary">
                      {entity.type}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Document Info */}
          {doc.fields && (
            <div className="flex flex-col gap-2.5">
              <span className="text-base font-bold text-text-primary">
                Document Info
              </span>
              <div className="bg-surface rounded-xl overflow-hidden">
                {doc.fields.map((field, i) => (
                  <div
                    key={field.label}
                    className={`flex items-center justify-between px-3.5 py-3.5 ${
                      i < doc.fields!.length - 1
                        ? "border-b border-border"
                        : ""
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
          )}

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
