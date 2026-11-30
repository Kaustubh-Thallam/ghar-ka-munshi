import {
  validateRequiredFieldsByType,
  type CaptureTargetPreviewDTO,
  type CaptureItemDTO,
  type EntryStatus,
  type EntryType,
} from '@gkm/shared';
import { and, asc, inArray, isNull, sql } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { entries } from '../../db/schema.js';
import { entryTypeToCategory, normalizeContactKey } from '../../domain/entry-types.js';

export interface OpenObligationRow {
  id: string;
  type: EntryType;
  status: EntryStatus;
  title: string;
  contactName: string | null;
  contactKey: string | null;
  amountMinor: number | null;
  outstandingMinor: number | null;
  eventDate: string | null;
  dueDate: string | null;
  createdAt: Date;
}

export interface PromptOpenObligation {
  id: string;
  type: EntryType;
  status: EntryStatus;
  title: string;
  contactName: string | null;
  amountRupees: number | null;
  outstandingRupees: number | null;
  dueDate: string | null;
}

const STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'to',
  'for',
  'of',
  'in',
  'on',
  'at',
  'with',
  'from',
  'i',
  'we',
  'my',
  'our',
  'have',
  'has',
  'need',
  'rs',
  'inr',
  'rupee',
  'rupees',
  'rupaye',
  'bill',
  'bills',
  'due',
  'pay',
  'paid',
  'repay',
  'repaid',
  'return',
  'returned',
  'settle',
  'settled',
  'clear',
  'cleared',
  'give',
  'gave',
  'lent',
  'borrow',
  'borrowed',
  'owe',
  'owed',
  'money',
  'amount',
  'ko',
  'ka',
  'ke',
  'ki',
  'se',
  'ne',
  'me',
  'maine',
  'aaj',
  'kal',
  'diye',
  'diya',
  'wapas',
  'bhara',
  'chuka',
]);

const SETTLEMENT_PHRASE_RE =
  /\b(paid|pay|repaid|repay|returned|return|settled|settle|cleared|clear|chuka|wapas|bhara|gave|diye|diya)\b/i;
const EXPLICIT_NEW_LOAN_RE =
  /\b(lent|loaned|udhaar|udhar|borrowed|borrowing|need\s+to\s+pay|have\s+to\s+pay|must\s+pay|owe)\b/i;
const INCOMING_RETURN_RE = /\b(returned|repaid|paid\s+back|gave\s+back|wapas)\b/i;

