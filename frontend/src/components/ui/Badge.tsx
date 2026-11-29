import type { ReactNode } from "react";

type BadgeVariant = "default" | "success" | "warning" | "danger" | "info" | "classic";

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  default: "bg-amber-100/80 text-amber-900 border-amber-200",
  success: "bg-forest-green-100 text-forest-green-900 border-forest-green-200",
  warning: "bg-amber-100 text-amber-900 border-amber-300",
  danger: "bg-red-100 text-red-900 border-red-200",
  info: "bg-sky-100 text-sky-900 border-sky-200",
  classic: "bg-cream-200 text-deep-brown-800 border-deep-brown-200",
};

export function Badge({ children, variant = "default", className = "" }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

