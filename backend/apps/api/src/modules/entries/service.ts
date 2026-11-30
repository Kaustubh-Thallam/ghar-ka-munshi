import {
  validateRequiredFieldsByType,
  type EntryCreateInput,
  type EntryDTO,
  type EntrySummaryDTO,
  type ListEntriesQuery,
  type UpdateEntryInput,
} from '@gkm/shared';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { entries } from '../../db/schema.js';
import { assertValidAmountMinor, requiresLargeAmountAck } from '../../domain/amounts.js';
import { isDateWithinBounds } from '../../domain/dates.js';
import {
  buildSearchText,
  defaultStatusForEntryType,
  entryTypeToCategory,
  normalizeContactKey,
} from '../../domain/entry-types.js';
import { canMutateEntry } from '../../domain/permissions.js';
import { AppError } from '../../lib/errors.js';
import type { AppEventBus } from '../../lib/events.js';
import type { AuthContext } from '../../plugins/auth.js';
import { toEntryDTO } from './dto.js';
import {
  findEntryById,
  findLatestUndoableEntries,
  findOldestOpenLoanForUpdate,
  findOpenLoanByIdForUpdate,
  getEntriesSummaryRepo,
  getHouseholdTimezone,
  insertEntryRow,
  listEntriesRepo,
  type DbExecutor,
} from './repository.js';

const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function applyMoneyRepaymentTx(
  tx: DbExecutor,
  params: {
    householdId: string;
    actorMemberId: string;
    contactName: string | null | undefined;
    amountMinor: number | null | undefined;
    targetEntryId?: string | null;
    now: Date;
  },
): Promise<{ relatedEntryId: string }> {
  const contactKey = normalizeContactKey(params.contactName);
  if (!contactKey) {
    throw new AppError(
      'INCOMPLETE_ITEMS',
      'Contact name is required to record a money repayment',
      { details: { missingFields: ['contactName'] } },
    );
  }
  if (typeof params.amountMinor !== 'number' || params.amountMinor <= 0) {
    throw new AppError(
      'INCOMPLETE_ITEMS',
      'Repayment amount is required',
      { details: { missingFields: ['amountMinor'] } },
    );
  }

  const openLoan =
    (params.targetEntryId
      ? await findOpenLoanByIdForUpdate(tx, params.householdId, params.targetEntryId)
      : null) ??
    (await findOldestOpenLoanForUpdate(tx, params.householdId, contactKey));
  if (!openLoan) {
    throw new AppError(
      'INCOMPLETE_ITEMS',
      `No open loan found for ${params.contactName?.trim() || contactKey}`,
      {
        details: {
          missingFields: ['contactName'],
          reason: 'no_open_balance',
          contactName: params.contactName ?? null,
        },
      },
    );
  }

  const currentOutstanding = openLoan.outstandingMinor ?? openLoan.amountMinor ?? 0;
  const newOutstanding = Math.max(0, currentOutstanding - params.amountMinor);
  const newStatus = newOutstanding === 0 ? 'settled' : 'partial';

  await tx
    .update(entries)
    .set({
      outstandingMinor: newOutstanding,
      status: newStatus,
      updatedAt: params.now,
      updatedByMemberId: params.actorMemberId,
    })
    .where(and(eq(entries.id, openLoan.id), eq(entries.householdId, params.householdId)));

  return { relatedEntryId: openLoan.id };
}

function assertDatesInBounds(
  eventDate: string | null | undefined,
  dueDate: string | null | undefined,
  now: Date,
  timeZone: string,
): void {
  if (eventDate && !isDateWithinBounds(eventDate, now, timeZone)) {
    throw new AppError(
      'VALIDATION_ERROR',
      'eventDate must be within 2 years of today',
    );
  }
  if (dueDate && !isDateWithinBounds(dueDate, now, timeZone)) {
    throw new AppError(
      'VALIDATION_ERROR',
      'dueDate must be within 2 years of today',
    );
  }
}

export async function listEntries(
  db: DbClient,
  ctx: AuthContext,
  query: ListEntriesQuery,
  now: Date,
): Promise<{ entries: EntryDTO[]; nextCursor: string | null }> {
  const [timeZone, { rows, nextCursor }] = await Promise.all([
    getHouseholdTimezone(db, ctx.householdId),
    listEntriesRepo(db, {
      householdId: ctx.householdId,
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? { q: query.q } : {}),
      ...(query.cursor ? { cursor: query.cursor } : {}),
      limit: query.limit,
    }),
  ]);

  return {
    entries: rows.map((row) => toEntryDTO(row, now, timeZone)),
    nextCursor,
  };
}

