import { useEffect, useState } from "react";
import { CATEGORY_META, getCategoryLabel } from "@/components/common/CategoryIcon";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { useT } from "@/lib/i18n";
import type { DraftItem, EntryType } from "@/types/domain";

const DRAFT_ENTRY_TYPES = Object.keys(CATEGORY_META) as EntryType[];

interface DraftItemEditSheetProps {
  item: DraftItem | null;
  onClose: () => void;
  onSave: (id: string, patch: Partial<DraftItem>) => void;
}

export function DraftItemEditSheet({ item, onClose, onSave }: DraftItemEditSheetProps) {
  const { t } = useT();
  const [type, setType] = useState<EntryType>("general_note");
  const [title, setTitle] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [updateMatchedRecord, setUpdateMatchedRecord] = useState(true);

  useEffect(() => {
    if (!item) return;
    setType(item.type);
    setTitle(item.title);
    setAmountRupees(item.amountMinor ? String(item.amountMinor / 100) : "");
    setCounterparty(item.counterparty || "");
    setDate(item.dueDate || item.entryDate);
    setDescription(item.description || "");
    setUpdateMatchedRecord(Boolean(item.targetEntry));
  }, [item]);

  if (!item) return null;

  const isDueType = type === "bill_due";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountRupees);
    const amountMinor =
      amountRupees.trim() !== "" && Number.isFinite(numeric) ? Math.round(numeric * 100) : null;
    const trimmedDate = date || item.entryDate;

    let nextTarget = item.targetEntry ? { ...item.targetEntry } : null;
    if (!updateMatchedRecord) {
      nextTarget = null;
    } else if (nextTarget && (nextTarget.type === "money_lent" || nextTarget.type === "money_borrowed")) {
      const current = nextTarget.outstandingMinor ?? nextTarget.amountMinor ?? 0;
      const deduction = amountMinor && amountMinor > 0 ? amountMinor : current;
      const rem = Math.max(0, current - deduction);
      nextTarget.nextOutstandingMinor = rem;
      nextTarget.nextStatus = rem === 0 ? "settled" : "partial";
    }

    onSave(item.id, {
      type,
      title: title.trim() || item.title,
      amountMinor,
      counterparty: counterparty.trim() || undefined,
      description: description.trim(),
      entryDate: trimmedDate,
      dueDate: isDueType ? trimmedDate : undefined,
      missingFields: [],
      targetEntry: nextTarget,
    });
    onClose();
  };

  return (
    <Sheet isOpen={Boolean(item)} onClose={onClose} title={t("editDraftTitle")}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="draft-entry-type" className="block text-sm font-medium text-deep-brown-800">
            {t("draftTypeLabel")}
          </label>
          <select
            id="draft-entry-type"
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value as EntryType)}
            className="w-full h-12 rounded-xl border border-deep-brown-200 bg-cream-50 px-3.5 text-deep-brown-900 focus:border-saffron-500 focus:bg-white"
          >
            {DRAFT_ENTRY_TYPES.map((entryType) => (
              <option key={entryType} value={entryType}>
                {getCategoryLabel(entryType, t)}
              </option>
            ))}
          </select>
        </div>

        <Input
          label={t("titleLabel")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={t("amountLabel")}
            type="number"
            min="0"
            step="1"
            placeholder={t("optionalPlaceholder")}
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
          />
          <Input
            label={t("personBillerLabel")}
            placeholder={t("optionalPlaceholder")}
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
          />
        </div>

        <Input
          label={isDueType ? t("dueDateLabel") : t("dateLabel")}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Input
          label={t("noteDetailsLabel")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        {item.targetEntry && (
          <label className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-deep-brown-800 cursor-pointer">
            <input
              type="checkbox"
              checked={updateMatchedRecord}
              onChange={(e) => setUpdateMatchedRecord(e.target.checked)}
              className="mt-0.5 rounded border-amber-400 text-forest-green-900 focus:ring-forest-green-900"
            />
            <span>
              {t("updateMatchedPrefix")} <strong>&ldquo;{item.targetEntry.title}&rdquo;</strong>{" "}
              {t("uncheckForNewHint")}
            </span>
          </label>
        )}

        <div className="flex items-center gap-2.5 pt-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" className="flex-1">
            {t("applyChanges")}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
