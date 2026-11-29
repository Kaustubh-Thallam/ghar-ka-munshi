import { create } from "zustand";
import { format } from "date-fns";
import { endpoints } from "@/api/endpoints";
import type { AskMessage, BriefingSummary, EntryType, HouseholdEntry } from "@/types/domain";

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

interface LedgerState {
  entries: HouseholdEntry[];
  askHistory: AskMessage[];
  briefing: BriefingSummary;
  isLoading: boolean;
  hasLoaded: boolean;
  refreshLedger: () => Promise<void>;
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
  regenerateBriefing: () => Promise<BriefingSummary>;
}

export const useLedgerStore = create<LedgerState>((set) => ({
  entries: [],
  askHistory: [],
  briefing: EMPTY_BRIEFING,
  isLoading: false,
  hasLoaded: false,

  refreshLedger: async () => {
    set({ isLoading: true });
    try {
      const [entries, briefing] = await Promise.all([
        endpoints.getEntries(),
        endpoints.getBriefing(),
      ]);
      set({ entries, briefing, isLoading: false, hasLoaded: true });
    } catch {
      set({ isLoading: false });
    }
  },

  resetLedger: () =>
    set({
      entries: [],
      askHistory: [],
      briefing: EMPTY_BRIEFING,
      isLoading: false,
      hasLoaded: false,
    }),

  addEntry: async (entry) => {
    const created = await endpoints.createEntry(entry);
    const [entries, briefing] = await Promise.all([
      endpoints.getEntries(),
      endpoints.getBriefing(),
    ]);
    set({ entries, briefing, hasLoaded: true });
    return created;
  },

  updateEntry: async (id, patch) => {
    const updated = await endpoints.updateEntry(id, patch);
    const [entries, briefing] = await Promise.all([
      endpoints.getEntries(),
      endpoints.getBriefing(),
    ]);
    set({ entries, briefing });
    return updated;
  },

  markPaid: async (id) => {
    await endpoints.updateEntry(id, { status: "paid" });
    const [entries, briefing] = await Promise.all([
      endpoints.getEntries(),
      endpoints.getBriefing(),
    ]);
    set({ entries, briefing });
  },

  markSettled: async (id) => {
    await endpoints.updateEntry(id, { status: "settled" });
    const [entries, briefing] = await Promise.all([
      endpoints.getEntries(),
      endpoints.getBriefing(),
    ]);
    set({ entries, briefing });
  },

  deleteEntry: async (id) => {
    await endpoints.deleteEntry(id);
    const [entries, briefing] = await Promise.all([
      endpoints.getEntries(),
      endpoints.getBriefing(),
    ]);
    set({ entries, briefing });
  },

  restoreEntry: async (id) => {
    await endpoints.restoreEntry(id);
    const [entries, briefing] = await Promise.all([
      endpoints.getEntries(),
      endpoints.getBriefing(),
    ]);
    set({ entries, briefing });
  },

  undoLastBatch: async () => {
    const undone = await endpoints.undoLastEntry();
    const [entries, briefing] = await Promise.all([
      endpoints.getEntries(),
      endpoints.getBriefing(),
    ]);
    set({ entries, briefing });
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

  regenerateBriefing: async () => {
    const updated = await endpoints.generateBriefing();
    set({ briefing: updated });
    return updated;
  },
}));
