import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Flame,
  Heart,
  Receipt,
  RefreshCw,
  StickyNote,
  Wrench,
} from "lucide-react";
import type { TranslationKey, Translator } from "@/lib/i18n";
import type { EntryType } from "@/types/domain";

const CATEGORY_LABEL_KEYS: Record<EntryType, TranslationKey> = {
  gas_booked: "catGasBooked",
  gas_delivered: "catGasDelivered",
  money_lent: "catMoneyLent",
  money_borrowed: "catMoneyBorrowed",
  money_repayment: "catMoneyRepayment",
  bill_due: "catBillDue",
  bill_paid: "catBillPaid",
  health_note: "catHealthNote",
  document_location: "catDocumentLocation",
  service_visit: "catServiceVisit",
  general_note: "catGeneralNote",
};

export function getCategoryLabel(type: EntryType, t: Translator): string {
  const key = CATEGORY_LABEL_KEYS[type] ?? "catGeneralNote";
  return t(key);
}

interface CategoryMeta {
  label: string;
  bgClass: string;
  iconColor: string;
  borderAccent: string;
}

export const CATEGORY_META: Record<EntryType, CategoryMeta> = {
  gas_booked: {
    label: "Gas Booked",
    bgClass: "bg-orange-100",
    iconColor: "text-orange-700",
    borderAccent: "border-l-orange-500",
  },
  gas_delivered: {
    label: "Gas Delivered",
    bgClass: "bg-emerald-100",
    iconColor: "text-emerald-700",
    borderAccent: "border-l-emerald-500",
  },
  money_lent: {
    label: "Money Lent",
    bgClass: "bg-forest-green-100",
    iconColor: "text-forest-green-800",
    borderAccent: "border-l-forest-green-700",
  },
  money_borrowed: {
    label: "Borrowed",
    bgClass: "bg-rose-100",
    iconColor: "text-rose-700",
    borderAccent: "border-l-rose-500",
  },
  money_repayment: {
    label: "Repayment",
    bgClass: "bg-teal-100",
    iconColor: "text-teal-700",
    borderAccent: "border-l-teal-600",
  },
  bill_due: {
    label: "Bill Due",
    bgClass: "bg-amber-100",
    iconColor: "text-amber-800",
    borderAccent: "border-l-amber-500",
  },
  bill_paid: {
    label: "Bill Paid",
    bgClass: "bg-forest-green-100",
    iconColor: "text-forest-green-800",
    borderAccent: "border-l-forest-green-600",
  },
  health_note: {
    label: "Health",
    bgClass: "bg-pink-100",
    iconColor: "text-pink-700",
    borderAccent: "border-l-pink-500",
  },
  document_location: {
    label: "Document",
    bgClass: "bg-sky-100",
    iconColor: "text-sky-800",
    borderAccent: "border-l-sky-600",
  },
  service_visit: {
    label: "Service",
    bgClass: "bg-stone-200",
    iconColor: "text-stone-700",
    borderAccent: "border-l-stone-500",
  },
  general_note: {
    label: "Note",
    bgClass: "bg-purple-100",
    iconColor: "text-purple-700",
    borderAccent: "border-l-purple-500",
  },
};

interface CategoryIconProps {
  type: EntryType;
  size?: "sm" | "md" | "lg";
}

export function CategoryIcon({ type, size = "md" }: CategoryIconProps) {
  const meta = CATEGORY_META[type] || CATEGORY_META.general_note;
  const boxSize = size === "lg" ? "w-12 h-12" : size === "sm" ? "w-8 h-8" : "w-10 h-10";
  const iconSize = size === "lg" ? "w-6 h-6" : size === "sm" ? "w-4 h-4" : "w-5 h-5";
  const cls = `${iconSize} ${meta.iconColor}`;

  const renderIcon = () => {
    switch (type) {
      case "gas_booked":
      case "gas_delivered":
        return <Flame className={cls} />;
      case "money_lent":
        return <ArrowUpRight className={cls} />;
      case "money_borrowed":
        return <ArrowDownLeft className={cls} />;
      case "money_repayment":
        return <RefreshCw className={cls} />;
      case "bill_due":
        return <Receipt className={cls} />;
      case "bill_paid":
        return <CheckCircle2 className={cls} />;
      case "health_note":
        return <Heart className={cls} />;
      case "document_location":
        return <FileText className={cls} />;
      case "service_visit":
        return <Wrench className={cls} />;
      default:
        return <StickyNote className={cls} />;
    }
  };

  return (
    <div
      className={`${boxSize} ${meta.bgClass} rounded-xl flex items-center justify-center shrink-0 border border-white/60 shadow-card-sm`}
    >
      {renderIcon()}
    </div>
  );
}

