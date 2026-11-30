import { create } from "zustand";
import { format } from "date-fns";
import { endpoints } from "@/api/endpoints";
import { usePrefsStore } from "@/hooks/stores/prefsStore";
import { syncAutoUiLanguage } from "@/lib/i18n";
import type {
  AskMessage,
  BriefingSummary,
  EntryType,
  HouseholdAlert,
  HouseholdEntry,
} from "@/types/domain";

const EMPTY_BRIEFING: BriefingSummary = {
  id: "brf-initial",
  date: format(new Date(), "yyyy-MM-dd"),
  summaryText: "Loading your family briefing...",
  tts: null,
  stats: {
    dueCount: 0,
    overdueCount: 0,
    receivableMinor: 0,
    gasDaysAgo: null,
  },
};

const DEFAULT_PAGE_SIZE = 30;
let inflightRefresh: Promise<void> | null = null;

interface LedgerState {
  entries: HouseholdEntry[];
  nextCursor: string | null;
  askHistory: AskMessage[];
  briefing: BriefingSummary;
  alerts: HouseholdAlert[];
  isAlertsOpen: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasLoaded: boolean;
  openAlerts: () => void;
  closeAlerts: () => void;
  refreshLedger: () => Promise<void>;
  loadMoreEntries: () => Promise<void>;
  resetLedger: () => void;
  addEntry: (entry: {
    type: EntryType;
    title: string;
    description?: string;
    amountMinor?: number | null;
    counterparty?: string | null;
    entryDate?: string;
    dueDate?: string | null;
    largeAmountAcknowledged?: boolean;
  }) => Promise<HouseholdEntry>;
  updateEntry: (
    id: string,
    patch: {
      type?: EntryType;
      title?: string;
      description?: string;
      amountMinor?: number | null;
      counterparty?: string | null;
      entryDate?: string;
      dueDate?: string | null;
      status?: "paid" | "settled" | "pending" | "partial" | "due" | "info";
    },
  ) => Promise<HouseholdEntry>;
  markPaid: (id: string) => Promise<void>;
  markSettled: (id: string) => Promise<void>;
  deleteEntry: (id: string) => Promise<void>;
  restoreEntry: (id: string) => Promise<void>;
  undoLastBatch: () => Promise<{ undoneTitle: string; count: number }>;
  askLedger: (question: string, languageHint?: string) => Promise<AskMessage>;
  recordAskMessage: (msg: AskMessage) => void;
  regenerateBriefing: () => Promise<BriefingSummary>;
}

function getBriefingLangOverride(): string | undefined {
  const { replyLanguage, uiLanguage } = usePrefsStore.getState();
  return replyLanguage === "auto" ? uiLanguage : undefined;
}

function syncBriefingBackground(set: (partial: Partial<LedgerState>) => void) {
  void Promise.allSettled([
    endpoints.getBriefing(getBriefingLangOverride()),
    endpoints.getAlerts(),
  ]).then(
    ([briefingRes, alertsRes]) => {
      const patch: Partial<LedgerState> = {};
      if (briefingRes.status === "fulfilled") {
        patch.briefing = briefingRes.value;
      }
      if (alertsRes.status === "fulfilled") {
        patch.alerts = alertsRes.value.alerts;
      }
      if (Object.keys(patch).length > 0) {
        set(patch);
      }
    },
  );
}

