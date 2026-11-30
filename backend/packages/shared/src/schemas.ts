import { z } from 'zod';
import {
  CAPTURE_SOURCES,
  CAPTURE_STATUSES,
  ENTRY_CATEGORIES,
  ENTRY_STATUSES,
  ENTRY_TYPES,
  ERROR_CODES,
  INVITE_CODE_ALPHABET,
  INVITE_CODE_LENGTH,
  MAX_AMOUNT_MINOR,
  MEMBER_ROLES,
  type EntryType,
} from './enums.js';
import { isValidBcp47, isValidReplyLanguage } from './languages.js';

// --- Zod Enum Schemas ---

export const MemberRoleEnum = z.enum(MEMBER_ROLES);
export const EntryTypeEnum = z.enum(ENTRY_TYPES);
export const EntryCategoryEnum = z.enum(ENTRY_CATEGORIES);
export const EntryStatusEnum = z.enum(ENTRY_STATUSES);
export const CaptureStatusEnum = z.enum(CAPTURE_STATUSES);
export const CaptureSourceEnum = z.enum(CAPTURE_SOURCES);
export const ErrorCodeEnum = z.enum(ERROR_CODES);

// --- PIN & Primitive Validators ---

export const TRIVIAL_PINS: ReadonlySet<string> = new Set([
  '0123',
  '1234',
  '2345',
  '3456',
  '4567',
  '5678',
  '6789',
  '7890',
  '9876',
  '8765',
  '7654',
  '6543',
  '5432',
  '4321',
  '3210',
  '0987',
]);

export function isNonTrivialPin(pin: string): boolean {
  if (!/^\d{4}$/.test(pin)) {
    return false;
  }
  if (/^(.)\1{3}$/.test(pin)) {
    return false;
  }
  return !TRIVIAL_PINS.has(pin);
}

export const PinSchema = z
  .string()
  .regex(/^\d{4}$/, 'PIN must be 4 digits')
  .refine(isNonTrivialPin, 'PIN is too predictable (avoid repeated or sequential digits)');

export const LoginPinSchema = z.string().regex(/^\d{4}$/, 'PIN must be 4 digits');

export const ReplyLanguageSchema = z
  .string()
  .trim()
  .refine(isValidReplyLanguage, "Reply language must be 'auto' or a valid BCP-47 tag");

export const Bcp47LanguageSchema = z
  .string()
  .trim()
  .refine(isValidBcp47, 'Language must be a valid BCP-47 tag');

function isRealIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [yStr, mStr, dStr] = value.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine(isRealIsoCalendarDate, 'Date must be a valid calendar date');

