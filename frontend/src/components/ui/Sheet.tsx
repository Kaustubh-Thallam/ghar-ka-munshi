import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface SheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
}

export function Sheet({ isOpen, onClose, title, subtitle, children }: SheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div
        className="fixed inset-0 bg-deep-brown-950/55 backdrop-blur-xs animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-cream-50 border border-deep-brown-200/70 shadow-glass-lg max-h-[88dvh] flex flex-col animate-slide-up safe-bottom"
      >
        <div className="pt-3 pb-1 flex justify-center sm:hidden">
          <div className="w-12 h-1.5 rounded-full bg-deep-brown-200" />
        </div>
        {(title || subtitle) && (
          <div className="px-5 pt-3 pb-3 border-b border-deep-brown-100 flex items-start justify-between gap-3">
            <div>
              {title && (
                <h2 className="font-heading text-xl font-bold text-deep-brown-900">{title}</h2>
              )}
              {subtitle && <p className="text-xs text-deep-brown-500 mt-0.5">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="touch-target rounded-full p-2 text-deep-brown-600 hover:bg-cream-200 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className="px-5 py-4 overflow-y-auto scrollbar-warm">{children}</div>
      </div>
    </div>
  );
}

