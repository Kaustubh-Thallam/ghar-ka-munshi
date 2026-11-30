import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { endpoints } from "@/api/endpoints";
import { AuthorChip } from "@/components/common/AuthorChip";
import { CATEGORY_META, CategoryIcon, getCategoryLabel } from "@/components/common/CategoryIcon";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DateLabel } from "@/components/common/DateLabel";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { Money } from "@/components/common/Money";
import {
  QuickSettleButton,
  canMutateEntry,
  useQuickSettle,
} from "@/components/common/QuickSettleButton";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { formatDateGroup, formatRupees, getEntryCategoryTab, type DateGroupLabel } from "@/lib/format";
import { useT, type TranslationKey } from "@/lib/i18n";
import type { EntryCategoryTab, HouseholdEntry } from "@/types/domain";
import { EntryFormModal } from "./EntryFormModal";

const CATEGORY_TABS: { id: EntryCategoryTab; labelKey: TranslationKey }[] = [
  { id: "all", labelKey: "tabAll" },
  { id: "money", labelKey: "tabMoney" },
  { id: "bills", labelKey: "tabBills" },
  { id: "supplies", labelKey: "tabSupplies" },
  { id: "health", labelKey: "tabHealth" },
  { id: "documents", labelKey: "tabDocuments" },
  { id: "notes", labelKey: "tabNotes" },
];

const GROUP_ORDER: DateGroupLabel[] = ["Upcoming", "Today", "Yesterday", "This Week", "Earlier"];

const GROUP_LABEL_KEYS: Record<DateGroupLabel, TranslationKey> = {
  Upcoming: "dateUpcoming",
  Today: "dateToday",
  Yesterday: "dateYesterday",
  "This Week": "dateThisWeek",
  Earlier: "dateEarlier",
};

