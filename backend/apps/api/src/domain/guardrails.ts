import type { EntryDTO, EntryType } from '@gkm/shared';
import { formatPlainRupees, minorToRupees } from './amounts.js';

/**
 * Unicode zero code points for the 9 Indic numeral blocks:
 * Devanagari (0966), Bengali (09E6), Gurmukhi (0A66), Gujarati (0AE6),
 * Oriya (0B66), Tamil (0BE6), Telugu (0C66), Kannada (0CE6), Malayalam (0D66).
 */
const INDIC_DIGIT_ZEROS: readonly number[] = [
  0x0966,
  0x09e6,
  0x0a66,
  0x0ae6,
  0x0b66,
  0x0be6,
  0x0c66,
  0x0ce6,
  0x0d66,
];

export function normalizeIndicNumerals(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    let mapped = ch;
    for (const zero of INDIC_DIGIT_ZEROS) {
      if (code >= zero && code <= zero + 9) {
        mapped = String.fromCharCode(0x30 + (code - zero));
        break;
      }
    }
    out += mapped;
  }
  return out;
}

export function extractNormalizedNumbers(text: string): number[] {
  const normalized = normalizeIndicNumerals(text).replace(/(?<=\d),(?=\d)/g, '');
  const matches = normalized.match(/(?:(?<!\d)-)?(?:\d+(?:\.\d+)?|(?<!\d)\.\d+)/g) ?? [];
  return matches.map((m) => Number(m)).filter((n) => Number.isFinite(n));
}

const MONTH_NAME_PATTERN =
  '(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)';
const ITEM_COUNT_HEADER_RE = /\b\d+\s+items?\b/gi;
const ISO_DATE_IN_TEXT_RE = /\b\d{4}-\d{2}-\d{2}\b/g;
const DAY_MONTH_DATE_RE = new RegExp(
  `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_NAME_PATTERN}(?:,?\\s+\\d{4})?\\b`,
  'gi',
);
const MONTH_DAY_DATE_RE = new RegExp(
  `\\b${MONTH_NAME_PATTERN}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\b`,
  'gi',
);
const TARIKH_DATE_RE = /\b\d{1,2}(?:st|nd|rd|th)?\s*(?:tarikh|tareekh|तारीख)(?=$|[^\p{L}])/giu;

function stripNonMoneyHeadersAndDates(text: string): string {
  return normalizeIndicNumerals(text)
    .replace(ITEM_COUNT_HEADER_RE, ' ')
    .replace(ISO_DATE_IN_TEXT_RE, ' ')
    .replace(DAY_MONTH_DATE_RE, ' ')
    .replace(MONTH_DAY_DATE_RE, ' ')
    .replace(TARIKH_DATE_RE, ' ');
}

function addIsoDateNumbers(isoDate: string | null | undefined, target: Set<number>): void {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return;
  }
  const [y, m, d] = isoDate.split('-');
  target.add(Number(y));
  target.add(Number(m));
  target.add(Number(d));
}

function addTextNumbers(text: string | null | undefined, target: Set<number>): void {
  if (!text) {
    return;
  }
  for (const n of extractNormalizedNumbers(text)) {
    target.add(n);
  }
}

export interface ReadBackItemInput {
  type: EntryType;
  title: string;
  contactName: string | null;
  amountMinor: number | null;
  eventDate: string | null;
  dueDate: string | null;
}

export function buildReadBackFallback(items: ReadonlyArray<ReadBackItemInput>): string {
  if (items.length === 0) {
    return 'I did not find any items to save.';
  }
  const parts = items.map((item) => {
    const chunks: string[] = [item.title.trim()];
    if (item.contactName && !item.title.toLowerCase().includes(item.contactName.toLowerCase())) {
      chunks.push(`for ${item.contactName.trim()}`);
    }
    if (typeof item.amountMinor === 'number' && item.amountMinor > 0) {
      chunks.push(`${formatPlainRupees(item.amountMinor)} rupees`);
    }
    if (item.dueDate) {
      chunks.push(`due ${item.dueDate}`);
    } else if (item.eventDate) {
      chunks.push(`on ${item.eventDate}`);
    }
    return chunks.join(' ');
  });
  const noun = items.length === 1 ? 'item' : 'items';
  return `I heard ${items.length} ${noun}: ${parts.join(', ')}. Shall I save?`;
}

