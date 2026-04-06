import { useEffect, useRef, useCallback, type ReactNode } from "react";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
}

const DISMISS_THRESHOLD = 100;

export function BottomSheet({ open, onClose, children, title }: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);
  const currentTranslateY = useRef(0);
  const isDragging = useRef(false);

  // Lock body scroll when open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  // Reset translate when sheet opens/closes
  useEffect(() => {
    if (!open && sheetRef.current) {
      currentTranslateY.current = 0;
      sheetRef.current.style.transform = "";
      sheetRef.current.style.transition = "";
    }
  }, [open]);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    dragStartY.current = e.touches[0].clientY;
    isDragging.current = false;
    if (sheetRef.current) {
      sheetRef.current.style.transition = "none";
    }
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (dragStartY.current === null) return;
    const deltaY = e.touches[0].clientY - dragStartY.current;
    // Only allow dragging downward
    const translateY = Math.max(0, deltaY);
    if (translateY > 0) {
      isDragging.current = true;
      currentTranslateY.current = translateY;
      if (sheetRef.current) {
        sheetRef.current.style.transform = `translateY(${translateY}px)`;
      }
    }
  }, []);

  const onTouchEnd = useCallback(() => {
    if (dragStartY.current === null) return;
    const sheet = sheetRef.current;
    if (sheet) {
      sheet.style.transition = "transform 0.3s ease-out";
      if (currentTranslateY.current >= DISMISS_THRESHOLD) {
        // Animate off-screen, then close
        sheet.style.transform = "translateY(100%)";
        setTimeout(() => {
          onClose();
          sheet.style.transform = "";
          sheet.style.transition = "";
        }, 300);
      } else {
        // Snap back
        sheet.style.transform = "translateY(0)";
      }
    }
    dragStartY.current = null;
    currentTranslateY.current = 0;
    isDragging.current = false;
  }, [onClose]);

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-black/60 z-60 transition-opacity duration-300 ${
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
      />

      {/* Sheet */}
      <div
        ref={sheetRef}
        className={`fixed inset-x-0 bottom-0 z-60 flex flex-col bg-surface rounded-t-3xl transition-transform duration-300 ease-out ${
          open ? "translate-y-0" : "translate-y-full"
        }`}
        style={{ maxHeight: "90vh" }}
      >
        {/* Drag Handle */}
        <div
          className="flex justify-center pt-3 pb-2 cursor-grab touch-none"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <div className="w-8 h-1 rounded-full bg-[#3A3A40]" />
        </div>

        {/* Title */}
        {title && (
          <div className="flex items-center justify-center px-6 pb-3">
            <span className="text-lg font-semibold text-text-primary">
              {title}
            </span>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] scrollbar-hide">
          {children}
        </div>
      </div>
    </>
  );
}
