import { formatRupees } from "@/lib/format";
import type { EntryType } from "@/types/domain";

interface MoneyProps {
  amountMinor: number | null | undefined;
  entryType?: EntryType;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function Money({ amountMinor, entryType, size = "md", className = "" }: MoneyProps) {
  if (amountMinor === null || amountMinor === undefined) return null;

  const colorClass =
    entryType === "money_lent" || entryType === "money_repayment"
      ? "text-forest-green-800"
      : entryType === "money_borrowed" || entryType === "bill_due"
        ? "text-saffron-700"
        : "text-deep-brown-900";

  const sizeClass =
    size === "lg"
      ? "text-xl font-bold"
      : size === "sm"
        ? "text-xs font-semibold"
        : "text-base font-bold";

  return (
    <span className={`tabular-nums tracking-tight ${colorClass} ${sizeClass} ${className}`}>
      {formatRupees(amountMinor)}
    </span>
  );
}

