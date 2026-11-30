import { format } from "date-fns";
import { API_BASE, apiClient, setAuthToken } from "./client";
import type {
  BriefingSummary,
  DraftItem,
  EntryType,
  FamilyMember,
  Household,
  HouseholdEntry,
  MemberRole,
  TtsAsset,
  VoiceTurnResult,
} from "@/types/domain";

// Backend DTO shapes (authoritative @gkm/shared contract)
interface BackendMemberDTO {
  id: string;
  displayName: string;
  role: MemberRole;
  replyLanguage: string;
  fontScale: number;
  hasPin: boolean;
}

interface BackendHouseholdDTO {
  id: string;
  name: string;
  inviteCode: string;
  timezone: string;
  gasCycleDays: number;
}

interface BackendTtsDTO {
  id: string;
  url: string;
  expiresAt: string;
  language: string;
}

interface BackendEntryDTO {
  id: string;
  type: EntryType;
  category: string;
  status: "pending" | "partial" | "settled" | "due" | "paid" | "info";
  isOverdue: boolean;
  title: string;
  contactName: string | null;
  amountMinor: number | null;
  outstandingMinor: number | null;
  eventDate: string | null;
  dueDate: string | null;
  attributes: Record<string, unknown>;
  notes: string | null;
  language: string;
  createdBy: { memberId: string; displayName: string };
  createdAt: string;
}

interface BackendCaptureTargetPreviewDTO {
  entryId: string;
  title: string;
  type: EntryType;
  status: string;
  contactName: string | null;
  amountMinor: number | null;
  outstandingMinor: number | null;
  entryDate: string | null;
  dueDate: string | null;
  nextStatus: string;
  nextOutstandingMinor: number | null;
}

interface BackendCaptureItemDTO {
  id: string;
  position: number;
  included: boolean;
  type: EntryType;
  category: string;
  title: string;
  contactName: string | null;
  amountMinor: number | null;
  eventDate: string | null;
  dueDate: string | null;
  attributes: Record<string, unknown>;
  notes: string | null;
  missingFields: string[];
  requiresLargeAmountAck: boolean;
  targetEntry?: BackendCaptureTargetPreviewDTO | null;
}

interface BackendCaptureDTO {
  id: string;
  status: string;
  transcript: string;
  language: string;
  readBackText: string;
  clarificationQuestion: string | null;
  items: BackendCaptureItemDTO[];
  expiresAt: string;
}

interface BackendSummaryDTO {
  dueToday: number;
  overdue: number;
  owedToUsMinor: number;
  weOweMinor: number;
  daysSinceGas: number | null;
}

interface BackendBriefingDTO {
  briefingDate: string;
  language: string;
  text: string;
  items: { kind: string; entryId: string | null; text: string }[];
  tts: BackendTtsDTO | null;
}

type BackendVoiceTurnResult = {
  turnId: string;
  transcript: string;
  language: string;
  replyText: string;
  tts: BackendTtsDTO | null;
} & (
  | { kind: "capture_created"; capture: BackendCaptureDTO }
  | { kind: "capture_updated"; capture: BackendCaptureDTO }
  | { kind: "capture_confirmed"; captureId: string; entries: BackendEntryDTO[] }
  | { kind: "capture_cancelled"; captureId: string }
  | { kind: "needs_large_amount_ack"; capture: BackendCaptureDTO }
  | {
      kind: "answer";
      answer: {
        questionText: string;
        answerText: string;
        language: string;
        citedEntries: BackendEntryDTO[];
        grounded: boolean;
        tts: BackendTtsDTO | null;
      };
    }
  | { kind: "undo_done"; entries: BackendEntryDTO[] }
  | { kind: "briefing"; briefing: BackendBriefingDTO }
  | { kind: "not_understood" }
);

