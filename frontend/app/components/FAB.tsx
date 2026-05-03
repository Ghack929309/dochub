import { useState } from "react";
import { Icon } from "./Icon";

interface FABProps {
  onUpload?: () => void;
  onScan?: () => void;
  hidden?: boolean;
}

export function FAB({ onUpload, onScan, hidden }: FABProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 bg-black/40 z-40"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Menu Items */}
      <div className="fixed bottom-50 right-6 z-50 flex flex-col gap-3 items-end lg:hidden">
        <button
          onClick={() => {
            setOpen(false);
            onUpload?.();
          }}
          className={`flex items-center gap-2.5 bg-surface border border-border rounded-full pl-4 pr-3 py-2.5 shadow-lg transition-all duration-200 ${
            open
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-4 pointer-events-none"
          }`}
        >
          <span className="text-sm font-medium text-text-primary">Upload</span>
          <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center">
            <Icon name="upload" size={16} color="#FFFFFF" />
          </div>
        </button>

        <button
          onClick={() => {
            setOpen(false);
            onScan?.();
          }}
          className={`flex items-center gap-2.5 bg-surface border border-border rounded-full pl-4 pr-3 py-2.5 shadow-lg transition-all duration-200 delay-50 ${
            open
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-4 pointer-events-none"
          }`}
        >
          <span className="text-sm font-medium text-text-primary">Scan</span>
          <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center">
            <Icon name="camera" size={16} color="#FFFFFF" />
          </div>
        </button>
      </div>

      {/* FAB Button */}
      <button
        onClick={() => setOpen(!open)}
        className={`fixed bottom-[120px] right-6 w-14 h-14 rounded-full bg-accent flex items-center justify-center z-50 transition-all duration-200 lg:hidden ${
          hidden ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
        style={{
          boxShadow: "0 8px 24px #6366F133",
          transform: open ? "rotate(45deg)" : "rotate(0deg)",
        }}
      >
        <Icon name="plus" size={24} color="#FFFFFF" />
      </button>
    </>
  );
}