const inviteCodeRegex = new RegExp(`^[${INVITE_CODE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);

export const InviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(inviteCodeRegex, `Invite code must be ${INVITE_CODE_LENGTH} valid characters`);

export const AmountMinorSchema = z.number().int().positive().max(MAX_AMOUNT_MINOR);

// --- Section 7 Endpoint Schemas ---

export const CreateHouseholdSchema = z.object({
  householdName: z.string().trim().min(1).max(60),
  displayName: z.string().trim().min(1).max(30),
  pin: PinSchema,
  replyLanguage: ReplyLanguageSchema.optional().default('auto'),
});
export type CreateHouseholdInput = z.infer<typeof CreateHouseholdSchema>;

export const InviteCodeParamsSchema = z.object({
  code: InviteCodeSchema,
});
export type InviteCodeParams = z.infer<typeof InviteCodeParamsSchema>;

export const JoinHouseholdSchema = z
  .object({
    code: InviteCodeSchema,
    displayName: z.string().trim().min(1).max(30),
    role: z.enum(['admin', 'member', 'viewer']).optional().default('member'),
    pin: PinSchema.optional(),
    replyLanguage: ReplyLanguageSchema.optional().default('auto'),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'admin' && !data.pin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['pin'],
        message: 'PIN is required when joining as admin',
      });
    }
  });
export type JoinHouseholdInput = z.infer<typeof JoinHouseholdSchema>;

export const LookupHouseholdQuerySchema = z.object({
  code: InviteCodeSchema,
});
export type LookupHouseholdQuery = z.infer<typeof LookupHouseholdQuerySchema>;

export const LoginSchema = z.object({
  householdId: z.string().uuid(),
  memberId: z.string().uuid(),
  pin: LoginPinSchema.optional(),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const UpdateMeSchema = z
  .object({
    displayName: z.string().trim().min(1).max(30).optional(),
    replyLanguage: ReplyLanguageSchema.optional(),
    fontScale: z.number().int().min(100).max(200).optional(),
  })
  .refine(
    (data) =>
      data.displayName !== undefined ||
      data.replyLanguage !== undefined ||
      data.fontScale !== undefined,
    { message: 'At least one field must be provided' },
  );
export type UpdateMeInput = z.infer<typeof UpdateMeSchema>;

export const VoiceTurnContextSchema = z.object({
  mode: z.enum(['auto', 'capture', 'ask']).default('auto'),
  activeCaptureId: z.string().uuid().nullable().optional(),
  clientRecordedAt: z.string().datetime({ offset: true }).optional(),
  durationMs: z.number().int().min(0).max(120_000).optional(),
  languageHint: ReplyLanguageSchema.default('auto'),
});
export type VoiceTurnContext = z.infer<typeof VoiceTurnContextSchema>;

export const TextTurnBodySchema = z.object({
  text: z.string().max(2000),
  context: VoiceTurnContextSchema.default({ mode: 'auto', languageHint: 'auto' }),
});
export type TextTurnBody = z.infer<typeof TextTurnBodySchema>;

export const CaptureIdParamsSchema = z.object({
  id: z.string().uuid(),
});
export type CaptureIdParams = z.infer<typeof CaptureIdParamsSchema>;

export const CaptureItemInputSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  included: z.boolean().default(true),
  type: EntryTypeEnum,
  category: EntryCategoryEnum.optional(),
  title: z.string().trim().min(1).max(120),
  contactName: z.string().trim().max(60).nullable().optional(),
  amountMinor: AmountMinorSchema.nullable().optional(),
  eventDate: IsoDateSchema.nullable().optional(),
  dueDate: IsoDateSchema.nullable().optional(),
  attributes: z.record(z.unknown()).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  targetEntryId: z.string().uuid().nullable().optional(),
});
export type CaptureItemInput = z.infer<typeof CaptureItemInputSchema>;

export const PatchCaptureSchema = z.object({
  items: z.array(CaptureItemInputSchema).min(1).max(10),
});
export type PatchCaptureInput = z.infer<typeof PatchCaptureSchema>;

export const ConfirmCaptureSchema = z.object({
  largeAmountAcknowledged: z.boolean().optional().default(false),
});
export type ConfirmCaptureInput = z.infer<typeof ConfirmCaptureSchema>;

export const EntryIdParamsSchema = z.object({
  id: z.string().uuid(),
});
export type EntryIdParams = z.infer<typeof EntryIdParamsSchema>;

export const ListEntriesQuerySchema = z.object({
  category: EntryCategoryEnum.optional(),
  status: EntryStatusEnum.optional(),
  q: z.string().trim().max(120).optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListEntriesQuery = z.infer<typeof ListEntriesQuerySchema>;

export const EntryCreateInputSchema = z.object({
  type: EntryTypeEnum,
  category: EntryCategoryEnum.optional(),
  status: EntryStatusEnum.optional(),
  title: z.string().trim().min(1).max(120),
  contactName: z.string().trim().max(60).nullable().optional(),
  amountMinor: AmountMinorSchema.nullable().optional(),
  eventDate: IsoDateSchema.nullable().optional(),
  dueDate: IsoDateSchema.nullable().optional(),
  attributes: z.record(z.unknown()).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  language: Bcp47LanguageSchema.optional().default('en-IN'),
  largeAmountAcknowledged: z.boolean().optional().default(false),
});
export type EntryCreateInput = z.infer<typeof EntryCreateInputSchema>;

export const UpdateEntrySchema = z
  .object({
    status: EntryStatusEnum.optional(),
    title: z.string().trim().min(1).max(120).optional(),
    amountMinor: AmountMinorSchema.nullable().optional(),
    contactName: z.string().trim().max(60).nullable().optional(),
    eventDate: IsoDateSchema.nullable().optional(),
    dueDate: IsoDateSchema.nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.title !== undefined ||
      data.amountMinor !== undefined ||
      data.contactName !== undefined ||
      data.eventDate !== undefined ||
      data.dueDate !== undefined ||
      data.notes !== undefined,
    { message: 'At least one field must be provided' },
  );
export type UpdateEntryInput = z.infer<typeof UpdateEntrySchema>;

export const AskRequestSchema = z.object({
  question: z.string().trim().min(2).max(500),
  languageHint: ReplyLanguageSchema.optional().default('auto'),
});
export type AskRequestInput = z.infer<typeof AskRequestSchema>;

export const TtsAudioParamsSchema = z.object({
  ttsId: z.string().uuid(),
});
export type TtsAudioParams = z.infer<typeof TtsAudioParamsSchema>;

export const TtsAudioQuerySchema = z.object({
  exp: z.coerce.number().int().positive(),
  sig: z.string().min(16).max(128),
});
export type TtsAudioQuery = z.infer<typeof TtsAudioQuerySchema>;

// --- Groq strict: true LLM & Ask Schemas (no .optional(), no z.record()) ---

export const LlmItemSchema = z.object({
  type: EntryTypeEnum,
  title: z.string().max(80),
  contactName: z.string().max(60).nullable(),
  amountRupees: z.number().nullable(),
  direction: z.enum(['we_gave', 'we_received']).nullable(),
  dateExpression: z.string().max(60).nullable(),
  resolvedDate: z.string().nullable(),
  dateRole: z.enum(['event', 'due']).nullable(),
  billName: z.string().max(60).nullable(),
  provider: z.string().max(40).nullable(),
  doctorName: z.string().max(60).nullable(),
  instruction: z.string().max(500).nullable(),
  documentName: z.string().max(80).nullable(),
  location: z.string().max(200).nullable(),
  serviceName: z.string().max(60).nullable(),
  notes: z.string().max(500).nullable(),
  canonicalEnglish: z.string().max(200),
  keywords: z.array(z.string().max(30)).max(8),
});
export type LlmItem = z.infer<typeof LlmItemSchema>;

export const LlmTurnOutputSchema = z.object({
  intent: z.enum([
    'capture',
    'ask',
    'confirm',
    'reject',
    'correct',
    'undo_last',
    'briefing',
    'unknown',
  ]),
  detectedLanguage: z.string(),
  items: z.array(LlmItemSchema).max(10),
  readBackInUserLanguage: z.string().max(400).nullable(),
  targetPositions: z.array(z.number().int().min(1)).nullable(),
  patchAmountRupees: z.number().nullable(),
  patchContactName: z.string().nullable(),
  removePositions: z.array(z.number().int().min(1)).nullable(),
  question: z.string().max(500).nullable(),
});
export type LlmTurnOutput = z.infer<typeof LlmTurnOutputSchema>;

export const QueryPlanSchema = z.object({
  queryKind: z.enum([
    'money_owed_to_us',
    'money_we_owe',
    'money_by_contact',
    'bills_due',
    'gas_status',
    'health_lookup',
    'document_lookup',
    'service_lookup',
    'general_search',
    'summary',
    'app_faq',
    'other_household_blocked',
    'out_of_scope',
  ]),
  types: z.array(EntryTypeEnum).max(11).nullable(),
  categories: z.array(EntryCategoryEnum).max(7).nullable(),
  statuses: z.array(EntryStatusEnum).max(6).nullable(),
  contactName: z.string().max(60).nullable(),
  searchTerms: z.array(z.string().max(40)).max(6).nullable(),
  dateFrom: z.string().nullable(),
  dateTo: z.string().nullable(),
  includeDeleted: z.boolean(),
  limit: z.number().int().min(1).max(25),
});
export type QueryPlan = z.infer<typeof QueryPlanSchema>;

export const AskComposerOutputSchema = z.object({
  answerText: z.string().max(400),
  citedEntryIds: z.array(z.string()).max(10),
});
export type AskComposerOutput = z.infer<typeof AskComposerOutputSchema>;

// --- Required Field Matrix ---

const MONEY_ENTRY_TYPES: ReadonlySet<EntryType> = new Set([
  'money_lent',
  'money_borrowed',
  'money_repayment',
]);

export function validateRequiredFieldsByType(item: {
  type: EntryType;
  title?: string | null;
  contactName?: string | null;
  amountMinor?: number | null;
}): string[] {
  const missing: string[] = [];

  if (typeof item.title !== 'string' || item.title.trim().length === 0) {
    missing.push('title');
  }

  if (MONEY_ENTRY_TYPES.has(item.type)) {
    if (typeof item.contactName !== 'string' || item.contactName.trim().length === 0) {
      missing.push('contactName');
    }
    if (
      typeof item.amountMinor !== 'number' ||
      !Number.isInteger(item.amountMinor) ||
      item.amountMinor <= 0 ||
      item.amountMinor > MAX_AMOUNT_MINOR
    ) {
      missing.push('amountMinor');
    }
  }

  return missing;
}