export const useLedgerStore = create<LedgerState>((set, get) => ({
  entries: [],
  nextCursor: null,
  askHistory: [],
  briefing: EMPTY_BRIEFING,
  alerts: [],
  isAlertsOpen: false,
  isLoading: false,
  isLoadingMore: false,
  hasLoaded: false,

  openAlerts: () => set({ isAlertsOpen: true }),
  closeAlerts: () => set({ isAlertsOpen: false }),

  refreshLedger: () => {
    if (inflightRefresh) return inflightRefresh;
    set({ isLoading: true });
    inflightRefresh = Promise.all([
      endpoints.getEntriesPage({ limit: DEFAULT_PAGE_SIZE }),
      endpoints.getBriefing(getBriefingLangOverride()),
      endpoints.getAlerts().catch(() => ({ date: "", alerts: [] as HouseholdAlert[] })),
    ])
      .then(([page, briefing, alertsRes]) => {
        set({
          entries: page.items,
          nextCursor: page.nextCursor,
          briefing,
          alerts: alertsRes.alerts,
          isLoading: false,
          hasLoaded: true,
        });
      })
      .catch(() => {
        set({ isLoading: false });
      })
      .finally(() => {
        inflightRefresh = null;
      });
    return inflightRefresh;
  },

  loadMoreEntries: async () => {
    const { nextCursor, isLoadingMore } = get();
    if (!nextCursor || isLoadingMore) return;
    set({ isLoadingMore: true });
    try {
      const page = await endpoints.getEntriesPage({
        cursor: nextCursor,
        limit: DEFAULT_PAGE_SIZE,
      });
      set((state) => {
        const seen = new Set(state.entries.map((e) => e.id));
        const appended = page.items.filter((item) => !seen.has(item.id));
        return {
          entries: [...state.entries, ...appended],
          nextCursor: page.nextCursor,
          isLoadingMore: false,
        };
      });
    } catch (err) {
      set({ isLoadingMore: false });
      throw err;
    }
  },

  resetLedger: () => {
    inflightRefresh = null;
    set({
      entries: [],
      nextCursor: null,
      askHistory: [],
      briefing: EMPTY_BRIEFING,
      alerts: [],
      isAlertsOpen: false,
      isLoading: false,
      isLoadingMore: false,
      hasLoaded: false,
    });
  },

  addEntry: async (entry) => {
    const created = await endpoints.createEntry(entry);
    set((state) => ({
      entries: [created, ...state.entries.filter((e) => e.id !== created.id)],
      hasLoaded: true,
    }));
    syncBriefingBackground(set);
    return created;
  },

  updateEntry: async (id, patch) => {
    const prevEntries = get().entries;
    set({
      entries: prevEntries.map((item) =>
        item.id === id
          ? {
              ...item,
              ...patch,
              status:
                patch.status === "paid" || patch.status === "settled" || patch.status === "partial"
                  ? patch.status
                  : item.status,
            }
          : item,
      ),
    });
    try {
      const updated = await endpoints.updateEntry(id, patch);
      set((state) => ({
        entries: state.entries.map((item) => (item.id === id ? updated : item)),
      }));
      syncBriefingBackground(set);
      return updated;
    } catch (err) {
      set({ entries: prevEntries });
      throw err;
    }
  },

  markPaid: async (id) => {
    const prevEntries = get().entries;
    const prevAlerts = get().alerts;
    set({
      entries: prevEntries.map((item) => (item.id === id ? { ...item, status: "paid" } : item)),
      alerts: prevAlerts.filter((alert) => alert.entryId !== id),
    });
    try {
      const updated = await endpoints.updateEntry(id, { status: "paid" });
      set((state) => ({
        entries: state.entries.map((item) => (item.id === id ? updated : item)),
      }));
      syncBriefingBackground(set);
    } catch (err) {
      set({ entries: prevEntries, alerts: prevAlerts });
      throw err;
    }
  },

  markSettled: async (id) => {
    const prevEntries = get().entries;
    const prevAlerts = get().alerts;
    set({
      entries: prevEntries.map((item) =>
        item.id === id ? { ...item, status: "settled", outstandingMinor: 0 } : item,
      ),
      alerts: prevAlerts.filter((alert) => alert.entryId !== id),
    });
    try {
      const updated = await endpoints.updateEntry(id, { status: "settled" });
      set((state) => ({
        entries: state.entries.map((item) => (item.id === id ? updated : item)),
      }));
      syncBriefingBackground(set);
    } catch (err) {
      set({ entries: prevEntries, alerts: prevAlerts });
      throw err;
    }
  },

  deleteEntry: async (id) => {
    const prevEntries = get().entries;
    const prevAlerts = get().alerts;
    set({
      entries: prevEntries.filter((item) => item.id !== id),
      alerts: prevAlerts.filter((alert) => alert.entryId !== id),
    });
    try {
      await endpoints.deleteEntry(id);
      syncBriefingBackground(set);
    } catch (err) {
      set({ entries: prevEntries, alerts: prevAlerts });
      throw err;
    }
  },

  restoreEntry: async (id) => {
    const restored = await endpoints.restoreEntry(id);
    set((state) => ({
      entries: [restored, ...state.entries.filter((item) => item.id !== restored.id)],
    }));
    syncBriefingBackground(set);
  },

  undoLastBatch: async () => {
    const undone = await endpoints.undoLastEntry();
    const undoneIds = new Set(undone.entries.map((e) => e.id));
    set((state) => ({
      entries: state.entries.filter((e) => !undoneIds.has(e.id)),
    }));
    syncBriefingBackground(set);
    return {
      undoneTitle: undone.undoneTitle,
      count: undone.entries.length,
    };
  },

  askLedger: async (question, languageHint) => {
    const res = await endpoints.askQuestion({
      question,
      ...(languageHint ? { languageHint } : {}),
    });
    if (syncAutoUiLanguage(res.language)) {
      syncBriefingBackground(set);
    }
    const msg: AskMessage = {
      id: `ask-${Date.now()}`,
      question,
      answerText: res.answerText,
      citedEntries: res.citedEntries,
      tts: res.tts,
      createdAt: new Date().toISOString(),
    };
    set((state) => ({
      askHistory: [...state.askHistory, msg],
    }));
    return msg;
  },

  recordAskMessage: (msg) => {
    set((state) => ({
      askHistory: [...state.askHistory, msg],
    }));
  },

  regenerateBriefing: async () => {
    const updated = await endpoints.generateBriefing(getBriefingLangOverride());
    set({ briefing: updated });
    return updated;
  },
}));