export function verifyReadBackText(params: {
  readBackInUserLanguage: string | null;
  items: ReadonlyArray<ReadBackItemInput>;
}): { text: string; grounded: boolean } {
  const raw = params.readBackInUserLanguage?.trim() ?? '';
  if (raw.length === 0 || params.items.length === 0) {
    return {
      text: buildReadBackFallback(params.items),
      grounded: false,
    };
  }

  const foundNumbers = extractNormalizedNumbers(raw);
  const moneyScanNumbers = extractNormalizedNumbers(stripNonMoneyHeadersAndDates(raw));
  const moneyFoundCounts = new Map<number, number>();
  for (const n of moneyScanNumbers) {
    moneyFoundCounts.set(n, (moneyFoundCounts.get(n) ?? 0) + 1);
  }

  const expectedCounts = new Map<number, number>();
  const allowedNumbers = new Set<number>([params.items.length]);

  for (const item of params.items) {
    if (typeof item.amountMinor === 'number' && item.amountMinor > 0) {
      const rupees = minorToRupees(item.amountMinor);
      expectedCounts.set(rupees, (expectedCounts.get(rupees) ?? 0) + 1);
      allowedNumbers.add(rupees);
    }
    addIsoDateNumbers(item.eventDate, allowedNumbers);
    addIsoDateNumbers(item.dueDate, allowedNumbers);
    addTextNumbers(item.title, allowedNumbers);
    addTextNumbers(item.contactName, allowedNumbers);
  }

  for (const [expectedAmount, count] of expectedCounts.entries()) {
    if ((moneyFoundCounts.get(expectedAmount) ?? 0) < count) {
      return {
        text: buildReadBackFallback(params.items),
        grounded: false,
      };
    }
  }

  for (const n of foundNumbers) {
    if (!allowedNumbers.has(n)) {
      return {
        text: buildReadBackFallback(params.items),
        grounded: false,
      };
    }
  }

  return {
    text: raw,
    grounded: true,
  };
}

export type AskRetrievedEntry = Pick<
  EntryDTO,
  'id' | 'title' | 'contactName' | 'amountMinor' | 'outstandingMinor' | 'eventDate' | 'dueDate'
>;

function buildAskFallback(retrievedEntries: ReadonlyArray<AskRetrievedEntry>): {
  answerText: string;
  citedEntryIds: string[];
  grounded: boolean;
} {
  if (retrievedEntries.length === 0) {
    return {
      answerText: 'I could not find any matching records in your household.',
      citedEntryIds: [],
      grounded: false,
    };
  }

  const top = retrievedEntries.slice(0, 3);
  const summaryParts = top.map((entry) => {
    const pieces: string[] = [entry.title];
    if (entry.contactName) {
      pieces.push(`(${entry.contactName})`);
    }
    const minor = entry.outstandingMinor ?? entry.amountMinor;
    if (typeof minor === 'number' && minor > 0) {
      pieces.push(`${formatPlainRupees(minor)} rupees`);
    }
    if (entry.dueDate) {
      pieces.push(`due ${entry.dueDate}`);
    } else if (entry.eventDate) {
      pieces.push(`on ${entry.eventDate}`);
    }
    return pieces.join(' ');
  });

  return {
    answerText: `Here is what I found: ${summaryParts.join('; ')}.`,
    citedEntryIds: top.map((e) => e.id),
    grounded: false,
  };
}

export function verifyAskGrounding(params: {
  answerText: string;
  citedEntryIds: readonly string[];
  retrievedEntries: ReadonlyArray<AskRetrievedEntry>;
}): { answerText: string; citedEntryIds: string[]; grounded: boolean } {
  const raw = params.answerText.trim();
  if (raw.length === 0) {
    return buildAskFallback(params.retrievedEntries);
  }

  const validIds = new Set(params.retrievedEntries.map((e) => e.id));
  for (const citedId of params.citedEntryIds) {
    if (!validIds.has(citedId)) {
      return buildAskFallback(params.retrievedEntries);
    }
  }

  const foundNumbers = extractNormalizedNumbers(raw);

  if (params.retrievedEntries.length === 0) {
    if (foundNumbers.some((n) => n !== 0 || Object.is(n, -0))) {
      return buildAskFallback(params.retrievedEntries);
    }
    return {
      answerText: raw,
      citedEntryIds: [],
      grounded: true,
    };
  }

  if (params.citedEntryIds.length === 0) {
    // Allow an honest "no matching records" response (with no numbers) instead of dumping unrelated rows
    if (foundNumbers.length === 0) {
      return {
        answerText: raw,
        citedEntryIds: [],
        grounded: true,
      };
    }
    return buildAskFallback(params.retrievedEntries);
  }

  const allowedNumbers = new Set<number>([params.retrievedEntries.length]);
  let sumOutstandingMinor = 0;
  let sumAmountMinor = 0;
  let hasOutstanding = false;
  let hasAmount = false;

  for (const entry of params.retrievedEntries) {
    if (typeof entry.amountMinor === 'number' && entry.amountMinor >= 0) {
      allowedNumbers.add(minorToRupees(entry.amountMinor));
      sumAmountMinor += entry.amountMinor;
      hasAmount = true;
    }
    if (typeof entry.outstandingMinor === 'number' && entry.outstandingMinor >= 0) {
      allowedNumbers.add(minorToRupees(entry.outstandingMinor));
      sumOutstandingMinor += entry.outstandingMinor;
      hasOutstanding = true;
    }
    addIsoDateNumbers(entry.eventDate, allowedNumbers);
    addIsoDateNumbers(entry.dueDate, allowedNumbers);
    addTextNumbers(entry.title, allowedNumbers);
    addTextNumbers(entry.contactName, allowedNumbers);
  }

  if (params.retrievedEntries.length > 1) {
    if (hasOutstanding) {
      allowedNumbers.add(minorToRupees(sumOutstandingMinor));
    }
    if (hasAmount) {
      allowedNumbers.add(minorToRupees(sumAmountMinor));
    }
  }

  for (const n of foundNumbers) {
    if (!allowedNumbers.has(n)) {
      return buildAskFallback(params.retrievedEntries);
    }
  }

  return {
    answerText: raw,
    citedEntryIds: [...params.citedEntryIds],
    grounded: true,
  };
}
