import { useRef, useState } from "react";
import { AlertTriangle, Bell, CheckCircle2, Clock, Flame, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { DateLabel } from "@/components/common/DateLabel";
import { Money } from "@/components/common/Money";
import { canMutateEntry } from "@/components/common/QuickSettleButton";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { useT } from "@/lib/i18n";
import type { HouseholdAlert } from "@/types/domain";

function getAlertActionMode(alert: HouseholdAlert): "paid" | "settled" | null {
  if (
    alert.kind === "overdue_bill" ||
    alert.kind === "due_today" ||
    alert.kind === "upcoming_due"
  ) {
    return "paid";
  }
  if (alert.kind === "pending_money") {
    return "settled";
  }
  return null;
}

export function useAlertSettle() {
  const { markPaid, markSettled } = useLedgerStore();
  const { t } = useT();
  const [settlingEntryId, setSettlingEntryId] = useState<string | null>(null);
  const lockRef = useRef<string | null>(null);

  const settleAlert = async (alert: HouseholdAlert) => {
    const mode = getAlertActionMode(alert);
    if (!mode || lockRef.current === alert.entryId) return;

    lockRef.current = alert.entryId;
    setSettlingEntryId(alert.entryId);
    try {
      if (mode === "paid") {
        await markPaid(alert.entryId);
        toast({ message: t("markedPaidToast", { title: alert.title }), variant: "success" });
      } else {
        await markSettled(alert.entryId);
        toast({ message: t("markedSettledToast", { title: alert.title }), variant: "success" });
      }
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Could not update record",
        variant: "error",
      });
    } finally {
      lockRef.current = null;
      setSettlingEntryId(null);
    }
  };

  return { settlingEntryId, settleAlert };
}

interface AlertRowProps {
  alert: HouseholdAlert;
  settling?: boolean;
  onSettle?: (alert: HouseholdAlert) => void;
  onOpenEntry?: (entryId: string) => void;
}

export function AlertRow({ alert, settling = false, onSettle, onOpenEntry }: AlertRowProps) {
  const { t } = useT();
  const member = useAuthStore((s) => s.member);
  const entries = useLedgerStore((s) => s.entries);

  const matchedEntry = entries.find((e) => e.id === alert.entryId);
  const canMutate = matchedEntry
    ? canMutateEntry(member, matchedEntry)
    : Boolean(member && member.role !== "viewer");
  const actionMode = canMutate ? getAlertActionMode(alert) : null;

  const statusText = (() => {
    switch (alert.kind) {
      case "overdue_bill":
        return t("alertOverdueDays", { days: alert.daysDelta });
      case "due_today":
        return t("alertDueToday");
      case "upcoming_due":
        return alert.daysDelta <= 1
          ? t("alertUpcomingTomorrow")
          : t("alertUpcomingInDays", { days: alert.daysDelta });
      case "gas_refill":
        return t("alertGasCycle", { days: alert.daysDelta });
      case "pending_money":
        return t("alertPendingDays", { days: alert.daysDelta });
    }
  })();

  const cardToneClass =
    alert.severity === "high"
      ? "border-terracotta-500/40 bg-terracotta-500/[0.04]"
      : alert.severity === "medium"
        ? "border-amber-400/50 bg-saffron-50/70"
        : "border-deep-brown-200/70 bg-cream-50";

  const badgeToneClass =
    alert.severity === "high"
      ? "bg-terracotta-500/15 text-terracotta-700"
      : alert.severity === "medium"
        ? "bg-amber-100 text-amber-800"
        : "bg-deep-brown-100 text-deep-brown-700";

  const BadgeIcon =
    alert.kind === "gas_refill"
      ? Flame
      : alert.severity === "high"
        ? AlertTriangle
        : Clock;

  return (
    <Card
      variant="ledger"
      onClick={() => onOpenEntry?.(alert.entryId)}
      className={`p-3.5 ${cardToneClass}`}
    >
      <div className="flex items-start gap-3">
        <CategoryIcon type={alert.entryType} size="md" />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold text-deep-brown-900 leading-snug truncate">
              {alert.title}
            </h3>
            <Money amountMinor={alert.amountMinor} entryType={alert.entryType} size="sm" />
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeToneClass}`}
            >
              <BadgeIcon className="w-3 h-3 shrink-0" />
              <span>{statusText}</span>
            </span>

            <div className="flex items-center gap-2 shrink-0">
              {actionMode && onSettle && (
                <button
                  type="button"
                  disabled={settling}
                  aria-busy={settling}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!settling) {
                      onSettle(alert);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-forest-green-900/10 hover:bg-forest-green-900 hover:text-white text-forest-green-900 border border-forest-green-900/20 px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 shrink-0"
                >
                  {settling ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3" />
                  )}
                  <span>
                    {settling
                      ? t("saving")
                      : actionMode === "paid"
                        ? t("markPaid")
                        : t("markSettled")}
                  </span>
                </button>
              )}
              {alert.dueDate && <DateLabel date={alert.dueDate} />}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

interface AlertsSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AlertsSheet({ isOpen, onClose }: AlertsSheetProps) {
  const { t } = useT();
  const navigate = useNavigate();
  const alerts = useLedgerStore((s) => s.alerts);
  const { settlingEntryId, settleAlert } = useAlertSettle();

  const handleOpenEntry = (entryId: string) => {
    onClose();
    navigate(`/entries?highlight=${entryId}`);
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={t("alertsTitle")}
      subtitle={t("alertsSubtitle")}
    >
      {alerts.length === 0 ? (
        <div className="py-8 px-2 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-forest-green-900/10 text-forest-green-800 flex items-center justify-center mx-auto">
            <Bell className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-deep-brown-900">{t("alertsEmpty")}</p>
          <p className="text-xs text-deep-brown-500 max-w-xs mx-auto">{t("alertsAllCaughtUp")}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {alerts.map((alert) => (
            <AlertRow
              key={alert.id}
              alert={alert}
              settling={settlingEntryId === alert.entryId}
              onSettle={(target) => void settleAlert(target)}
              onOpenEntry={handleOpenEntry}
            />
          ))}
        </div>
      )}
    </Sheet>
  );
}