function mapTts(dto: BackendTtsDTO | null | undefined): TtsAsset | null {
  if (!dto) return null;
  const ttsPathMatch = dto.url.match(/\/tts\/[^?#]+\/audio(?:\?.*)?$/);
  const resolvedUrl = ttsPathMatch ? `${API_BASE}${ttsPathMatch[0]}` : dto.url;
  return {
    id: dto.id,
    audioUrl: resolvedUrl,
    languageCode: dto.language,
  };
}

function mapMember(dto: {
  id: string;
  displayName: string;
  role: MemberRole;
  replyLanguage?: string;
  fontScale?: number;
  hasPin?: boolean;
}): FamilyMember {
  return {
    id: dto.id,
    name: dto.displayName,
    role: dto.role,
    replyLanguage: dto.replyLanguage ?? "auto",
    ...(dto.fontScale !== undefined ? { fontScale: dto.fontScale } : {}),
    ...(dto.hasPin !== undefined ? { hasPin: dto.hasPin } : {}),
  };
}

function mapHousehold(dto: {
  id: string;
  name: string;
  inviteCode: string;
  timezone?: string;
  gasCycleDays?: number;
}): Household {
  return {
    id: dto.id,
    name: dto.name,
    inviteCode: dto.inviteCode,
    ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
    ...(dto.gasCycleDays !== undefined ? { gasCycleDays: dto.gasCycleDays } : {}),
  };
}

function mapEntryStatus(status: BackendEntryDTO["status"]): HouseholdEntry["status"] {
  if (status === "paid" || status === "settled" || status === "partial") {
    return status;
  }
  return "open";
}

function mapEntry(dto: BackendEntryDTO): HouseholdEntry {
  const localDate = dto.eventDate || dto.dueDate || dto.createdAt.slice(0, 10);
  return {
    id: dto.id,
    type: dto.type,
    title: dto.title,
    ...(dto.notes ? { description: dto.notes } : {}),
    amountMinor: dto.amountMinor,
    outstandingMinor: dto.outstandingMinor,
    counterparty: dto.contactName,
    entryDate: localDate,
    dueDate: dto.dueDate,
    status: mapEntryStatus(dto.status),
    backendStatus: dto.status,
    isOverdue: dto.isOverdue,
    addedById: dto.createdBy.memberId,
    addedByName: dto.createdBy.displayName,
    sourceLanguage: dto.language,
    createdAt: dto.createdAt,
  };
}

function mapCaptureItem(dto: BackendCaptureItemDTO): DraftItem {
  const fallbackToday = format(new Date(), "yyyy-MM-dd");
  return {
    id: dto.id,
    type: dto.type,
    title: dto.title,
    ...(dto.notes ? { description: dto.notes } : {}),
    amountMinor: dto.amountMinor,
    counterparty: dto.contactName,
    entryDate: dto.eventDate || dto.dueDate || fallbackToday,
    dueDate: dto.dueDate,
    included: dto.included,
    needsLargeAmountAck: dto.requiresLargeAmountAck,
    missingFields: dto.missingFields,
    ...(dto.targetEntry ? { targetEntry: dto.targetEntry } : {}),
  };
}

function mapBriefing(
  dto: BackendBriefingDTO,
  stats: EntriesSummaryResponse,
): BriefingSummary {
  return {
    id: `brf-${dto.briefingDate}`,
    date: dto.briefingDate,
    summaryText: dto.text,
    tts: mapTts(dto.tts),
    stats: {
      dueCount: stats.dueCount,
      overdueCount: stats.overdueCount,
      receivableMinor: stats.receivableMinor,
      gasDaysAgo: stats.gasDaysAgo,
    },
  };
}

function mapVoiceTurnResult(dto: BackendVoiceTurnResult): VoiceTurnResult {
  const base = {
    transcript: dto.transcript,
    detectedLanguage: dto.language,
    replyText: dto.replyText,
    tts: mapTts(dto.tts),
  };

  switch (dto.kind) {
    case "capture_created":
    case "capture_updated":
    case "needs_large_amount_ack":
      return {
        ...base,
        kind: dto.kind,
        captureId: dto.capture.id,
        readBackText: dto.capture.readBackText,
        draftItems: dto.capture.items.map(mapCaptureItem),
      };
    case "capture_confirmed":
      return {
        ...base,
        kind: "capture_confirmed",
        captureId: dto.captureId,
        savedCount: dto.entries.length,
        entries: dto.entries.map(mapEntry),
      };
    case "capture_cancelled":
      return {
        ...base,
        kind: "capture_cancelled",
        captureId: dto.captureId,
      };
    case "answer":
      return {
        ...base,
        kind: "answer",
        answerText: dto.answer.answerText,
        citedEntries: dto.answer.citedEntries.map(mapEntry),
        tts: mapTts(dto.answer.tts) ?? base.tts,
      };
    case "undo_done":
      return {
        ...base,
        kind: "undo_done",
        entries: dto.entries.map(mapEntry),
        undoneTitle: dto.entries[0]?.title ?? "Last entry",
      };
    case "briefing":
      return {
        ...base,
        kind: "briefing",
        readBackText: dto.briefing.text,
        tts: mapTts(dto.briefing.tts) ?? base.tts,
      };
    case "not_understood":
      return {
        ...base,
        kind: "not_understood",
      };
  }
}

export interface MeResponse {
  household: Household;
  member: FamilyMember;
  members?: FamilyMember[];
}

export interface HouseholdLookupResponse {
  household: Household;
  members: FamilyMember[];
}

export interface EntriesSummaryResponse {
  dueCount: number;
  overdueCount: number;
  receivableMinor: number;
  weOweMinor: number;
  gasDaysAgo: number | null;
}

export const endpoints = {
  createHousehold: async (payload: {
    householdName: string;
    memberName: string;
    replyLanguage: string;
    pin: string;
  }): Promise<MeResponse> => {
    const res = await apiClient.post<{
      household: BackendHouseholdDTO;
      member: BackendMemberDTO;
      token?: string;
    }>(
      "/households",
      {
        householdName: payload.householdName,
        displayName: payload.memberName,
        pin: payload.pin,
        replyLanguage: payload.replyLanguage,
      },
      { skipUnauthorizedHandler: true },
    );
    if (res.token) setAuthToken(res.token);
    const member = mapMember(res.member);
    return {
      household: mapHousehold(res.household),
      member,
      members: [member],
    };
  },

  previewInvite: async (code: string) => {
    const res = await apiClient.get<{ householdName: string; inviteCode: string }>(
      `/invites/${encodeURIComponent(code)}/preview`,
      { skipUnauthorizedHandler: true },
    );
    return { householdName: res.householdName, inviteCode: res.inviteCode };
  },

  joinHousehold: async (payload: {
    code: string;
    memberName: string;
    role?: "admin" | "member" | "viewer";
    pin?: string;
    replyLanguage?: string;
  }): Promise<MeResponse> => {
    const res = await apiClient.post<{
      household: BackendHouseholdDTO;
      member: BackendMemberDTO;
      token?: string;
    }>(
      "/households/join",
      {
        code: payload.code,
        displayName: payload.memberName,
        role: payload.role ?? "member",
        ...(payload.pin ? { pin: payload.pin } : {}),
        ...(payload.replyLanguage ? { replyLanguage: payload.replyLanguage } : {}),
      },
      { skipUnauthorizedHandler: true },
    );
    if (res.token) setAuthToken(res.token);
    return {
      household: mapHousehold(res.household),
      member: mapMember(res.member),
    };
  },

  lookupMembers: async (code: string): Promise<HouseholdLookupResponse> => {
    const res = await apiClient.get<{
      household: { id: string; name: string; inviteCode: string };
      members: { id: string; displayName: string; role: MemberRole; hasPin: boolean }[];
    }>(`/households/lookup?code=${encodeURIComponent(code)}`, { skipUnauthorizedHandler: true });
    return {
      household: mapHousehold(res.household),
      members: res.members.map(mapMember),
    };
  },

  login: async (payload: {
    householdId: string;
    memberId: string;
    pin?: string;
  }): Promise<MeResponse> => {
    const res = await apiClient.post<{
      household: BackendHouseholdDTO;
      member: BackendMemberDTO;
      token?: string;
    }>(
      "/auth/login",
      {
        householdId: payload.householdId,
        memberId: payload.memberId,
        ...(payload.pin ? { pin: payload.pin } : {}),
      },
      { skipUnauthorizedHandler: true },
    );
    if (res.token) setAuthToken(res.token);
    return {
      household: mapHousehold(res.household),
      member: mapMember(res.member),
    };
  },

  logout: async () => {
    try {
      await apiClient.post<void>("/auth/logout", undefined, { skipUnauthorizedHandler: true });
    } finally {
      setAuthToken(null);
    }
  },

  getMe: async (): Promise<MeResponse> => {
    const res = await apiClient.get<{
      household: BackendHouseholdDTO;
      member: BackendMemberDTO;
      members: BackendMemberDTO[];
    }>("/me", { skipUnauthorizedHandler: true });
    return {
      household: mapHousehold(res.household),
      member: mapMember(res.member),
      members: res.members.map(mapMember),
    };
  },

  updateMe: async (payload: {
    replyLanguage?: string;
    fontScale?: number;
    displayName?: string;
  }): Promise<FamilyMember> => {
    const res = await apiClient.patch<BackendMemberDTO>("/me", payload);
    return mapMember(res);
  },

  voiceTurn: async (formData: FormData): Promise<VoiceTurnResult> => {
    const res = await apiClient.post<BackendVoiceTurnResult>("/voice/turns", formData, {
      timeoutMs: 35000,
    });
    return mapVoiceTurnResult(res);
  },

  textTurn: async (payload: {
    text: string;
    mode: "auto" | "capture" | "ask";
    activeCaptureId?: string | null;
    languageHint?: string;
  }): Promise<VoiceTurnResult> => {
    const res = await apiClient.post<BackendVoiceTurnResult>(
      "/voice/turns/text",
      {
        text: payload.text,
        context: {
          mode: payload.mode,
          activeCaptureId: payload.activeCaptureId ?? null,
          languageHint: payload.languageHint ?? "auto",
        },
      },
      { timeoutMs: 25000 },
    );
    return mapVoiceTurnResult(res);
  },

  editCapture: async (captureId: string, payload: { items: DraftItem[] }): Promise<VoiceTurnResult> => {
    const res = await apiClient.patch<BackendCaptureDTO>(`/captures/${captureId}`, {
      items: payload.items.map((item) => ({
        id: item.id,
        included: item.included,
        type: item.type,
        title: item.title,
        contactName: item.counterparty ?? null,
        amountMinor: item.amountMinor ?? null,
        eventDate: item.type === "bill_due" ? null : item.entryDate || null,
        dueDate: item.type === "bill_due" ? item.dueDate || item.entryDate || null : null,
        notes: item.description ?? null,
        targetEntryId: item.targetEntry ? item.targetEntry.entryId : null,
      })),
    });
    return {
      kind: "capture_updated",
      captureId: res.id,
      transcript: res.transcript,
      detectedLanguage: res.language,
      readBackText: res.readBackText,
      tts: null,
      draftItems: res.items.map(mapCaptureItem),
    };
  },

  confirmCapture: async (
    captureId: string,
    payload?: { acknowledgeLargeAmounts?: boolean },
  ): Promise<VoiceTurnResult> => {
    const res = await apiClient.post<{
      entries: BackendEntryDTO[];
      replyText: string;
      tts: BackendTtsDTO | null;
    }>(`/captures/${captureId}/confirm`, {
      largeAmountAcknowledged: Boolean(payload?.acknowledgeLargeAmounts),
    });
    return {
      kind: "capture_confirmed",
      captureId,
      replyText: res.replyText,
      tts: mapTts(res.tts),
      savedCount: res.entries.length,
      entries: res.entries.map(mapEntry),
    };
  },

  cancelCapture: async (captureId: string): Promise<VoiceTurnResult> => {
    const res = await apiClient.post<{ captureId: string }>(`/captures/${captureId}/cancel`);
    return {
      kind: "capture_cancelled",
      captureId: res.captureId,
      tts: null,
    };
  },

  getEntriesPage: async (params?: {
    category?: string;
    q?: string;
    cursor?: string | null;
    limit?: number;
  }): Promise<{ items: HouseholdEntry[]; nextCursor: string | null }> => {
    const query = new URLSearchParams();
    if (params?.category && params.category !== "all") {
      query.set("category", params.category === "notes" ? "general" : params.category);
    }
    if (params?.q) query.set("q", params.q);
    if (params?.cursor) query.set("cursor", params.cursor);
    query.set("limit", String(params?.limit ?? 30));
    const qs = query.toString();
    const res = await apiClient.getEnvelope<BackendEntryDTO[]>(`/entries${qs ? `?${qs}` : ""}`);
    return {
      items: res.data.map(mapEntry),
      nextCursor: res.meta?.nextCursor ?? null,
    };
  },

  getEntries: async (params?: { category?: string; q?: string }): Promise<HouseholdEntry[]> => {
    const query = new URLSearchParams();
    if (params?.category && params.category !== "all") {
      query.set("category", params.category === "notes" ? "general" : params.category);
    }
    if (params?.q) query.set("q", params.q);
    query.set("limit", "30");
    const qs = query.toString();
    const rows = await apiClient.get<BackendEntryDTO[]>(`/entries${qs ? `?${qs}` : ""}`);
    return rows.map(mapEntry);
  },

  getEntriesSummary: async (): Promise<EntriesSummaryResponse> => {
    const res = await apiClient.get<BackendSummaryDTO>("/entries/summary");
    return {
      dueCount: res.dueToday + res.overdue,
      overdueCount: res.overdue,
      receivableMinor: res.owedToUsMinor,
      weOweMinor: res.weOweMinor,
      gasDaysAgo: res.daysSinceGas,
    };
  },

  createEntry: async (payload: {
    type: EntryType;
    title: string;
    description?: string;
    amountMinor?: number | null;
    counterparty?: string | null;
    entryDate?: string;
    dueDate?: string | null;
    largeAmountAcknowledged?: boolean;
  }): Promise<HouseholdEntry> => {
    const isDue = payload.type === "bill_due";
    const res = await apiClient.post<BackendEntryDTO>("/entries", {
      type: payload.type,
      title: payload.title,
      contactName: payload.counterparty ?? null,
      amountMinor: payload.amountMinor ?? null,
      eventDate: isDue ? null : payload.entryDate ?? null,
      dueDate: payload.dueDate ?? (isDue ? payload.entryDate ?? null : null),
      notes: payload.description ?? null,
      largeAmountAcknowledged: Boolean(payload.largeAmountAcknowledged),
    });
    return mapEntry(res);
  },

  updateEntry: async (
    id: string,
    payload: {
      status?: "paid" | "settled" | "pending" | "partial" | "due" | "info";
      title?: string;
      amountMinor?: number | null;
      counterparty?: string | null;
      entryDate?: string;
      dueDate?: string | null;
      description?: string;
      type?: EntryType;
    },
  ): Promise<HouseholdEntry> => {
    const body: Record<string, unknown> = {};
    if (payload.status !== undefined) body.status = payload.status;
    if (payload.title !== undefined) body.title = payload.title;
    if (payload.amountMinor !== undefined) body.amountMinor = payload.amountMinor;
    if (payload.counterparty !== undefined) body.contactName = payload.counterparty;
    if (payload.description !== undefined) body.notes = payload.description || null;
    if (payload.dueDate !== undefined) body.dueDate = payload.dueDate;
    if (payload.entryDate !== undefined && payload.type !== "bill_due") {
      body.eventDate = payload.entryDate;
    }

    const res = await apiClient.patch<BackendEntryDTO>(`/entries/${id}`, body);
    return mapEntry(res);
  },

  deleteEntry: async (id: string): Promise<void> => {
    await apiClient.delete<{ id: string }>(`/entries/${id}`);
  },

  restoreEntry: async (id: string): Promise<HouseholdEntry> => {
    const res = await apiClient.post<BackendEntryDTO>(`/entries/${id}/restore`);
    return mapEntry(res);
  },

  undoLastEntry: async (): Promise<{ undoneTitle: string; entries: HouseholdEntry[] }> => {
    const res = await apiClient.post<{ entries: BackendEntryDTO[] }>("/entries/undo-last");
    const entries = res.entries.map(mapEntry);
    return {
      entries,
      undoneTitle: entries[0]?.title ?? "last saved entries",
    };
  },

  askQuestion: async (payload: { question: string; languageHint?: string }) => {
    const res = await apiClient.post<{
      questionText: string;
      answerText: string;
      language: string;
      citedEntries: BackendEntryDTO[];
      grounded: boolean;
      tts: BackendTtsDTO | null;
    }>("/ask", payload, { timeoutMs: 25000 });
    return {
      answerText: res.answerText,
      language: res.language,
      citedEntries: res.citedEntries.map(mapEntry),
      tts: mapTts(res.tts),
    };
  },

  getBriefing: async (lang?: string): Promise<BriefingSummary> => {
    const query = lang && lang !== "auto" ? `?lang=${encodeURIComponent(lang)}` : "";
    const [brief, stats] = await Promise.all([
      apiClient.get<BackendBriefingDTO>(`/briefings/today${query}`),
      endpoints.getEntriesSummary(),
    ]);
    return mapBriefing(brief, stats);
  },

  generateBriefing: async (lang?: string): Promise<BriefingSummary> => {
    const query = lang && lang !== "auto" ? `?lang=${encodeURIComponent(lang)}` : "";
    const [brief, stats] = await Promise.all([
      apiClient.post<BackendBriefingDTO>(`/briefings/today/generate${query}`),
      endpoints.getEntriesSummary(),
    ]);
    return mapBriefing(brief, stats);
  },

  getAlerts: async (): Promise<import("@/types/domain").HouseholdAlertsResponse> => {
    return apiClient.get<import("@/types/domain").HouseholdAlertsResponse>("/briefings/alerts");
  },
};