export async function getEntriesSummary(
  db: DbClient,
  ctx: AuthContext,
  now: Date,
): Promise<EntrySummaryDTO> {
  const timeZone = await getHouseholdTimezone(db, ctx.householdId);
  return getEntriesSummaryRepo(db, ctx.householdId, now, timeZone);
}

export async function createManualEntry(
  db: DbClient,
  events: AppEventBus,
  ctx: AuthContext,
  input: EntryCreateInput,
  now: Date,
): Promise<EntryDTO> {
  const timeZone = await getHouseholdTimezone(db, ctx.householdId);
  const missingFields = validateRequiredFieldsByType({
    type: input.type,
    title: input.title,
    contactName: input.contactName ?? null,
    amountMinor: input.amountMinor ?? null,
  });
  if (missingFields.length > 0) {
    throw new AppError('INCOMPLETE_ITEMS', 'Entry is missing required fields', {
      details: { missingFields },
    });
  }

  if (input.amountMinor !== undefined && input.amountMinor !== null) {
    assertValidAmountMinor(input.amountMinor);
    if (requiresLargeAmountAck(input.amountMinor) && !input.largeAmountAcknowledged) {
      throw new AppError(
        'LARGE_AMOUNT_CONFIRMATION_REQUIRED',
        'Large amount confirmation required for ₹1,00,000 or more',
        { details: { amountMinor: input.amountMinor } },
      );
    }
  }

  assertDatesInBounds(input.eventDate, input.dueDate, now, timeZone);

  const category = input.category ?? entryTypeToCategory(input.type);
  const status = input.status ?? defaultStatusForEntryType(input.type);
  const contactName = input.contactName?.trim() || null;
  const contactKey = normalizeContactKey(contactName);
  const attributes = input.attributes ?? {};
  const notes = input.notes?.trim() || null;

  const outstandingMinor =
    input.type === 'money_lent' || input.type === 'money_borrowed'
      ? status === 'settled'
        ? 0
        : (input.amountMinor ?? null)
      : null;

  const searchText = buildSearchText({
    title: input.title,
    contactName,
    notes,
    attributes,
  });

  const createdRow = await db.transaction(async (tx) => {
    let relatedEntryId: string | null = null;
    if (input.type === 'money_repayment') {
      const repayment = await applyMoneyRepaymentTx(tx, {
        householdId: ctx.householdId,
        actorMemberId: ctx.memberId,
        contactName,
        amountMinor: input.amountMinor ?? null,
        now,
      });
      relatedEntryId = repayment.relatedEntryId;
    }

    return insertEntryRow(tx, {
      householdId: ctx.householdId,
      type: input.type,
      category,
      status,
      title: input.title,
      contactName,
      contactKey,
      amountMinor: input.amountMinor ?? null,
      outstandingMinor,
      eventDate: input.eventDate ?? null,
      dueDate: input.dueDate ?? null,
      attributes,
      notes,
      relatedEntryId,
      language: input.language,
      searchText,
      createdByMemberId: ctx.memberId,
      updatedByMemberId: ctx.memberId,
      now,
    });
  });

  events.emit('entries:mutated', { householdId: ctx.householdId });
  return toEntryDTO(createdRow, now, timeZone);
}

export async function updateEntry(
  db: DbClient,
  events: AppEventBus,
  ctx: AuthContext,
  entryId: string,
  input: UpdateEntryInput,
  now: Date,
): Promise<EntryDTO> {
  const [existing, timeZone] = await Promise.all([
    findEntryById(db, ctx.householdId, entryId),
    getHouseholdTimezone(db, ctx.householdId),
  ]);
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Entry not found');
  }
  if (!canMutateEntry({ memberId: ctx.memberId, role: ctx.role }, existing.createdByMemberId)) {
    throw new AppError('FORBIDDEN', 'You do not have permission to edit this entry');
  }

  assertDatesInBounds(input.eventDate, input.dueDate, now, timeZone);

  if (input.amountMinor !== undefined && input.amountMinor !== null) {
    assertValidAmountMinor(input.amountMinor);
  }

  const nextTitle = input.title ?? existing.title;
  const nextContactName =
    input.contactName !== undefined ? input.contactName?.trim() || null : existing.contactName;
  const nextContactKey = normalizeContactKey(nextContactName);
  const nextAmountMinor =
    input.amountMinor !== undefined ? input.amountMinor : existing.amountMinor;
  const nextStatus = input.status ?? existing.status;
  const nextNotes =
    input.notes !== undefined ? input.notes?.trim() || null : existing.notes;
  const nextEventDate =
    input.eventDate !== undefined ? input.eventDate : existing.eventDate;
  const nextDueDate = input.dueDate !== undefined ? input.dueDate : existing.dueDate;

  let nextOutstandingMinor = existing.outstandingMinor;
  if (existing.type === 'money_lent' || existing.type === 'money_borrowed') {
    if (nextStatus === 'settled') {
      nextOutstandingMinor = 0;
    } else if (
      input.amountMinor !== undefined &&
      existing.status === 'pending' &&
      existing.outstandingMinor === existing.amountMinor
    ) {
      nextOutstandingMinor = nextAmountMinor;
    } else if (input.status === 'pending' && existing.status === 'settled') {
      nextOutstandingMinor = nextAmountMinor;
    }
  }

  const nextSearchText = buildSearchText({
    title: nextTitle,
    contactName: nextContactName,
    notes: nextNotes,
    attributes: existing.attributes,
  });

  await db
    .update(entries)
    .set({
      status: nextStatus,
      title: nextTitle,
      contactName: nextContactName,
      contactKey: nextContactKey,
      amountMinor: nextAmountMinor,
      outstandingMinor: nextOutstandingMinor,
      eventDate: nextEventDate,
      dueDate: nextDueDate,
      notes: nextNotes,
      searchText: nextSearchText,
      updatedAt: now,
      updatedByMemberId: ctx.memberId,
    })
    .where(
      and(
        eq(entries.id, existing.id),
        eq(entries.householdId, ctx.householdId),
        isNull(entries.deletedAt),
      ),
    );

  const updated = await findEntryById(db, ctx.householdId, existing.id);
  if (!updated) {
    throw new AppError('NOT_FOUND', 'Entry not found');
  }

  events.emit('entries:mutated', { householdId: ctx.householdId });
  return toEntryDTO(updated, now, timeZone);
}

