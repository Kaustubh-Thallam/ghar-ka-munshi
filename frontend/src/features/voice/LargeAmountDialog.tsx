import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { formatRupees } from "@/lib/format";
import { useT } from "@/lib/i18n";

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
  const { t } = useT();
  return (
    <ConfirmDialog
      isOpen={isOpen}
      title={t("confirmLargeTitle")}
      description={t("confirmLargeDesc", { amount: formatRupees(amountMinor) })}
      confirmLabel={t("confirmLargeOk")}
      cancelLabel={t("confirmLargeCancel")}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

