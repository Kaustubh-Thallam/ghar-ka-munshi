import type { EntryCategory, EntryStatus, EntryType } from '@gkm/shared';

export const ENTRY_TYPE_TO_CATEGORY: Record<EntryType, EntryCategory> = {
  gas_booked: 'supplies',
  gas_delivered: 'supplies',
  money_lent: 'money',
  money_borrowed: 'money',
  money_repayment: 'money',
  bill_due: 'bills',
  bill_paid: 'bills',
  health_note: 'health',
  document_location: 'documents',
  service_visit: 'home_services',
  general_note: 'general',
};

export const ENTRY_TYPE_DEFAULT_STATUS: Record<EntryType, EntryStatus> = {
  gas_booked: 'pending',
  gas_delivered: 'settled',
  money_lent: 'pending',
  money_borrowed: 'pending',
  money_repayment: 'settled',
  bill_due: 'due',
  bill_paid: 'paid',
  health_note: 'info',
  document_location: 'info',
  service_visit: 'info',
  general_note: 'info',
};

export function entryTypeToCategory(type: EntryType): EntryCategory {
  return ENTRY_TYPE_TO_CATEGORY[type];
}

export function defaultStatusForEntryType(type: EntryType): EntryStatus {
  return ENTRY_TYPE_DEFAULT_STATUS[type];
}

export const HONORIFICS: ReadonlySet<string> = new Set([
  'mr',
  'mrs',
  'ms',
  'miss',
  'dr',
  'shri',
  'smt',
  'ji',
  'sir',
  'madam',
  'maam',
  'bhai',
  'bhaiya',
  'behen',
  'didi',
  'anna',
  'akka',
  'uncle',
  'aunty',
  'auntie',
  'chacha',
  'mama',
  'kaka',
  'babu',
  'sahab',
  'sahib',
]);

export function normalizeContactKey(contactName: string | null | undefined): string | null {
  if (!contactName) {
    return null;
  }
  const tokens = contactName
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[.,'"-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0 && !HONORIFICS.has(token));

  if (tokens.length === 0) {
    return null;
  }
  return tokens.join(' ');
}

export function buildSearchText(input: {
  title: string;
  contactName?: string | null;
  notes?: string | null;
  canonicalEnglish?: string | null;
  keywords?: readonly string[] | null;
  attributes?: Record<string, unknown> | null;
}): string {
  const parts: string[] = [];

  const pushText = (val: string | null | undefined) => {
    const trimmed = val?.trim();
    if (trimmed) {
      parts.push(trimmed);
    }
  };

  pushText(input.title);
  pushText(input.contactName);
  pushText(input.notes);
  pushText(input.canonicalEnglish);

  if (input.keywords) {
    for (const kw of input.keywords) {
      pushText(kw);
    }
  }

  if (input.attributes) {
    for (const val of Object.values(input.attributes)) {
      if (typeof val === 'string') {
        pushText(val);
      } else if (typeof val === 'number' && Number.isFinite(val)) {
        parts.push(String(val));
      }
    }
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
