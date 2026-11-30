import type {
  CaptureStatus,
  EntryCategory,
  EntryStatus,
  EntryType,
  ErrorCode,
  MemberRole,
} from './enums.js';

export interface ApiSuccess<T> {
  data: T;
  meta?: {
    nextCursor?: string | null;
    requestId: string;
  };
}

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
    requestId: string;
  };
}

export interface MemberDTO {
  id: string;
  displayName: string;
  role: MemberRole;
  replyLanguage: string;
  fontScale: number;
  hasPin: boolean;
}

export interface HouseholdDTO {
  id: string;
  name: string;
  inviteCode: string;
  timezone: string;
  gasCycleDays: number;
}

export interface TtsDTO {
  id: string;
  url: string;
  expiresAt: string;
  language: string;
}

export interface CaptureTargetPreviewDTO {
  entryId: string;
  title: string;
  type: EntryType;
  status: EntryStatus;
  contactName: string | null;
  amountMinor: number | null;
  outstandingMinor: number | null;
  entryDate: string | null;
  dueDate: string | null;
  nextStatus: EntryStatus;
  nextOutstandingMinor: number | null;
}

export interface CaptureItemDTO {
  id: string;
  position: number;
  included: boolean;
  type: EntryType;
  category: EntryCategory;
  title: string;
  contactName: string | null;
  amountMinor: number | null;
  eventDate: string | null;
  dueDate: string | null;
  attributes: Record<string, unknown>;
  notes: string | null;
  missingFields: string[];
  requiresLargeAmountAck: boolean;
  targetEntry?: CaptureTargetPreviewDTO | null;
}

export interface CaptureDTO {
  id: string;
  status: CaptureStatus;
  transcript: string;
  language: string;
  readBackText: string;
  clarificationQuestion: string | null;
  items: CaptureItemDTO[];
  expiresAt: string;
}

export interface EntryDTO {
  id: string;
  type: EntryType;
  category: EntryCategory;
  status: EntryStatus;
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
  createdBy: {
    memberId: string;
    displayName: string;
  };
  createdAt: string;
}

export interface EntrySummaryDTO {
  dueToday: number;
  overdue: number;
  owedToUsMinor: number;
  weOweMinor: number;
  daysSinceGas: number | null;
}

export interface AnswerDTO {
  questionText: string;
  answerText: string;
  language: string;
  citedEntries: EntryDTO[];
  grounded: boolean;
  tts: TtsDTO | null;
}

export interface BriefingItemDTO {
  kind: string;
  entryId: string | null;
  text: string;
}

export interface BriefingDTO {
  briefingDate: string;
  language: string;
  text: string;
  items: BriefingItemDTO[];
  tts: TtsDTO | null;
}

export type VoiceTurnResult = {
  turnId: string;
  transcript: string;
  language: string;
  replyText: string;
  tts: TtsDTO | null;
} & (
  | { kind: 'capture_created'; capture: CaptureDTO }
  | { kind: 'capture_updated'; capture: CaptureDTO }
  | { kind: 'capture_confirmed'; captureId: string; entries: EntryDTO[] }
  | { kind: 'capture_cancelled'; captureId: string }
  | { kind: 'needs_large_amount_ack'; capture: CaptureDTO }
  | { kind: 'answer'; answer: AnswerDTO }
  | { kind: 'undo_done'; entries: EntryDTO[] }
  | { kind: 'briefing'; briefing: BriefingDTO }
  | { kind: 'not_understood' }
);

export interface AuthSessionDTO {
  household: HouseholdDTO;
  member: MemberDTO;
  token?: string;
}

export interface MeResponseDTO {
  household: HouseholdDTO;
  member: MemberDTO;
  members: MemberDTO[];
}

export interface InvitePreviewDTO {
  householdName: string;
  inviteCode: string;
}

export interface HouseholdLookupMemberDTO {
  id: string;
  displayName: string;
  role: MemberRole;
  hasPin: boolean;
}

export interface HouseholdLookupDTO {
  household: {
    id: string;
    name: string;
    inviteCode: string;
  };
  members: HouseholdLookupMemberDTO[];
}

export interface CaptureConfirmResultDTO {
  entries: EntryDTO[];
  replyText: string;
  tts: TtsDTO | null;
}

export interface CaptureCancelResultDTO {
  captureId: string;
}

export interface EntryDeleteResultDTO {
  id: string;
}

export interface UndoLastResultDTO {
  entries: EntryDTO[];
}