export function EntriesPage() {
  const { t } = useT();
  const [params] = useSearchParams();
  const paramTab = params.get("tab") as EntryCategoryTab | null;
  const initialTab = paramTab || "all";
  const highlightId = params.get("highlight");

  const { member } = useAuthStore();
  const canWrite = member?.role !== "viewer";
  const canMutate = (entry: HouseholdEntry) => canMutateEntry(member, entry);
  const { settlingId, settleEntry } = useQuickSettle();

  const {
    entries,
    nextCursor,
    isLoading,
    isLoadingMore,
    hasLoaded,
    refreshLedger,
    loadMoreEntries,
    addEntry,
    updateEntry,
    markPaid,
    markSettled,
    deleteEntry,
    restoreEntry,
  } = useLedgerStore();

  useEffect(() => {
    if (!hasLoaded) {
      void refreshLedger();
    }
  }, [hasLoaded, refreshLedger]);

  const [activeTab, setActiveTab] = useState<EntryCategoryTab>(
    CATEGORY_TABS.some((tab) => tab.id === initialTab) ? initialTab : "all",
  );

  useEffect(() => {
    if (paramTab && CATEGORY_TABS.some((tab) => tab.id === paramTab)) {
      setActiveTab(paramTab);
    }
  }, [paramTab]);
  const [rawSearch, setRawSearch] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [remoteSearchItems, setRemoteSearchItems] = useState<HouseholdEntry[] | null>(null);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const searchSeqRef = useRef(0);
  const [selectedEntry, setSelectedEntry] = useState<HouseholdEntry | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<HouseholdEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HouseholdEntry | null>(null);
  const [actionPending, setActionPending] = useState<"paid" | "settled" | "delete" | null>(null);
  const actionLockRef = useRef(false);

  // 300ms search debounce + race-guarded server search fallback across paginated records
  useEffect(() => {
    const trimmed = rawSearch.trim().toLowerCase();
    const timer = window.setTimeout(() => {
      setSearchQuery(trimmed);
      if (!trimmed || !nextCursor || trimmed.length < 2) {
        searchSeqRef.current += 1;
        setIsSearchingRemote(false);
        setRemoteSearchItems(null);
        return;
      }
      const seq = ++searchSeqRef.current;
      setIsSearchingRemote(true);
      void endpoints
        .getEntriesPage({ q: trimmed, limit: 30 })
        .then((page) => {
          if (seq !== searchSeqRef.current) return;
          setRemoteSearchItems(page.items);
        })
        .catch(() => {
          if (seq !== searchSeqRef.current) return;
          setRemoteSearchItems(null);
        })
        .finally(() => {
          if (seq === searchSeqRef.current) {
            setIsSearchingRemote(false);
          }
        });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [rawSearch, nextCursor]);

  useEffect(() => {
    if (highlightId) {
      const found = entries.find((e) => e.id === highlightId);
      if (found) setSelectedEntry(found);
    }
  }, [highlightId, entries]);

  const tabCounts = useMemo(() => {
    const counts: Record<EntryCategoryTab, number> = {
      all: entries.length,
      money: 0,
      bills: 0,
      supplies: 0,
      health: 0,
      documents: 0,
      notes: 0,
    };
    entries.forEach((e) => {
      const tab = getEntryCategoryTab(e.type) as EntryCategoryTab;
      if (tab in counts) counts[tab] += 1;
    });
    return counts;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const sourceEntries = remoteSearchItems ?? entries;
    return sourceEntries.filter((entry) => {
      if (activeTab !== "all" && getEntryCategoryTab(entry.type) !== activeTab) {
        return false;
      }
      if (!searchQuery || remoteSearchItems) return true;
      return (
        entry.title.toLowerCase().includes(searchQuery) ||
        (entry.description && entry.description.toLowerCase().includes(searchQuery)) ||
        (entry.counterparty && entry.counterparty.toLowerCase().includes(searchQuery)) ||
        entry.addedByName.toLowerCase().includes(searchQuery)
      );
    });
  }, [entries, remoteSearchItems, activeTab, searchQuery]);

  const groupedEntries = useMemo(() => {
    const map = new Map<DateGroupLabel, HouseholdEntry[]>();
    GROUP_ORDER.forEach((g) => map.set(g, []));
    filteredEntries.forEach((e) => {
      const group = formatDateGroup(e.entryDate);
      map.get(group)?.push(e);
    });
    return GROUP_ORDER.map((group) => ({ group, items: map.get(group) || [] })).filter(
      (g) => g.items.length > 0,
    );
  }, [filteredEntries]);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || actionLockRef.current) return;
    const target = deleteTarget;
    actionLockRef.current = true;
    setActionPending("delete");
    try {
      await deleteEntry(target.id);
      setDeleteTarget(null);
      setSelectedEntry(null);
      toast({
        message: t("removedToast", { title: target.title }),
        variant: "info",
        actionLabel: t("restore"),
        onAction: () => {
          void restoreEntry(target.id)
            .then(() => {
              toast({ message: t("restoredToast", { title: target.title }), variant: "success" });
            })
            .catch((err) => {
              toast({
                message: err instanceof Error ? err.message : "Could not restore",
                variant: "error",
              });
            });
        },
      });
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Could not remove record",
        variant: "error",
      });
    } finally {
      actionLockRef.current = false;
      setActionPending(null);
    }
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-heading text-3xl font-bold text-deep-brown-900">
            {t("householdLedger")}
          </h1>
          <p className="text-xs text-deep-brown-500 mt-0.5">
            {t("sharedRecordsCount", { count: entries.length })}
          </p>
        </div>
        {canWrite && (
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => {
              setEditingEntry(null);
              setFormOpen(true);
            }}
          >
            {t("add")}
          </Button>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1 -mx-1 px-1">
        {CATEGORY_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all border ${
                active
                  ? "bg-deep-brown-900 text-cream-50 border-deep-brown-900 shadow-card-sm"
                  : "bg-cream-100 text-deep-brown-700 border-deep-brown-200/70 hover:bg-cream-200"
              }`}
            >
              <span>{t(tab.labelKey)}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  active ? "bg-amber-500 text-deep-brown-950" : "bg-cream-200 text-deep-brown-600"
                }`}
              >
                {tabCounts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-deep-brown-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="entries-search"
          name="search"
          type="search"
          aria-label={t("searchPlaceholder")}
          value={rawSearch}
          onChange={(e) => setRawSearch(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="w-full h-11 rounded-xl border border-deep-brown-200 bg-cream-50 pl-10 pr-10 text-sm text-deep-brown-900 placeholder:text-deep-brown-400 focus:border-saffron-500 focus:bg-white focus:ring-2 focus:ring-saffron-500/20"
        />
        {isSearchingRemote ? (
          <Loader2
            aria-label={t("searchingLedger")}
            className="w-4 h-4 text-saffron-600 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
        ) : rawSearch ? (
          <button
            type="button"
            aria-label={t("clearSearch")}
            onClick={() => setRawSearch("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-deep-brown-400 hover:text-deep-brown-800 hover:bg-cream-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </div>

      {/* Grouped Entries List */}
      {isLoading && !hasLoaded ? (
        <LoadingSkeleton variant="card" count={4} />
      ) : groupedEntries.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={t("noMatchingRecords")}
          subtitle={t("noMatchingSubtitle")}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setActiveTab("all");
                setRawSearch("");
              }}
            >
              {t("resetFilters")}
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {groupedEntries.map(({ group, items }) => (
            <section key={group} className="space-y-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-deep-brown-500">
                  {t(GROUP_LABEL_KEYS[group])}
                </h2>
                <div className="ledger-rule flex-1" />
              </div>

              <div className="space-y-2.5">
                {items.map((entry) => {
                  const meta = CATEGORY_META[entry.type] || CATEGORY_META.general_note;
                  return (
                    <Card
                      key={entry.id}
                      variant="ledger"
                      onClick={() => setSelectedEntry(entry)}
                      className={`p-3.5 border-l-4 ${meta.borderAccent}`}
                    >
                      <div className="flex items-start gap-3">
                        <CategoryIcon type={entry.type} size="md" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                                <span className="text-[11px] font-semibold text-deep-brown-500">
                                  {getCategoryLabel(entry.type, t)}
                                </span>
                                {entry.status === "paid" && (
                                  <Badge variant="success" className="text-[10px]">
                                    {t("statusPaid")}
                                  </Badge>
                                )}
                                {entry.status === "partial" && (
                                  <Badge variant="warning" className="text-[10px]">
                                    {t("statusPartial")}
                                  </Badge>
                                )}
                                {entry.status === "settled" && (
                                  <Badge variant="success" className="text-[10px]">
                                    {t("statusSettled")}
                                  </Badge>
                                )}
                              </div>
                              <h3 className="text-sm font-semibold text-deep-brown-900 leading-snug">
                                {entry.title}
                              </h3>
                            </div>
                            <div className="text-right shrink-0">
                              <Money amountMinor={entry.amountMinor} entryType={entry.type} size="md" />
                              {entry.status === "partial" &&
                                entry.outstandingMinor !== null &&
                                entry.outstandingMinor !== undefined && (
                                  <p className="text-[11px] font-medium text-amber-800">
                                    {t("leftAmount", { amount: formatRupees(entry.outstandingMinor) })}
                                  </p>
                                )}
                            </div>
                          </div>

                          {entry.description && (
                            <p className="text-xs text-deep-brown-500 mt-1 line-clamp-2">
                              {entry.description}
                            </p>
                          )}

                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <AuthorChip name={entry.addedByName} />
                            <div className="flex items-center gap-2 shrink-0">
                              <QuickSettleButton
                                entry={entry}
                                canMutate={canMutate(entry)}
                                loading={settlingId === entry.id}
                                onSettle={(target) => void settleEntry(target)}
                              />
                              <DateLabel
                                date={entry.dueDate || entry.entryDate}
                                prefix={entry.dueDate ? t("duePrefix") : undefined}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}

          {nextCursor && !remoteSearchItems && (
            <div className="pt-2 flex justify-center">
              <Button
                variant="secondary"
                size="md"
                loading={isLoadingMore}
                onClick={() =>
                  void loadMoreEntries().catch((err) => {
                    toast({
                      message: err instanceof Error ? err.message : "Could not load more records",
                      variant: "error",
                    });
                  })
                }
              >
                {isLoadingMore ? t("loadingMore") : t("loadMore")}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Entry Detail Bottom Sheet */}
      <Sheet
        isOpen={Boolean(selectedEntry)}
        onClose={() => {
          if (actionPending === null) setSelectedEntry(null);
        }}
        title={selectedEntry?.title}
        subtitle={
          selectedEntry
            ? `${getCategoryLabel(selectedEntry.type, t)} • ${t("addedBy", { name: selectedEntry.addedByName })}`
            : undefined
        }
      >
        {selectedEntry && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl bg-cream-200/60 p-4 border border-deep-brown-100">
              <div className="flex items-center gap-3">
                <CategoryIcon type={selectedEntry.type} size="lg" />
                <div>
                  <DateLabel
                    date={selectedEntry.dueDate || selectedEntry.entryDate}
                    prefix={selectedEntry.dueDate ? t("duePrefix") : t("recordedPrefix")}
                  />
                  {selectedEntry.counterparty && (
                    <p className="text-sm font-semibold text-deep-brown-900 mt-0.5">
                      {selectedEntry.counterparty}
                    </p>
                  )}
                </div>
              </div>
              <Money
                amountMinor={selectedEntry.amountMinor}
                entryType={selectedEntry.type}
                size="lg"
              />
            </div>

            {selectedEntry.description && (
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-deep-brown-500">
                  {t("notesLabel")}
                </p>
                <p className="text-sm text-deep-brown-800 leading-relaxed">
                  {selectedEntry.description}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-2">
              {canMutate(selectedEntry) &&
                selectedEntry.type === "bill_due" &&
                selectedEntry.status === "open" && (
                <Button
                  variant="forest"
                  size="md"
                  className="flex-1"
                  loading={actionPending === "paid"}
                  disabled={actionPending !== null}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  onClick={() => {
                    if (actionLockRef.current) return;
                    const entry = selectedEntry;
                    actionLockRef.current = true;
                    setActionPending("paid");
                    void markPaid(entry.id)
                      .then(() => {
                        setSelectedEntry(null);
                        toast({
                          message: t("markedPaidToast", { title: entry.title }),
                          variant: "success",
                        });
                      })
                      .catch((err) => {
                        toast({
                          message: err instanceof Error ? err.message : "Could not update",
                          variant: "error",
                        });
                      })
                      .finally(() => {
                        actionLockRef.current = false;
                        setActionPending(null);
                      });
                  }}
                >
                  {actionPending === "paid" ? t("updatingShort") : t("markPaid")}
                </Button>
              )}

              {canMutate(selectedEntry) &&
                (selectedEntry.type === "money_lent" ||
                  selectedEntry.type === "money_borrowed") &&
                (selectedEntry.status === "open" || selectedEntry.status === "partial") && (
                  <Button
                    variant="forest"
                    size="md"
                    className="flex-1"
                    loading={actionPending === "settled"}
                    disabled={actionPending !== null}
                    icon={<CheckCircle2 className="w-4 h-4" />}
                    onClick={() => {
                      if (actionLockRef.current) return;
                      const entry = selectedEntry;
                      actionLockRef.current = true;
                      setActionPending("settled");
                      void markSettled(entry.id)
                        .then(() => {
                          setSelectedEntry(null);
                          toast({
                            message: t("markedSettledToast", { title: entry.title }),
                            variant: "success",
                          });
                        })
                        .catch((err) => {
                          toast({
                            message: err instanceof Error ? err.message : "Could not update",
                            variant: "error",
                          });
                        })
                        .finally(() => {
                          actionLockRef.current = false;
                          setActionPending(null);
                        });
                    }}
                  >
                    {actionPending === "settled" ? t("settlingShort") : t("markSettled")}
                  </Button>
                )}

              {canMutate(selectedEntry) && (
                <>
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={actionPending !== null}
                    icon={<Pencil className="w-4 h-4" />}
                    onClick={() => {
                      setEditingEntry(selectedEntry);
                      setSelectedEntry(null);
                      setFormOpen(true);
                    }}
                  >
                    {t("edit")}
                  </Button>

                  <Button
                    variant="destructive"
                    size="md"
                    disabled={actionPending !== null}
                    icon={<Trash2 className="w-4 h-4" />}
                    onClick={() => setDeleteTarget(selectedEntry)}
                  >
                    {t("delete")}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </Sheet>

      <EntryFormModal
        isOpen={formOpen}
        editingEntry={editingEntry}
        onClose={() => {
          setFormOpen(false);
          setEditingEntry(null);
        }}
        onSave={async (data) => {
          try {
            if (editingEntry) {
              await updateEntry(editingEntry.id, data);
              toast({ message: t("recordUpdatedToast"), variant: "success" });
            } else {
              await addEntry({
                ...data,
                largeAmountAcknowledged: true,
              });
              toast({ message: t("addedToLedgerToast"), variant: "success" });
            }
          } catch (err) {
            toast({
              message:
                err instanceof Error
                  ? err.message
                  : editingEntry
                    ? "Could not update record"
                    : "Could not add record",
              variant: "error",
            });
            throw err;
          }
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={t("confirmDeleteTitle")}
        description={t("confirmDeleteDesc", { title: deleteTarget?.title ?? "" })}
        confirmLabel={actionPending === "delete" ? t("removing") : t("remove")}
        cancelLabel={t("cancel")}
        destructive
        loading={actionPending === "delete"}
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

