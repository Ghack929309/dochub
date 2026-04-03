import { Link } from "react-router";
import { Icon } from "~/components/Icon";

export function meta() {
  return [{ title: "Upload - DocOrganizer" }];
}

export default function Upload() {
  return (
    <div className="min-h-screen bg-bg flex flex-col">
      {/* Dim Area */}
      <Link to="/" className="h-[260px] bg-bg/50" />

      {/* Bottom Sheet */}
      <div className="flex-1 flex flex-col items-center gap-5 bg-surface rounded-t-3xl px-6 pt-3 pb-6">
        {/* Drag Handle */}
        <div className="w-8 h-1 rounded-full bg-[#3A3A40]" />

        {/* Title */}
        <div className="flex items-center justify-center w-full">
          <span className="text-lg font-semibold text-text-primary">
            Upload Document
          </span>
        </div>

        {/* Drop Zone */}
        <div className="flex flex-col items-center justify-center gap-2.5 w-full h-[180px] rounded-2xl border-2 border-dashed border-border">
          <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center">
            <Icon name="upload" size={24} color="#6366F1" />
          </div>
          <span className="text-sm font-medium text-text-primary">
            Drag & drop files here
          </span>
          <span className="text-xs text-text-secondary">
            or tap to browse · PDF, DOCX, Images
          </span>
        </div>

        {/* File Selected */}
        <div className="flex items-center gap-3 w-full bg-surface-2 rounded-xl px-4 py-3.5 border border-border">
          <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
            <Icon name="file-text" size={20} color="#6366F1" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-text-primary truncate">
              Bank_Statement_Feb.pdf
            </p>
            <p className="text-xs text-text-secondary mt-0.5">245 KB · PDF</p>
          </div>
          <button>
            <Icon name="x" size={18} color="#94A3B8" />
          </button>
        </div>

        {/* Upload Button */}
        <button className="flex items-center justify-center gap-2 w-full h-[50px] rounded-xl bg-accent shadow-lg shadow-accent/20">
          <Icon name="upload" size={18} color="#FFFFFF" />
          <span className="text-base font-semibold text-white">
            Upload Document
          </span>
        </button>

        {/* Add Another */}
        <button className="flex items-center justify-center gap-1.5">
          <Icon name="plus" size={16} color="#6366F1" />
          <span className="text-[13px] font-medium text-accent">
            Add another file
          </span>
        </button>
      </div>
    </div>
  );
}