function tokenizeMeaningful(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

export async function fetchOpenObligations(
  db: DbClient,
  householdId: string,
): Promise<OpenObligationRow[]> {
  return db
    .select({
      id: entries.id,
      type: entries.type,
      status: entries.status,
      title: entries.title,
      contactName: entries.contactName,
      contactKey: entries.contactKey,
      amountMinor: entries.amountMinor,
      outstandingMinor: entries.outstandingMinor,
      eventDate: entries.eventDate,
      dueDate: entries.dueDate,
      createdAt: entries.createdAt,
    })
    .from(entries)
    .where(
      and(
        eqHouseholdAndOpen(householdId),
      ),
    )
    .orderBy(
      asc(sql`coalesce(${entries.dueDate}, ${entries.eventDate}, ${entries.createdAt}::date)`),
      asc(entries.createdAt),
      asc(entries.id),
    )
    .limit(30);
}

function eqHouseholdAndOpen(householdId: string) {
  return and(
    sql`${entries.householdId} = ${householdId}`,
    isNull(entries.deletedAt),
    inArray(entries.type, ['money_borrowed', 'money_lent', 'bill_due', 'gas_booked']),
    inArray(entries.status, ['pending', 'partial', 'due']),
  );
}

export function toPromptOpenObligations(
  rows: readonly OpenObligationRow[],
): PromptOpenObligation[] {
  return rows.slice(0, 25).map((row) => ({
    id: row.id,
    type: row.type,
    status: row.status,
    title: row.title,
    contactName: row.contactName,
    amountRupees: row.amountMinor !== null ? Math.round(row.amountMinor) / 100 : null,
    outstandingRupees:
      row.outstandingMinor !== null ? Math.round(row.outstandingMinor) / 100 : null,
    dueDate: row.dueDate,
  }));
}

export function buildTargetPreview(
  row: OpenObligationRow,
  itemAmountMinor: number | null,
): CaptureTargetPreviewDTO {
  let nextStatus: EntryStatus = 'settled';
  let nextOutstandingMinor: number | null = null;

  if (row.type === 'money_lent' || row.type === 'money_borrowed') {
    const current = row.outstandingMinor ?? row.amountMinor ?? 0;
    const deduction =
      typeof itemAmountMinor === 'number' && itemAmountMinor > 0 ? itemAmountMinor : current;
    nextOutstandingMinor = Math.max(0, current - deduction);
    nextStatus = nextOutstandingMinor === 0 ? 'settled' : 'partial';
  } else if (row.type === 'bill_due') {
    nextStatus = 'paid';
    nextOutstandingMinor = 0;
  }

  return {
    entryId: row.id,
    title: row.title,
    type: row.type,
    status: row.status,
    contactName: row.contactName,
    amountMinor: row.amountMinor,
    outstandingMinor: row.outstandingMinor ?? row.amountMinor,
    entryDate: row.eventDate ?? row.createdAt.toISOString().slice(0, 10),
    dueDate: row.dueDate,
    nextStatus,
    nextOutstandingMinor,
  };
}

function scoreCandidateMatch(
  item: CaptureItemDTO,
  row: OpenObligationRow,
  transcriptLower: string,
): number {
  let score = 0;
  const itemContactKey = normalizeContactKey(item.contactName);
  const rowContactKey = row.contactKey ?? normalizeContactKey(row.contactName);

  if (itemContactKey && rowContactKey) {
    if (itemContactKey === rowContactKey) {
      score += 6;
    } else if (
      itemContactKey.includes(rowContactKey) ||
      rowContactKey.includes(itemContactKey)
    ) {
      score += 4;
    }
  }

  const itemTokens = new Set([
    ...tokenizeMeaningful(item.title),
    ...tokenizeMeaningful(item.contactName),
    ...tokenizeMeaningful(typeof item.attributes.billName === 'string' ? item.attributes.billName : null),
    ...tokenizeMeaningful(transcriptLower),
  ]);
  const rowTokens = new Set([
    ...tokenizeMeaningful(row.title),
    ...tokenizeMeaningful(row.contactName),
  ]);

  let overlap = 0;
  for (const tok of itemTokens) {
    if (rowTokens.has(tok)) {
      overlap += 1;
    }
  }
  score += overlap * 3;

  const rowBalance = row.outstandingMinor ?? row.amountMinor;
  if (
    typeof item.amountMinor === 'number' &&
    item.amountMinor > 0 &&
    typeof rowBalance === 'number' &&
    rowBalance === item.amountMinor
  ) {
    score += 2;
  }

  return score;
}

function pickBestCandidate(
  candidates: readonly OpenObligationRow[],
  item: CaptureItemDTO,
  transcriptLower: string,
  minScore: number,
): OpenObligationRow | null {
  let best: OpenObligationRow | null = null;
  let bestScore = minScore - 1;
  for (const row of candidates) {
    const score = scoreCandidateMatch(item, row, transcriptLower);
    if (score > bestScore) {
      bestScore = score;
      best = row;
    }
  }
  return best;
}

export function attachMatchedTargets(params: {
  items: readonly CaptureItemDTO[];
  openRows: readonly OpenObligationRow[];
  transcript?: string;
  targetIdOverrides?: readonly (string | null | undefined)[];
}): CaptureItemDTO[] {
  const transcriptLower = (params.transcript ?? '').toLowerCase();
  const isIncomingReturn = INCOMING_RETURN_RE.test(transcriptLower);
  const looksLikeSettlement =
    SETTLEMENT_PHRASE_RE.test(transcriptLower) && !EXPLICIT_NEW_LOAN_RE.test(transcriptLower);

  const openLoans = params.openRows.filter(
    (r) => r.type === 'money_borrowed' || r.type === 'money_lent',
  );
  const openBorrowed = openLoans.filter((r) => r.type === 'money_borrowed');
  const openBills = params.openRows.filter((r) => r.type === 'bill_due');
  const openGasBooked = params.openRows.filter((r) => r.type === 'gas_booked');

  return params.items.map((rawItem, idx) => {
    const item: CaptureItemDTO = { ...rawItem };
    const override = params.targetIdOverrides?.[idx];

    if (override === null) {
      item.targetEntry = null;
      return item;
    }

    if (typeof override === 'string') {
      const explicitRow = params.openRows.find((r) => r.id === override);
      if (explicitRow) {
        item.targetEntry = buildTargetPreview(explicitRow, item.amountMinor);
        return item;
      }
      item.targetEntry = null;
      return item;
    }

    let matchedRow: OpenObligationRow | null = null;

    if (item.type === 'money_repayment') {
      const orderedLoans = [...openLoans].sort((a, b) => {
        if (!isIncomingReturn && a.type !== b.type) {
          return a.type === 'money_borrowed' ? -1 : 1;
        }
        return 0;
      });
      matchedRow = pickBestCandidate(orderedLoans, item, transcriptLower, 3);
      if (!matchedRow) {
        const billFallback = pickBestCandidate(openBills, item, transcriptLower, 4);
        if (billFallback) {
          matchedRow = billFallback;
          item.type = 'bill_paid';
          item.category = entryTypeToCategory('bill_paid');
        }
      }
    } else if (item.type === 'bill_paid') {
      matchedRow = pickBestCandidate(openBills, item, transcriptLower, 3);
      if (!matchedRow) {
        const borrowedFallback = pickBestCandidate(openBorrowed, item, transcriptLower, 4);
        if (borrowedFallback) {
          matchedRow = borrowedFallback;
          item.type = 'money_repayment';
          item.category = entryTypeToCategory('money_repayment');
          item.contactName = item.contactName || borrowedFallback.contactName;
        }
      }
    } else if (
      looksLikeSettlement &&
      (item.type === 'money_lent' || item.type === 'general_note')
    ) {
      const borrowedMatch = pickBestCandidate(openBorrowed, item, transcriptLower, 4);
      if (borrowedMatch) {
        matchedRow = borrowedMatch;
        item.type = 'money_repayment';
        item.category = entryTypeToCategory('money_repayment');
        item.contactName = item.contactName || borrowedMatch.contactName;
      } else {
        const billMatch = pickBestCandidate(openBills, item, transcriptLower, 5);
        if (billMatch) {
          matchedRow = billMatch;
          item.type = 'bill_paid';
          item.category = entryTypeToCategory('bill_paid');
          item.contactName = item.contactName || billMatch.contactName;
        }
      }
    } else if (item.type === 'gas_delivered') {
      matchedRow = openGasBooked[0] ?? null;
    }

    if (matchedRow) {
      item.targetEntry = buildTargetPreview(matchedRow, item.amountMinor);
    } else {
      item.targetEntry = null;
    }

    item.missingFields = validateRequiredFieldsByType({
      type: item.type,
      title: item.title,
      contactName: item.contactName,
      amountMinor: item.amountMinor,
    });

    return item;
  });
}
