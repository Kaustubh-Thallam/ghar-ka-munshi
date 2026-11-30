import { useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import type { FamilyMember, HouseholdEntry } from "@/types/domain";

export function canMutateEntry(
  member: FamilyMember | null | undefined,
  entry: HouseholdEntry,
): boolean {
  return Boolean(
    member &&
      (member.role === "owner" ||
        member.role === "admin" ||
        (member.role !== "viewer" && entry.addedById === member.id)),
  );
}

export function getQuickSettleAction(
  entry: HouseholdEntry,
): { mode: "paid" | "settled"; label: string } | null {
  if (entry.type === "bill_due" && entry.status === "open") {
    return { mode: "paid", label: "Mark Paid" };
  }
  if (
    (entry.type === "money_borrowed" || entry.type === "money_lent") &&
    (entry.status === "open" || entry.status === "partial")
  ) {
    return { mode: "settled", label: "Mark Settled" };
  }
  return null;
}

export function useQuickSettle() {
  const { markPaid, markSettled } = useLedgerStore();
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const lockRef = useRef<string | null>(null);

  const settleEntry = async (entry: HouseholdEntry) => {
    const action = getQuickSettleAction(entry);
    if (!action || lockRef.current === entry.id) return;

    lockRef.current = entry.id;
    setSettlingId(entry.id);
    try {
      if (action.mode === "paid") {
        await markPaid(entry.id);
        toast({ message: `Marked "${entry.title}" as Paid`, variant: "success" });
      } else {
        await markSettled(entry.id);
        toast({ message: `Marked "${entry.title}" as Settled`, variant: "success" });
      }
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Could not update record",
        variant: "error",
      });
    } finally {
      lockRef.current = null;
      setSettlingId(null);
    }
  };

  return { settlingId, settleEntry };
}

interface QuickSettleButtonProps {
  entry: HouseholdEntry;
  canMutate: boolean;
  loading: boolean;
  onSettle: (entry: HouseholdEntry) => void;
}

export function QuickSettleButton({
  entry,
  canMutate,
  loading,
  onSettle,
}: QuickSettleButtonProps) {
  if (!canMutate) return null;
  const action = getQuickSettleAction(entry);
  if (!action) return null;

  return (
    <button
      type="button"
      disabled={loading}
      aria-busy={loading}
      onClick={(e) => {
        e.stopPropagation();
        if (!loading) {
          onSettle(entry);
        }
      }}
      className="inline-flex items-center gap-1 rounded-full bg-forest-green-900/10 hover:bg-forest-green-900 hover:text-white text-forest-green-900 border border-forest-green-900/20 px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 shrink-0"
    >
      {loading ? (
        <Loader2 className="w-3 h-3 animate-spin" />
      ) : (
        <CheckCircle2 className="w-3 h-3" />
      )}
      <span>{loading ? "Saving..." : action.label}</span>
    </button>
  );
}
