import { useEffect, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import type { DraftItem } from "@/types/domain";

interface DraftItemEditSheetProps {
  item: DraftItem | null;
  onClose: () => void;
  onSave: (id: string, patch: Partial<DraftItem>) => void;
}

export function DraftItemEditSheet({ item, onClose, onSave }: DraftItemEditSheetProps) {
  const [title, setTitle] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!item) return;
    setTitle(item.title);
    setAmountRupees(item.amountMinor ? String(item.amountMinor / 100) : "");
    setDate(item.dueDate || item.entryDate);
    setDescription(item.description || "");
  }, [item]);

  if (!item) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountRupees);
    const amountMinor =
      amountRupees.trim() !== "" && Number.isFinite(numeric) ? Math.round(numeric * 100) : null;

    onSave(item.id, {
      title: title.trim() || item.title,
      amountMinor,
      description: description.trim(),
      ...(item.dueDate ? { dueDate: date } : { entryDate: date }),
    });
    onClose();
  };

  return (
    <Sheet isOpen={Boolean(item)} onClose={onClose} title="Edit Draft Entry">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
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
          label={item.dueDate ? "Due Date" : "Date"}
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

