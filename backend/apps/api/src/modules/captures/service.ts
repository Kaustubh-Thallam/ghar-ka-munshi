import type {
  CaptureConfirmResultDTO,
  CaptureDTO,
  CaptureItemDTO,
  CaptureSource,
  ConfirmCaptureInput,
  EntryDTO,
  PatchCaptureInput,
} from '@gkm/shared';
import { and, eq, gt, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { captures, entries } from '../../db/schema.js';
import { requiresLargeAmountAck } from '../../domain/amounts.js';
import {
  buildSearchText,
  defaultStatusForEntryType,
  normalizeContactKey,
} from '../../domain/entry-types.js';
import { canManageCapture } from '../../domain/permissions.js';
import type { AppDeps } from '../../lib/app-deps.js';
import { AppError } from '../../lib/errors.js';
import type { AuthContext } from '../../plugins/auth.js';
import { toEntryDTO } from '../entries/dto.js';
import {
  findEntryById,
  getHouseholdTimezone,
  insertEntryRow,
} from '../entries/repository.js';
import { applyMoneyRepaymentTx } from '../entries/service.js';
import { requireDb } from '../households/service.js';
import { synthesizeAndCacheTts } from '../tts/service.js';
import {
  buildVerifiedReadBackText,
  normalizePatchedCaptureItems,
} from './extraction.js';
import { attachMatchedTargets, fetchOpenObligations } from './matcher.js';

const CAPTURE_TTL_MS = 15 * 60 * 1000;

export function toCaptureDTO(row: {
  id: string;
  status: CaptureDTO['status'];
  transcript: string;
  language: string;
  readbackText: string;
  clarificationQuestion: string | null;
  items: CaptureItemDTO[];
  expiresAt: Date;
}): CaptureDTO {
  return {
    id: row.id,
    status: row.status,
    transcript: row.transcript,
    language: row.language,
    readBackText: row.readbackText,
    clarificationQuestion: row.clarificationQuestion,
    items: row.items,
    expiresAt: row.expiresAt.toISOString(),
  };
}

export async function getActiveCaptureForTurn(
  deps: AppDeps,
  ctx: AuthContext,
  captureId: string,
): Promise<CaptureDTO | null> {
  const db = requireDb(deps.db);
  const [row] = await db
    .select()
    .from(captures)
    .where(and(eq(captures.id, captureId), eq(captures.householdId, ctx.householdId)))
    .limit(1);

  if (!row) {
    throw new AppError('NOT_FOUND', 'Capture not found');
  }
  if (!canManageCapture(ctx.memberId, row.memberId)) {
    throw new AppError('FORBIDDEN', 'Only the capture creator can modify this capture');
  }
  if (row.status !== 'pending_confirmation') {
    return null;
  }
  const now = deps.clock.now();
  if (row.expiresAt <= now) {
    await db
      .update(captures)
      .set({ status: 'expired' })
      .where(eq(captures.id, row.id));
    return null;
  }

  return toCaptureDTO(row);
}

export async function createPendingCapture(
  deps: AppDeps,
  ctx: AuthContext,
  params: {
    source: CaptureSource;
    transcript: string;
    language: string;
    readBackText: string;
    clarificationQuestion: string | null;
    items: CaptureItemDTO[];
  },
): Promise<CaptureDTO> {
  const db = requireDb(deps.db);
  const now = deps.clock.now();
  const expiresAt = new Date(now.getTime() + CAPTURE_TTL_MS);

  const [inserted] = await db
    .insert(captures)
    .values({
      id: uuidv7(),
      householdId: ctx.householdId,
      memberId: ctx.memberId,
      source: params.source,
      transcript: params.transcript,
      language: params.language,
      status: 'pending_confirmation',
      readbackText: params.readBackText,
      clarificationQuestion: params.clarificationQuestion,
      ackRequested: false,
      items: params.items,
      expiresAt,
      createdAt: now,
    })
    .returning();

  if (!inserted) {
    throw new AppError('INTERNAL', 'Failed to create capture');
  }
  return toCaptureDTO(inserted);
}

export async function updateCaptureItems(
  deps: AppDeps,
  ctx: AuthContext,
  captureId: string,
  items: CaptureItemDTO[],
  readBackText: string,
): Promise<CaptureDTO> {
  const db = requireDb(deps.db);
  const [updated] = await db
    .update(captures)
    .set({
      items,
      readbackText: readBackText,
      ackRequested: false,
    })
    .where(
      and(
        eq(captures.id, captureId),
        eq(captures.householdId, ctx.householdId),
        eq(captures.memberId, ctx.memberId),
        eq(captures.status, 'pending_confirmation'),
      ),
    )
    .returning();

  if (!updated) {
    throw new AppError('CAPTURE_NOT_PENDING', 'Capture is no longer pending');
  }
  return toCaptureDTO(updated);
}

export async function patchCapture(
  deps: AppDeps,
  ctx: AuthContext,
  captureId: string,
  input: PatchCaptureInput,
): Promise<CaptureDTO> {
  const db = requireDb(deps.db);
  const now = deps.clock.now();

  const [existing] = await db
    .select()
    .from(captures)
    .where(and(eq(captures.id, captureId), eq(captures.householdId, ctx.householdId)))
    .limit(1);

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Capture not found');
  }
  if (!canManageCapture(ctx.memberId, existing.memberId)) {
    throw new AppError('FORBIDDEN', 'Only the capture creator can edit this capture');
  }
  if (existing.status !== 'pending_confirmation') {
    throw new AppError('CAPTURE_NOT_PENDING', `Capture is already ${existing.status}`);
  }
  if (existing.expiresAt <= now) {
    await db
      .update(captures)
      .set({ status: 'expired' })
      .where(eq(captures.id, existing.id));
    throw new AppError('CAPTURE_EXPIRED', 'Capture has expired');
  }

  const [timeZone, openRows] = await Promise.all([
    getHouseholdTimezone(db, ctx.householdId),
    fetchOpenObligations(db, ctx.householdId),
  ]);
  const normalizedItems = attachMatchedTargets({
    items: normalizePatchedCaptureItems({
      items: input.items,
      now,
      timeZone,
    }),
    openRows,
    transcript: existing.transcript,
    targetIdOverrides: input.items.map((it) => it.targetEntryId),
  });
  const readBackText = buildVerifiedReadBackText(null, normalizedItems);

  return updateCaptureItems(deps, ctx, existing.id, normalizedItems, readBackText);
}

