import { memo } from "react";
import { ArrowRight, Check, Pencil, RefreshCw } from "lucide-react";
import { CATEGORY_META, CategoryIcon, getCategoryLabel } from "@/components/common/CategoryIcon";
import { DateLabel } from "@/components/common/DateLabel";
import { Money } from "@/components/common/Money";
import { Badge } from "@/components/ui/Badge";
import { formatRupees } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { DraftItem } from "@/types/domain";

interface DraftItemCardProps {
  item: DraftItem;
  onToggle: (id: string) => void;
  onEdit: (item: DraftItem) => void;
}

export const DraftItemCard = memo(function DraftItemCard({
  item,
  onToggle,
  onEdit,
}: DraftItemCardProps) {
  const { t } = useT();
  const meta = CATEGORY_META[item.type] || CATEGORY_META.general_note;
  const hasIncomplete = (item.missingFields?.length || 0) > 0;
  const target = item.targetEntry ?? null;
  const previousBalance =
    target?.outstandingMinor ?? target?.amountMinor ?? null;

  const targetNextText =
    target?.nextStatus === "paid"
      ? t("willUpdateToPaid")
      : target?.nextStatus === "partial" &&
          typeof target.nextOutstandingMinor === "number"
        ? t("willUpdateToPartial", { amount: formatRupees(target.nextOutstandingMinor) })
        : t("willUpdateToSettled");

  return (
    <div
      className={`ledger-paper rounded-2xl p-3.5 border-l-4 transition-all ${meta.borderAccent} ${
        !item.included ? "opacity-50" : ""
      } ${hasIncomplete ? "ring-2 ring-amber-400" : ""}`}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => onToggle(item.id)}
          aria-label={item.included ? "Exclude item" : "Include item"}
          className={`mt-1 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
            item.included
              ? "bg-forest-green-900 border-forest-green-900 text-white"
              : "border-deep-brown-300 bg-white"
          }`}
        >
          {item.included && <Check className="w-4 h-4" />}
        </button>

        <CategoryIcon type={item.type} size="sm" />

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap mb-1">
                <Badge variant="classic" className="text-[10px]">
                  {getCategoryLabel(item.type, t)}
                </Badge>
                {target && (
                  <Badge variant="warning" className="text-[10px]">
                    <RefreshCw className="w-2.5 h-2.5" />
                    <span>{t("updatesExistingRecord")}</span>
                  </Badge>
                )}
              </div>
              <h4 className="font-semibold text-sm text-deep-brown-900 leading-snug">
                {item.title}
              </h4>
            </div>
            <Money amountMinor={item.amountMinor} entryType={item.type} size="md" />
          </div>

          {item.description && (
            <p className="text-xs text-deep-brown-500 mt-1 line-clamp-2">{item.description}</p>
          )}

          {target && (
            <div className="mt-2 rounded-xl bg-amber-50/90 border border-amber-200 px-3 py-2 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2 text-deep-brown-700">
                <span className="font-medium truncate">
                  {t("olderRecordPrefix")}{" "}
                  <strong className="text-deep-brown-900">{target.title}</strong>
                </span>
                {previousBalance !== null && previousBalance > 0 && (
                  <span className="font-semibold text-deep-brown-800 shrink-0">
                    {formatRupees(previousBalance)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-forest-green-900">
                <ArrowRight className="w-3 h-3 shrink-0" />
                <span>{targetNextText}</span>
              </div>
            </div>
          )}

          <div className="mt-2 flex items-center justify-between gap-2">
            <DateLabel date={item.dueDate || item.entryDate} prefix={item.dueDate ? t("duePrefix") : undefined} />
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex items-center gap-1 text-xs font-medium text-saffron-600 hover:text-saffron-700 px-2 py-1 rounded-lg hover:bg-saffron-50"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{t("edit")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

