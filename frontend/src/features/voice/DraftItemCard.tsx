import { memo } from "react";
import { Check, Pencil } from "lucide-react";
import { CATEGORY_META, CategoryIcon } from "@/components/common/CategoryIcon";
import { DateLabel } from "@/components/common/DateLabel";
import { Money } from "@/components/common/Money";
import { Badge } from "@/components/ui/Badge";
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
  const meta = CATEGORY_META[item.type] || CATEGORY_META.general_note;
  const hasIncomplete = (item.missingFields?.length || 0) > 0;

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
              <Badge variant="classic" className="mb-1 text-[10px]">
                {meta.label}
              </Badge>
              <h4 className="font-semibold text-sm text-deep-brown-900 leading-snug">
                {item.title}
              </h4>
            </div>
            <Money amountMinor={item.amountMinor} entryType={item.type} size="md" />
          </div>

          {item.description && (
            <p className="text-xs text-deep-brown-500 mt-1 line-clamp-2">{item.description}</p>
          )}

          <div className="mt-2 flex items-center justify-between gap-2">
            <DateLabel date={item.dueDate || item.entryDate} prefix={item.dueDate ? "Due:" : undefined} />
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex items-center gap-1 text-xs font-medium text-saffron-600 hover:text-saffron-700 px-2 py-1 rounded-lg hover:bg-saffron-50"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

