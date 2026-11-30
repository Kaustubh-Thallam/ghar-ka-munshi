export type EntryType =
  | "gas_booked"
  | "gas_delivered"
  | "money_lent"
  | "money_borrowed"
  | "money_repayment"
  | "bill_due"
  | "bill_paid"
  | "health_note"
  | "document_location"
  | "service_visit"
  | "general_note";

export type EntryCategoryTab =
  | "all"
  | "money"
  | "bills"
  | "supplies"
  | "health"
  | "documents"
  | "notes";

export type MemberRole = "owner" | "admin" | "member" | "viewer";

export interface Household {
  id: string;
  name: string;
  inviteCode: string;
  timezone?: string;
  gasCycleDays?: number;
}

export interface FamilyMember {
  id: string;
  name: string;
  role: MemberRole;
  avatarEmoji?: string;
  replyLanguage: string;
  fontScale?: number;
  hasPin?: boolean;
}

export interface HouseholdEntry {
  id: string;
  type: EntryType;
  title: string;
  description?: string;
  amountMinor?: number | null;
  outstandingMinor?: number | null;
  counterparty?: string | null;
  entryDate: string; // YYYY-MM-DD local date
  dueDate?: string | null; // YYYY-MM-DD local date
  status: "open" | "paid" | "settled" | "partial" | "archived";
  backendStatus?: string;
  isOverdue?: boolean;
  addedById: string;
  addedByName: string;
  sourceLanguage?: string;
  createdAt: string;
}

export interface DraftTargetPreview {
  entryId: string;
  title: string;
  type: EntryType;
  status: string;
  contactName?: string | null;
  amountMinor?: number | null;
  outstandingMinor?: number | null;
  entryDate?: string | null;
  dueDate?: string | null;
  nextStatus: string;
  nextOutstandingMinor?: number | null;
}

export interface DraftItem {
  id: string;
  type: EntryType;
  title: string;
  description?: string;
  amountMinor?: number | null;
  counterparty?: string | null;
  entryDate: string;
  dueDate?: string | null;
  included: boolean;
  needsLargeAmountAck?: boolean;
  missingFields?: string[];
  targetEntry?: DraftTargetPreview | null;
}

export interface TtsAsset {
  id: string;
  audioUrl: string;
  languageCode: string;
  durationSec?: number;
}

export type VoiceTurnKind =
  | "capture_created"
  | "capture_updated"
  | "needs_large_amount_ack"
  | "capture_confirmed"
  | "capture_cancelled"
  | "answer"
  | "undo_done"
  | "briefing"
  | "not_understood";

export interface VoiceTurnResult {
  kind: VoiceTurnKind;
  captureId?: string;
  transcript?: string;
  detectedLanguage?: string;
  readBackText?: string;
  replyText?: string;
  tts: TtsAsset | null;
  draftItems?: DraftItem[];
  savedCount?: number;
  entries?: HouseholdEntry[];
  answerText?: string;
  citedEntries?: HouseholdEntry[];
  undoneTitle?: string;
  briefing?: BriefingSummary;
}

export interface AskMessage {
  id: string;
  question: string;
  answerText: string;
  citedEntries: HouseholdEntry[];
  tts: TtsAsset | null;
  createdAt: string;
}

export interface BriefingSummary {
  id: string;
  date: string;
  summaryText: string;
  tts: TtsAsset | null;
  stats: {
    dueCount: number;
    overdueCount: number;
    receivableMinor: number;
    gasDaysAgo: number | null;
  };
}

export interface LanguageOption {
  code: string;
  name: string;
  nativeLabel: string;
  spokenSupported: boolean;
}

export const SPOKEN_LANGUAGES: LanguageOption[] = [
  { code: "auto", name: "Auto (Match spoken language)", nativeLabel: "Auto", spokenSupported: true },
  { code: "hi-IN", name: "Hindi", nativeLabel: "हिन्दी", spokenSupported: true },
  { code: "bn-IN", name: "Bengali", nativeLabel: "বাংলা", spokenSupported: true },
  { code: "ta-IN", name: "Tamil", nativeLabel: "தமிழ்", spokenSupported: true },
  { code: "te-IN", name: "Telugu", nativeLabel: "తెలుగు", spokenSupported: true },
  { code: "kn-IN", name: "Kannada", nativeLabel: "ಕನ್ನಡ", spokenSupported: true },
  { code: "ml-IN", name: "Malayalam", nativeLabel: "മലയാളം", spokenSupported: true },
  { code: "mr-IN", name: "Marathi", nativeLabel: "मराठी", spokenSupported: true },
  { code: "gu-IN", name: "Gujarati", nativeLabel: "ગુજરાતી", spokenSupported: true },
  { code: "pa-IN", name: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ", spokenSupported: true },
  { code: "or-IN", name: "Odia", nativeLabel: "ଓଡ଼ିଆ", spokenSupported: true },
  { code: "en-IN", name: "English (India)", nativeLabel: "English", spokenSupported: true },
];

export type HouseholdAlertKind =
  | "overdue_bill"
  | "due_today"
  | "upcoming_due"
  | "gas_refill"
  | "pending_money";

export interface HouseholdAlert {
  id: string;
  kind: HouseholdAlertKind;
  severity: "high" | "medium" | "low";
  entryId: string;
  entryType: EntryType;
  title: string;
  contactName: string | null;
  amountMinor: number | null;
  dueDate: string | null;
  daysDelta: number;
}

export interface HouseholdAlertsResponse {
  date: string;
  alerts: HouseholdAlert[];
}
