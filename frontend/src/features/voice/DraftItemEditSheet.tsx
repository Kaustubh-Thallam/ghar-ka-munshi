import { useEffect, useState } from "react";
import { CATEGORY_META } from "@/components/common/CategoryIcon";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import type { DraftItem, EntryType } from "@/types/domain";

const DRAFT_TYPE_OPTIONS = (Object.entries(CATEGORY_META) as [EntryType, { label: string }][]).map(
  ([value, meta]) => ({ value, label: meta.label }),
);

interface DraftItemEditSheetProps {
  item: DraftItem | null;
  onClose: () => void;
  onSave: (id: string, patch: Partial<DraftItem>) => void;
}

export function DraftItemEditSheet({ item, onClose, onSave }: DraftItemEditSheetProps) {
  const [type, setType] = useState<EntryType>("general_note");
  const [title, setTitle] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!item) return;
    setType(item.type);
    setTitle(item.title);
    setAmountRupees(item.amountMinor ? String(item.amountMinor / 100) : "");
    setCounterparty(item.counterparty || "");
    setDate(item.dueDate || item.entryDate);
    setDescription(item.description || "");
  }, [item]);

  if (!item) return null;

  const isDueType = type === "bill_due";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountRupees);
    const amountMinor =
      amountRupees.trim() !== "" && Number.isFinite(numeric) ? Math.round(numeric * 100) : null;
    const trimmedDate = date || item.entryDate;

    onSave(item.id, {
      type,
      title: title.trim() || item.title,
      amountMinor,
      counterparty: counterparty.trim() || undefined,
      description: description.trim(),
      entryDate: trimmedDate,
      dueDate: isDueType ? trimmedDate : undefined,
      missingFields: [],
    });
    onClose();
  };

  return (
    <Sheet isOpen={Boolean(item)} onClose={onClose} title="Edit Draft Entry">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="draft-entry-type" className="block text-sm font-medium text-deep-brown-800">
            Type
          </label>
          <select
            id="draft-entry-type"
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value as EntryType)}
            className="w-full h-12 rounded-xl border border-deep-brown-200 bg-cream-50 px-3.5 text-deep-brown-900 focus:border-saffron-500 focus:bg-white"
          >
            {DRAFT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Amount (₹)"
            type="number"
            min="0"
            step="1"
            placeholder="Optional"
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
          />
          <Input
            label="Person / Biller"
            placeholder="Optional"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
          />
        </div>

        <Input
          label={isDueType ? "Due Date" : "Date"}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Input
          label="Note / Details"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="flex items-center gap-2.5 pt-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="flex-1">
            Apply Changes
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
