export const MEMBER_ROLES = ['owner', 'admin', 'member', 'viewer'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const ENTRY_TYPES = [
  'gas_booked',
  'gas_delivered',
  'money_lent',
  'money_borrowed',
  'money_repayment',
  'bill_due',
  'bill_paid',
  'health_note',
  'document_location',
  'service_visit',
  'general_note',
] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export const ENTRY_CATEGORIES = [
  'money',
  'bills',
  'supplies',
  'health',
  'documents',
  'home_services',
  'general',
] as const;
export type EntryCategory = (typeof ENTRY_CATEGORIES)[number];

export const ENTRY_STATUSES = [
  'pending',
  'partial',
  'settled',
  'due',
  'paid',
  'info',
] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export const CAPTURE_STATUSES = [
  'pending_confirmation',
  'confirmed',
  'cancelled',
  'expired',
] as const;
export type CaptureStatus = (typeof CAPTURE_STATUSES)[number];

export const CAPTURE_SOURCES = ['voice', 'text'] as const;
export type CaptureSource = (typeof CAPTURE_SOURCES)[number];

export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CAPTURE_NOT_PENDING',
  'CAPTURE_EXPIRED',
  'PAYLOAD_TOO_LARGE',
  'AUDIO_INVALID',
  'INVITE_INVALID',
  'AUDIO_TOO_LONG',
  'EMPTY_TRANSCRIPT',
  'INCOMPLETE_ITEMS',
  'LARGE_AMOUNT_CONFIRMATION_REQUIRED',
  'NOTHING_TO_UNDO',
  'RATE_LIMITED',
  'STT_UNAVAILABLE',
  'LLM_UNAVAILABLE',
  'TTS_UNAVAILABLE',
  'INTERNAL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const INVITE_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const INVITE_CODE_LENGTH = 6;

/** ₹1,00,00,000 (1 crore rupees) expressed in integer paise. */
export const MAX_AMOUNT_MINOR = 1_000_000_000;

/** ₹1,00,000 (1 lakh rupees) expressed in integer paise; triggers double-confirmation. */
export const LARGE_AMOUNT_ACK_MINOR = 10_000_000;

export const DEFAULT_GAS_CYCLE_DAYS = 21;
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
export const MAX_AUDIO_DURATION_MS = 30_000;