export async function confirmCapture(
  deps: AppDeps,
  ctx: AuthContext,
  captureId: string,
  input: ConfirmCaptureInput,
): Promise<CaptureConfirmResultDTO> {
  const db = requireDb(deps.db);
  const now = deps.clock.now();
  const timeZone = await getHouseholdTimezone(db, ctx.householdId);

  const txResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(captures)
      .where(and(eq(captures.id, captureId), eq(captures.householdId, ctx.householdId)))
      .limit(1);

    if (!existing) {
      throw new AppError('NOT_FOUND', 'Capture not found');
    }
    if (!canManageCapture(ctx.memberId, existing.memberId)) {
      throw new AppError('FORBIDDEN', 'Only the capture creator can confirm this capture');
    }
    if (existing.status !== 'pending_confirmation') {
      throw new AppError('CAPTURE_NOT_PENDING', `Capture is already ${existing.status}`);
    }
    if (existing.expiresAt <= now) {
      await tx
        .update(captures)
        .set({ status: 'expired' })
        .where(eq(captures.id, existing.id));
      throw new AppError('CAPTURE_EXPIRED', 'Capture has expired');
    }

    const includedItems = existing.items.filter((item) => item.included);
    if (includedItems.length === 0) {
      throw new AppError('INCOMPLETE_ITEMS', 'At least one included item is required to confirm', {
        details: { missingFields: ['items'] },
      });
    }

    const incomplete = includedItems.filter((item) => item.missingFields.length > 0);
    if (incomplete.length > 0) {
      throw new AppError('INCOMPLETE_ITEMS', 'Some items are missing required fields', {
        details: {
          items: incomplete.map((item) => ({
            id: item.id,
            position: item.position,
            missingFields: item.missingFields,
          })),
        },
      });
    }

    const needsLargeAck = includedItems.some(
      (item) => item.requiresLargeAmountAck || requiresLargeAmountAck(item.amountMinor),
    );
    if (needsLargeAck && !input.largeAmountAcknowledged) {
      await tx
        .update(captures)
        .set({ ackRequested: true })
        .where(eq(captures.id, existing.id));
      throw new AppError(
        'LARGE_AMOUNT_CONFIRMATION_REQUIRED',
        'Large amount confirmation required for ₹1,00,000 or more',
        {
          details: {
            capture: toCaptureDTO(existing),
          },
        },
      );
    }

    // Atomic guarded state transition matching 03-backend-build-plan.md §7.2
    const [claimed] = await tx
      .update(captures)
      .set({
        status: 'confirmed',
        confirmedAt: now,
      })
      .where(
        and(
          eq(captures.id, existing.id),
          eq(captures.householdId, ctx.householdId),
          eq(captures.memberId, ctx.memberId),
          eq(captures.status, 'pending_confirmation'),
          gt(captures.expiresAt, now),
        ),
      )
      .returning({ id: captures.id });

    if (!claimed) {
      throw new AppError('CAPTURE_NOT_PENDING', 'Capture is no longer pending confirmation');
    }

    const createdEntries: EntryDTO[] = [];
    for (const item of includedItems) {
      if (
        item.type === 'bill_paid' &&
        item.targetEntry?.entryId &&
        item.targetEntry.type === 'bill_due'
      ) {
        const [targetBill] = await tx
          .select()
          .from(entries)
          .where(
            and(
              eq(entries.id, item.targetEntry.entryId),
              eq(entries.householdId, ctx.householdId),
              eq(entries.type, 'bill_due'),
              eq(entries.status, 'due'),
              sql`${entries.deletedAt} IS NULL`,
            ),
          )
          .limit(1)
          .for('update');

        if (targetBill) {
          const nextAmount =
            typeof item.amountMinor === 'number' && item.amountMinor > 0
              ? item.amountMinor
              : targetBill.amountMinor;
          const nextNotes = item.notes
            ? targetBill.notes
              ? `${targetBill.notes}; ${item.notes}`
              : item.notes
            : targetBill.notes;
          const updatedSearchText = buildSearchText({
            title: targetBill.title,
            contactName: targetBill.contactName,
            notes: nextNotes,
            attributes: targetBill.attributes,
          });

          await tx
            .update(entries)
            .set({
              status: 'paid',
              amountMinor: nextAmount,
              notes: nextNotes,
              searchText: updatedSearchText,
              updatedAt: now,
              updatedByMemberId: ctx.memberId,
            })
            .where(and(eq(entries.id, targetBill.id), eq(entries.householdId, ctx.householdId)));

          const refreshedBill = await findEntryById(tx, ctx.householdId, targetBill.id);
          if (refreshedBill) {
            createdEntries.push(toEntryDTO(refreshedBill, now, timeZone));
            continue;
          }
        }
      }

      let relatedEntryId: string | null = null;
      if (item.type === 'money_repayment') {
        const repayment = await applyMoneyRepaymentTx(tx, {
          householdId: ctx.householdId,
          actorMemberId: ctx.memberId,
          contactName: item.contactName,
          amountMinor: item.amountMinor,
          targetEntryId: item.targetEntry?.entryId ?? null,
          now,
        });
        relatedEntryId = repayment.relatedEntryId;
      } else if (
        item.type === 'gas_delivered' &&
        item.targetEntry?.entryId &&
        item.targetEntry.type === 'gas_booked'
      ) {
        const [targetGas] = await tx
          .select({ id: entries.id })
          .from(entries)
          .where(
            and(
              eq(entries.id, item.targetEntry.entryId),
              eq(entries.householdId, ctx.householdId),
              eq(entries.type, 'gas_booked'),
              eq(entries.status, 'pending'),
              sql`${entries.deletedAt} IS NULL`,
            ),
          )
          .limit(1)
          .for('update');
        if (targetGas) {
          await tx
            .update(entries)
            .set({
              status: 'settled',
              updatedAt: now,
              updatedByMemberId: ctx.memberId,
            })
            .where(and(eq(entries.id, targetGas.id), eq(entries.householdId, ctx.householdId)));
          relatedEntryId = targetGas.id;
        }
      }

      const status = defaultStatusForEntryType(item.type);
      const contactKey = normalizeContactKey(item.contactName);
      const outstandingMinor =
        item.type === 'money_lent' || item.type === 'money_borrowed'
          ? item.amountMinor
          : null;
      const canonicalEnglish =
        typeof item.attributes.canonicalEnglish === 'string'
          ? item.attributes.canonicalEnglish
          : null;
      const keywords = Array.isArray(item.attributes.keywords)
        ? item.attributes.keywords.filter((k): k is string => typeof k === 'string')
        : null;

      const searchText = buildSearchText({
        title: item.title,
        contactName: item.contactName,
        notes: item.notes,
        canonicalEnglish,
        keywords,
        attributes: item.attributes,
      });

      const insertedRow = await insertEntryRow(tx, {
        householdId: ctx.householdId,
        type: item.type,
        category: item.category,
        status,
        title: item.title,
        contactName: item.contactName,
        contactKey,
        amountMinor: item.amountMinor,
        outstandingMinor,
        eventDate: item.eventDate,
        dueDate: item.dueDate,
        attributes: item.attributes,
        notes: item.notes,
        relatedEntryId,
        sourceCaptureId: existing.id,
        language: existing.language,
        searchText,
        createdByMemberId: ctx.memberId,
        updatedByMemberId: ctx.memberId,
        now,
      });

      createdEntries.push(toEntryDTO(insertedRow, now, timeZone));
    }

    return {
      language: existing.language,
      entries: createdEntries,
    };
  });

  deps.events.emit('entries:mutated', { householdId: ctx.householdId });

  const replyText = `Saved ${txResult.entries.length} ${txResult.entries.length === 1 ? 'item' : 'items'}.`;
  const tts = await synthesizeAndCacheTts(deps, {
    householdId: ctx.householdId,
    text: replyText,
    language: txResult.language,
  });

  return {
    entries: txResult.entries,
    replyText,
    tts,
  };
}

