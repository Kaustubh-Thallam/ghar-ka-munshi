import {
  validateRequiredFieldsByType,
  type CaptureItemDTO,
  type CaptureItemInput,
  type LlmItem,
  type LlmTurnOutput,
} from '@gkm/shared';
import { v7 as uuidv7 } from 'uuid';
import { requiresLargeAmountAck, rupeesToMinor } from '../../domain/amounts.js';
import { isDateWithinBounds, resolveRelativeDate } from '../../domain/dates.js';
import { entryTypeToCategory } from '../../domain/entry-types.js';
import { buildReadBackFallback, verifyReadBackText } from '../../domain/guardrails.js';
import { AppError } from '../../lib/errors.js';

function packItemAttributes(item: LlmItem): Record<string, unknown> {
  const attrs: Record<string, unknown> = {
    canonicalEnglish: item.canonicalEnglish,
    keywords: item.keywords,
  };
  if (item.direction) attrs.direction = item.direction;
  if (item.billName) attrs.billName = item.billName;
  if (item.provider) attrs.provider = item.provider;
  if (item.doctorName) attrs.doctorName = item.doctorName;
  if (item.instruction) attrs.instruction = item.instruction;
  if (item.documentName) attrs.documentName = item.documentName;
  if (item.location) attrs.location = item.location;
  if (item.serviceName) attrs.serviceName = item.serviceName;
  return attrs;
}

export function normalizeLlmItemsToCaptureItems(params: {
  items: readonly LlmItem[];
  now: Date;
  timeZone: string;
}): CaptureItemDTO[] {
  return params.items.slice(0, 10).map((item, idx) => {
    let amountMinor: number | null = null;
    if (item.amountRupees !== null) {
      amountMinor = rupeesToMinor(item.amountRupees);
    }

    const resolvedDate = resolveRelativeDate(
      item.dateExpression,
      item.resolvedDate,
      params.now,
      params.timeZone,
    );

    const isDueType = item.dateRole === 'due' || (item.dateRole === null && item.type === 'bill_due');
    const eventDate = !isDueType ? resolvedDate : null;
    const dueDate = isDueType ? resolvedDate : null;

    const contactName = item.contactName?.trim() || null;
    const title = item.title.trim() || item.canonicalEnglish.trim().slice(0, 120) || 'Household note';
    const notes = item.notes?.trim() || item.instruction?.trim() || item.location?.trim() || null;

    const missingFields = validateRequiredFieldsByType({
      type: item.type,
      title,
      contactName,
      amountMinor,
    });

    return {
      id: uuidv7(),
      position: idx + 1,
      included: true,
      type: item.type,
      category: entryTypeToCategory(item.type),
      title,
      contactName,
      amountMinor,
      eventDate,
      dueDate,
      attributes: packItemAttributes(item),
      notes,
      missingFields,
      requiresLargeAmountAck: requiresLargeAmountAck(amountMinor),
    };
  });
}

export function normalizePatchedCaptureItems(params: {
  items: readonly CaptureItemInput[];
  now: Date;
  timeZone: string;
}): CaptureItemDTO[] {
  return params.items.slice(0, 10).map((item, idx) => {
    if (item.eventDate && !isDateWithinBounds(item.eventDate, params.now, params.timeZone)) {
      throw new AppError('VALIDATION_ERROR', 'eventDate must be within 2 years of today');
    }
    if (item.dueDate && !isDateWithinBounds(item.dueDate, params.now, params.timeZone)) {
      throw new AppError('VALIDATION_ERROR', 'dueDate must be within 2 years of today');
    }

    const contactName = item.contactName?.trim() || null;
    const amountMinor = item.amountMinor ?? null;
    const title = item.title.trim();

    const missingFields = validateRequiredFieldsByType({
      type: item.type,
      title,
      contactName,
      amountMinor,
    });

    return {
      id: item.id ?? uuidv7(),
      position: idx + 1,
      included: item.included,
      type: item.type,
      category: item.category ?? entryTypeToCategory(item.type),
      title,
      contactName,
      amountMinor,
      eventDate: item.eventDate ?? null,
      dueDate: item.dueDate ?? null,
      attributes: item.attributes ?? {},
      notes: item.notes?.trim() || null,
      missingFields,
      requiresLargeAmountAck: requiresLargeAmountAck(amountMinor),
    };
  });
}

export function applyLlmCorrectionToItems(params: {
  existingItems: readonly CaptureItemDTO[];
  correction: LlmTurnOutput;
}): CaptureItemDTO[] {
  const updated = params.existingItems.map((item) => ({ ...item }));
  const targetSet =
    params.correction.targetPositions && params.correction.targetPositions.length > 0
      ? new Set(params.correction.targetPositions)
      : null;
  const removeSet =
    params.correction.removePositions && params.correction.removePositions.length > 0
      ? new Set(params.correction.removePositions)
      : null;

  if (removeSet) {
    for (const item of updated) {
      if (removeSet.has(item.position)) {
        item.included = false;
      }
    }
  }

  const patchAmountMinor =
    params.correction.patchAmountRupees !== null
      ? rupeesToMinor(params.correction.patchAmountRupees)
      : null;
  const patchContact = params.correction.patchContactName?.trim() || null;

  if (patchAmountMinor !== null || patchContact !== null) {
    const candidates = updated.filter(
      (item) => item.included && (!targetSet || targetSet.has(item.position)),
    );

    const targets =
      targetSet || candidates.length === 1
        ? candidates
        : candidates.filter(
            (item) =>
              item.type === 'money_lent' ||
              item.type === 'money_borrowed' ||
              item.type === 'money_repayment' ||
              item.type === 'bill_due' ||
              item.type === 'bill_paid' ||
              item.amountMinor !== null,
          ).slice(0, 1);

    const finalTargets = targets.length > 0 ? targets : candidates.slice(0, 1);

    for (const item of finalTargets) {
      if (patchAmountMinor !== null) {
        item.amountMinor = patchAmountMinor;
        item.requiresLargeAmountAck = requiresLargeAmountAck(patchAmountMinor);
      }
      if (patchContact !== null) {
        item.contactName = patchContact;
      }
      item.missingFields = validateRequiredFieldsByType({
        type: item.type,
        title: item.title,
        contactName: item.contactName,
        amountMinor: item.amountMinor,
      });
    }
  }

  return updated;
}

export function buildVerifiedReadBackText(
  readBackInUserLanguage: string | null,
  items: readonly CaptureItemDTO[],
): string {
  const included = items.filter((item) => item.included);
  if (readBackInUserLanguage === null) {
    return buildReadBackFallback(included);
  }
  return verifyReadBackText({
    readBackInUserLanguage,
    items: included,
  }).text;
}
