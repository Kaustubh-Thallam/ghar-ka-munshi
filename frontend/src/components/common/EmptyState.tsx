import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, subtitle, action }: EmptyStateProps) {
  return (
    <div className="ledger-paper rounded-2xl p-8 text-center flex flex-col items-center justify-center gap-3 my-4">
      <div className="w-16 h-16 rounded-full bg-cream-200 border border-amber-300/60 flex items-center justify-center text-saffron-600">
        <Icon className="w-7 h-7" />
      </div>
      <h3 className="font-heading text-lg font-semibold text-deep-brown-900">{title}</h3>
      <p className="text-sm text-deep-brown-500 max-w-xs leading-relaxed">{subtitle}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