export async function cancelCapture(
  deps: AppDeps,
  ctx: AuthContext,
  captureId: string,
): Promise<{ captureId: string; language: string }> {
  const db = requireDb(deps.db);
  const now = deps.clock.now();

  const [existing] = await db
    .select()
    .from(captures)
    .where(and(eq(captures.id, captureId), eq(captures.householdId, ctx.householdId)))
    .limit(1);

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Capture not found');
  }
  if (!canManageCapture(ctx.memberId, existing.memberId)) {
    throw new AppError('FORBIDDEN', 'Only the capture creator can cancel this capture');
  }
  if (existing.status !== 'pending_confirmation') {
    throw new AppError('CAPTURE_NOT_PENDING', `Capture is already ${existing.status}`);
  }
  if (existing.expiresAt <= now) {
    await db
      .update(captures)
      .set({ status: 'expired' })
      .where(eq(captures.id, existing.id));
    throw new AppError('CAPTURE_EXPIRED', 'Capture has expired');
  }

  const [cancelled] = await db
    .update(captures)
    .set({ status: 'cancelled' })
    .where(
      and(
        eq(captures.id, existing.id),
        eq(captures.householdId, ctx.householdId),
        eq(captures.memberId, ctx.memberId),
        eq(captures.status, 'pending_confirmation'),
        sql`${captures.expiresAt} > ${now.toISOString()}::timestamptz`,
      ),
    )
    .returning({ id: captures.id });

  if (!cancelled) {
    throw new AppError('CAPTURE_NOT_PENDING', 'Capture is no longer pending');
  }

  return { captureId: cancelled.id, language: existing.language };
}
