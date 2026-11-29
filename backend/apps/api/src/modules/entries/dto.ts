import type {
  EntryCategory,
  EntryDTO,
  EntryStatus,
  EntryType,
} from '@gkm/shared';
import { z } from 'zod';
import { isOverdue } from '../../domain/dates.js';
import { AppError } from '../../lib/errors.js';

export interface EntryRowWithAuthor {
  id: string;
  householdId: string;
  type: EntryType;
  category: EntryCategory;
  status: EntryStatus;
  title: string;
  contactName: string | null;
  contactKey: string | null;
  amountMinor: number | null;
  currency: string;
  outstandingMinor: number | null;
  eventDate: string | null;
  dueDate: string | null;
  attributes: Record<string, unknown>;
  notes: string | null;
  relatedEntryId: string | null;
  sourceCaptureId: string | null;
  language: string;
  searchText: string;
  createdByMemberId: string;
  updatedByMemberId: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  creatorDisplayName: string | null;
}

export function toEntryDTO(
  row: EntryRowWithAuthor,
  now: Date,
  timeZone: string,
): EntryDTO {
  return {
    id: row.id,
    type: row.type,
    category: row.category,
    status: row.status,
    isOverdue: isOverdue(row.dueDate, row.status, now, timeZone),
    title: row.title,
    contactName: row.contactName ?? null,
    amountMinor: row.amountMinor ?? null,
    outstandingMinor: row.outstandingMinor ?? null,
    eventDate: row.eventDate ?? null,
    dueDate: row.dueDate ?? null,
    attributes: row.attributes ?? {},
    notes: row.notes ?? null,
    language: row.language,
    createdBy: {
      memberId: row.createdByMemberId,
      displayName: row.creatorDisplayName ?? 'Family Member',
    },
    createdAt: row.createdAt.toISOString(),
  };
}

const CursorPayloadSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('keyset'),
    createdAt: z.string().datetime({ offset: true }),
    id: z.string().uuid(),
  }),
  z.object({
    mode: z.literal('offset'),
    offset: z.number().int().min(0),
  }),
]);

export type EntryCursor = z.infer<typeof CursorPayloadSchema>;

export function encodeEntryCursor(cursor: EntryCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeEntryCursor(
  raw: string,
  expectedMode: EntryCursor['mode'],
): EntryCursor {
  try {
    const parsedJson: unknown = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    );
    const parsed = CursorPayloadSchema.parse(parsedJson);
    if (parsed.mode !== expectedMode) {
      throw new Error('Cursor mode mismatch');
    }
    return parsed;
  } catch {
    throw new AppError('VALIDATION_ERROR', 'Invalid pagination cursor');
  }
}
