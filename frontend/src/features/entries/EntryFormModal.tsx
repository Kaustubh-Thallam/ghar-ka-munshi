import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { getCategoryLabel } from "@/components/common/CategoryIcon";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { useT } from "@/lib/i18n";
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

const ENTRY_TYPES: EntryType[] = [
  "gas_booked",
  "gas_delivered",
  "money_lent",
  "money_borrowed",
  "money_repayment",
  "bill_due",
  "bill_paid",
  "health_note",
  "document_location",
  "service_visit",
  "general_note",
];

export function EntryFormModal({
  isOpen,
  editingEntry,
  onClose,
  onSave,
}: EntryFormModalProps) {
  const { t } = useT();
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
      title={editingEntry ? t("editRecordTitle") : t("addRecordTitle")}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="entry-type" className="block text-sm font-medium text-deep-brown-800">
            {t("categoryLabel")}
          </label>
          <select
            id="entry-type"
            name="type"
            disabled={Boolean(editingEntry)}
            value={type}
            onChange={(e) => setType(e.target.value as EntryType)}
            className="w-full h-12 rounded-xl border border-deep-brown-200 bg-cream-50 px-3.5 text-deep-brown-900 disabled:opacity-60 focus:border-saffron-500 focus:bg-white"
          >
            {ENTRY_TYPES.map((entryType) => (
              <option key={entryType} value={entryType}>
                {getCategoryLabel(entryType, t)}
              </option>
            ))}
          </select>
          {editingEntry && (
            <p className="text-[11px] text-deep-brown-500">{t("categoryLockedHint")}</p>
          )}
        </div>

        <Input
          label={t("titleLabel")}
          placeholder={t("titlePlaceholder")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={t("amountLabel")}
            type="number"
            min="0"
            placeholder={t("optionalPlaceholder")}
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
          />
          <Input
            label={t("personBillerLabel")}
            placeholder={t("personPlaceholder")}
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={t("dateLabel")}
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
          />
          <Input
            label={t("dueDateLabel")}
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>

        <Input
          label={t("detailsLabel")}
          placeholder={t("detailsPlaceholder")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="flex items-center gap-2.5 pt-2">
          <Button type="button" variant="secondary" className="flex-1" disabled={saving} onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" className="flex-1" loading={saving}>
            {saving ? t("saving") : editingEntry ? t("saveChanges") : t("addRecord")}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

