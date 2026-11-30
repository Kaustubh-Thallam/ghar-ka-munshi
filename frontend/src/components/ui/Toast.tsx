import { create } from "zustand";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

type ToastVariant = "success" | "error" | "info";

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastStore {
  toasts: ToastItem[];
  push: (item: Omit<ToastItem, "id">, durationMs?: number) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (item, durationMs = 6000) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((state) => ({
      toasts: [...state.toasts.filter((t) => t.message !== item.message).slice(-2), { ...item, id }],
    }));
    window.setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, durationMs);
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export function toast(options: Omit<ToastItem, "id">, durationMs = 6000) {
  useToastStore.getState().push(options, durationMs);
}

export function Toaster() {
  const { toasts, dismiss } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-2rem)] max-w-md space-y-2 pointer-events-none">
      {toasts.map((t) => {
        const icon =
          t.variant === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-forest-green-400 shrink-0" />
          ) : t.variant === "error" ? (
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
          ) : (
            <Info className="w-5 h-5 text-amber-400 shrink-0" />
          );

        return (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl bg-deep-brown-900 text-cream-50 px-4 py-3 shadow-glass-lg border border-amber-400/25 animate-slide-up"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {icon}
              <p className="text-sm font-medium leading-snug">{t.message}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction?.();
                    dismiss(t.id);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 text-deep-brown-950 text-xs font-bold hover:bg-amber-400 transition-colors"
                >
                  {t.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss"
                className="p-1 text-cream-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