export async function softDeleteEntry(
  db: DbClient,
  events: AppEventBus,
  ctx: AuthContext,
  entryId: string,
  now: Date,
): Promise<{ id: string }> {
  const existing = await findEntryById(db, ctx.householdId, entryId);
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Entry not found');
  }
  if (!canMutateEntry({ memberId: ctx.memberId, role: ctx.role }, existing.createdByMemberId)) {
    throw new AppError('FORBIDDEN', 'You do not have permission to delete this entry');
  }

  await db
    .update(entries)
    .set({
      deletedAt: now,
      updatedAt: now,
      updatedByMemberId: ctx.memberId,
    })
    .where(
      and(
        eq(entries.id, existing.id),
        eq(entries.householdId, ctx.householdId),
        isNull(entries.deletedAt),
      ),
    );

  events.emit('entries:mutated', { householdId: ctx.householdId });
  return { id: existing.id };
}

export async function restoreEntry(
  db: DbClient,
  events: AppEventBus,
  ctx: AuthContext,
  entryId: string,
  now: Date,
): Promise<EntryDTO> {
  const existing = await findEntryById(db, ctx.householdId, entryId, {
    includeDeleted: true,
  });
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Entry not found');
  }
  if (!canMutateEntry({ memberId: ctx.memberId, role: ctx.role }, existing.createdByMemberId)) {
    throw new AppError('FORBIDDEN', 'You do not have permission to restore this entry');
  }

  const timeZone = await getHouseholdTimezone(db, ctx.householdId);
  if (existing.deletedAt !== null) {
    await db
      .update(entries)
      .set({
        deletedAt: null,
        updatedAt: now,
        updatedByMemberId: ctx.memberId,
      })
      .where(and(eq(entries.id, existing.id), eq(entries.householdId, ctx.householdId)));
  }

  const restored = await findEntryById(db, ctx.householdId, existing.id);
  if (!restored) {
    throw new AppError('NOT_FOUND', 'Entry not found');
  }

  events.emit('entries:mutated', { householdId: ctx.householdId });
  return toEntryDTO(restored, now, timeZone);
}

export async function undoLastEntryBatch(
  db: DbClient,
  events: AppEventBus,
  ctx: AuthContext,
  now: Date,
): Promise<EntryDTO[]> {
  const cutoff = new Date(now.getTime() - UNDO_WINDOW_MS);
  const [timeZone, undoRows] = await Promise.all([
    getHouseholdTimezone(db, ctx.householdId),
    findLatestUndoableEntries(db, ctx.householdId, ctx.memberId, cutoff),
  ]);
  if (undoRows.length === 0) {
    throw new AppError(
      'NOTHING_TO_UNDO',
      'No recent entries from the last 24 hours to undo',
    );
  }

  const targetIds = undoRows.map((row) => row.id);
  await db
    .update(entries)
    .set({
      deletedAt: now,
      updatedAt: now,
      updatedByMemberId: ctx.memberId,
    })
    .where(
      and(
        eq(entries.householdId, ctx.householdId),
        inArray(entries.id, targetIds),
        isNull(entries.deletedAt),
      ),
    );

  events.emit('entries:mutated', { householdId: ctx.householdId });
  return undoRows.map((row) => toEntryDTO({ ...row, deletedAt: now }, now, timeZone));
}
