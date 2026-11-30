import { AlertTriangle, ArrowUpRight, Flame, Receipt } from "lucide-react";
import { formatRupees } from "@/lib/format";
import { useT } from "@/lib/i18n";

interface TodayStripProps {
  dueCount: number;
  overdueCount: number;
  receivableMinor: number;
  gasDaysAgo: number | null;
  onSelectFilter?: (tab: "bills" | "money" | "supplies") => void;
}

export function TodayStrip({
  dueCount,
  overdueCount,
  receivableMinor,
  gasDaysAgo,
  onSelectFilter,
}: TodayStripProps) {
  const { t } = useT();
  return (
    <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-hide py-1 -mx-1 px-1">
      {overdueCount > 0 && (
        <button
          type="button"
          onClick={() => onSelectFilter?.("bills")}
          className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-900 whitespace-nowrap shadow-card-sm hover:bg-red-100 transition-colors"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
          <span>{t("overdueCount", { count: overdueCount })}</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => onSelectFilter?.("bills")}
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-semibold text-amber-900 whitespace-nowrap shadow-card-sm hover:bg-amber-100 transition-colors"
      >
        <Receipt className="w-3.5 h-3.5 text-amber-700" />
        <span>{t("dueCount", { count: dueCount })}</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectFilter?.("money")}
        className="inline-flex items-center gap-1.5 rounded-full bg-forest-green-50 border border-forest-green-200 px-3.5 py-2 text-xs font-semibold text-forest-green-900 whitespace-nowrap shadow-card-sm hover:bg-forest-green-100 transition-colors"
      >
        <ArrowUpRight className="w-3.5 h-3.5 text-forest-green-700" />
        <span>{t("toReceiveAmount", { amount: formatRupees(receivableMinor) })}</span>
      </button>

      {gasDaysAgo !== null && (
        <button
          type="button"
          onClick={() => onSelectFilter?.("supplies")}
          className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 border border-orange-200 px-3.5 py-2 text-xs font-semibold text-orange-900 whitespace-nowrap shadow-card-sm hover:bg-orange-100 transition-colors"
        >
          <Flame className="w-3.5 h-3.5 text-orange-600" />
          <span>{t("gasDaysAgo", { days: gasDaysAgo })}</span>
        </button>
      )}
    </div>
  );
}

