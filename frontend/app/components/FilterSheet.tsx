import { Icon } from "~/components/Icon";
import { BottomSheet } from "~/components/BottomSheet";
import {
  SORT_OPTIONS,
  FILE_TYPES,
  type SortKey,
} from "~/utils/document-filters";

interface DateRange {
  from: string;
  to: string;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
}

interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  pendingSort: SortKey;
  onSortChange: (sort: SortKey) => void;
  pendingFileTypes: string[];
  onFileTypeToggle: (ft: string) => void;
  onApply: () => void;
  onReset: () => void;
  dateRange?: DateRange;
}

export function FilterSheet({
  open,
  onClose,
  pendingSort,
  onSortChange,
  pendingFileTypes,
  onFileTypeToggle,
  onApply,
  onReset,
  dateRange,
}: FilterSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Filter & Sort">
      {/* Sort Section */}
      <div className="mb-5">
        <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">
          Sort by
        </p>
        <div className="grid grid-cols-2 gap-2">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              onClick={() => onSortChange(opt.key)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-colors ${
                pendingSort === opt.key
                  ? "border-accent bg-accent/10"
                  : "border-border bg-surface"
              }`}
            >
              <Icon
                name={opt.icon}
                size={16}
                color={pendingSort === opt.key ? "#6366F1" : "#94A3B8"}
              />
              <span
                className={`text-[13px] font-medium ${
                  pendingSort === opt.key
                    ? "text-accent"
                    : "text-text-secondary"
                }`}
              >
                {opt.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Date Uploaded Range (optional) */}
      {dateRange && (
        <div className="mb-5">
          <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">
            Date Uploaded
          </p>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-[11px] text-text-secondary mb-1 block">
                From
              </label>
              <input
                type="date"
                value={dateRange.from}
                onChange={(e) => dateRange.onFromChange(e.target.value)}
                className="w-full bg-surface border border-border rounded-xl px-3 py-2.5 text-[13px] text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
            <div className="flex-1">
              <label className="text-[11px] text-text-secondary mb-1 block">
                To
              </label>
              <input
                type="date"
                value={dateRange.to}
                onChange={(e) => dateRange.onToChange(e.target.value)}
                className="w-full bg-surface border border-border rounded-xl px-3 py-2.5 text-[13px] text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        </div>
      )}

      {/* File Type Section */}
      <div className="mb-6">
        <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">
          File Type
        </p>
        <div className="flex flex-wrap gap-2">
          {FILE_TYPES.map((ft) => (
            <button
              key={ft}
              onClick={() => onFileTypeToggle(ft)}
              className={`px-4 py-2 rounded-full text-[13px] font-medium border transition-colors ${
                pendingFileTypes.includes(ft)
                  ? "bg-accent text-white border-transparent"
                  : "bg-surface text-text-secondary border-border"
              }`}
            >
              {ft}
            </button>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <button
          onClick={onReset}
          className="flex-1 py-3 rounded-xl border border-border text-[14px] font-semibold text-text-secondary"
        >
          Reset
        </button>
        <button
          onClick={onApply}
          className="flex-1 py-3 rounded-xl bg-accent text-[14px] font-semibold text-white"
        >
          Apply
        </button>
      </div>
    </BottomSheet>
  );
}
