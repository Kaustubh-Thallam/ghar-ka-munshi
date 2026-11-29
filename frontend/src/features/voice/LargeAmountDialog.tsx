import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { formatRupees } from "@/lib/format";

interface LargeAmountDialogProps {
  isOpen: boolean;
  amountMinor: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export function LargeAmountDialog({
  isOpen,
  amountMinor,
  onConfirm,
  onCancel,
}: LargeAmountDialogProps) {
  return (
    <ConfirmDialog
      isOpen={isOpen}
      title="Confirm Large Amount"
      description={`You recorded ${formatRupees(amountMinor)}. Please double-check that this rupee amount is correct before saving to the household ledger.`}
      confirmLabel="Yes, Amount is Right"
      cancelLabel="Let Me Edit"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

