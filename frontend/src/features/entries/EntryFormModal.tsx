import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import type { EntryType, HouseholdEntry } from "@/types/domain";

interface EntryFormModalProps {
  isOpen: boolean;
  editingEntry: HouseholdEntry | null;
  onClose: () => void;
  onSave: (data: {
    type: EntryType;
    title: string;
    description: string;
    amountMinor: number | null;
    counterparty: string | null;
    entryDate: string;
    dueDate: string | null;
  }) => Promise<void> | void;
}

const ENTRY_TYPE_OPTIONS: { value: EntryType; label: string }[] = [
  { value: "gas_booked", label: "Gas Booked" },
  { value: "gas_delivered", label: "Gas Delivered" },
  { value: "money_lent", label: "Money Lent" },
  { value: "money_borrowed", label: "Money Borrowed" },
  { value: "money_repayment", label: "Money Repayment" },
  { value: "bill_due", label: "Bill Due" },
  { value: "bill_paid", label: "Bill Paid" },
  { value: "health_note", label: "Health Note" },
  { value: "document_location", label: "Document Location" },
  { value: "service_visit", label: "Service Visit" },
  { value: "general_note", label: "General Note" },
];

export function EntryFormModal({
  isOpen,
  editingEntry,
  onClose,
  onSave,
}: EntryFormModalProps) {
  const [type, setType] = useState<EntryType>("general_note");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [entryDate, setEntryDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);
  const saveLockRef = useRef(false);

  useEffect(() => {
    if (editingEntry) {
      setType(editingEntry.type);
      setTitle(editingEntry.title);
      setDescription(editingEntry.description || "");
      setAmountRupees(editingEntry.amountMinor ? String(editingEntry.amountMinor / 100) : "");
      setCounterparty(editingEntry.counterparty || "");
      setEntryDate(editingEntry.entryDate);
      setDueDate(editingEntry.dueDate || "");
    } else {
      setType("general_note");
      setTitle("");
      setDescription("");
      setAmountRupees("");
      setCounterparty("");
      setEntryDate(format(new Date(), "yyyy-MM-dd"));
      setDueDate("");
    }
  }, [editingEntry, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saveLockRef.current) return;
    const num = Number(amountRupees);
    const amountMinor =
      amountRupees.trim() !== "" && Number.isFinite(num) ? Math.round(num * 100) : null;

    saveLockRef.current = true;
    setSaving(true);
    try {
      await onSave({
        type,
        title: title.trim(),
        description: description.trim(),
        amountMinor,
        counterparty: counterparty.trim() || null,
        entryDate,
        dueDate: dueDate || null,
      });
      onClose();
    } catch {
      // Keep form open and preserve values when request fails so user can retry
    } finally {
      saveLockRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={editingEntry ? "Edit Ledger Record" : "Add New Ledger Record"}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="entry-type" className="block text-sm font-medium text-deep-brown-800">
            Category
          </label>
          <select
            id="entry-type"
            name="type"
            disabled={Boolean(editingEntry)}
            value={type}
            onChange={(e) => setType(e.target.value as EntryType)}
            className="w-full h-12 rounded-xl border border-deep-brown-200 bg-cream-50 px-3.5 text-deep-brown-900 disabled:opacity-60 focus:border-saffron-500 focus:bg-white"
          >
            {ENTRY_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {editingEntry && (
            <p className="text-[11px] text-deep-brown-500">
              Record category cannot be changed after saving.
            </p>
          )}
        </div>

        <Input
          label="Title"
          placeholder="e.g., BESCOM Electricity Bill"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Amount (₹)"
            type="number"
            min="0"
            placeholder="Optional"
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
          />
          <Input
            label="Person / Biller"
            placeholder="e.g., Ravi"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Date"
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
          />
          <Input
            label="Due Date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>

        <Input
          label="Details / Notes"
          placeholder="Where kept, instructions, or context"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="flex items-center gap-2.5 pt-2">
          <Button type="button" variant="secondary" className="flex-1" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="flex-1" loading={saving}>
            {saving ? "Saving..." : editingEntry ? "Save Changes" : "Add Record"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

