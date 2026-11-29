import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: "default" | "glass" | "ledger";
}

export function Card({ children, variant = "ledger", className = "", onClick, ...rest }: CardProps) {
  const variantClass =
    variant === "glass"
      ? "glass rounded-2xl shadow-glass"
      : variant === "ledger"
        ? "ledger-paper rounded-2xl"
        : "bg-white rounded-2xl shadow-card-sm border border-border";

  const interactiveClass = onClick
    ? "cursor-pointer transition-all duration-200 hover:shadow-card-hover hover:-translate-y-0.5 active:translate-y-0"
    : "";

  return (
    <div
      onClick={onClick}
      className={`p-4 ${variantClass} ${interactiveClass} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

