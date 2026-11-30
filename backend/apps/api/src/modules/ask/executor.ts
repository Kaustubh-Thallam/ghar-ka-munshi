import type { EntryDTO, QueryPlan } from '@gkm/shared';
import {
  and,
  desc,
  eq,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { entries, members } from '../../db/schema.js';
import { isValidIsoDate } from '../../domain/dates.js';
import { normalizeContactKey } from '../../domain/entry-types.js';
import { toEntryDTO, type EntryRowWithAuthor } from '../entries/dto.js';

function escapeLike(val: string): string {
  return val.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

const entrySelectCols = {
  id: entries.id,
  householdId: entries.householdId,
  type: entries.type,
  category: entries.category,
  status: entries.status,
  title: entries.title,
  contactName: entries.contactName,
  contactKey: entries.contactKey,
  amountMinor: entries.amountMinor,
  currency: entries.currency,
  outstandingMinor: entries.outstandingMinor,
  eventDate: entries.eventDate,
  dueDate: entries.dueDate,
  attributes: entries.attributes,
  notes: entries.notes,
  relatedEntryId: entries.relatedEntryId,
  sourceCaptureId: entries.sourceCaptureId,
  language: entries.language,
  searchText: entries.searchText,
  createdByMemberId: entries.createdByMemberId,
  updatedByMemberId: entries.updatedByMemberId,
  deletedAt: entries.deletedAt,
  createdAt: entries.createdAt,
  updatedAt: entries.updatedAt,
  creatorDisplayName: members.displayName,
};

const ASK_STOPWORDS = new Set([
  'who',
  'what',
  'when',
  'where',
  'which',
  'why',
  'how',
  'are',
  'was',
  'were',
  'does',
  'did',
  'have',
  'has',
  'had',
  'the',
  'and',
  'for',
  'from',
  'with',
  'this',
  'that',
  'our',
  'your',
  'any',
  'owe',
  'owes',
  'owed',
  'money',
  'records',
  'record',
  'entries',
  'entry',
  'app',
  'can',
  'could',
  'tell',
  'show',
  'give',
  'find',
  'about',
  'please',
  'kis',
  'kab',
  'kya',
  'kaun',
  'kitna',
  'koi',
]);

function buildTermOrConditions(terms: readonly string[]): SQL | undefined {
  const perTerm: SQL[] = [];
  for (const rawTerm of terms) {
    const term = rawTerm.trim();
    if (term.length < 3 || ASK_STOPWORDS.has(term.toLowerCase())) {
      continue;
    }
    const likePattern = `%${escapeLike(term)}%`;
    const cond = or(
      sql`${entries.searchTsv} @@ plainto_tsquery('simple', ${term})`,
      sql`similarity(${entries.searchText}, ${term}) > 0.35`,
      sql`${entries.searchText} ILIKE ${likePattern} ESCAPE '\\'`,
      sql`${entries.title} ILIKE ${likePattern} ESCAPE '\\'`,
    );
    if (cond) {
      perTerm.push(cond);
    }
  }
  return perTerm.length > 0 ? or(...perTerm) : undefined;
}

export async function executeAskQuery(params: {
  db: DbClient;
  householdId: string;
  plan: QueryPlan;
  question: string;
  now: Date;
  timeZone: string;
}): Promise<EntryDTO[]> {
  const limit = Math.min(Math.max(params.plan.limit, 1), 25);
  const baseConditions: SQL[] = [
    eq(entries.householdId, params.householdId),
    isNull(entries.deletedAt),
  ];

  const conditions: SQL[] = [...baseConditions];

  if (params.plan.types && params.plan.types.length > 0) {
    conditions.push(inArray(entries.type, params.plan.types));
  }
  if (params.plan.categories && params.plan.categories.length > 0) {
    conditions.push(inArray(entries.category, params.plan.categories));
  }
  if (params.plan.statuses && params.plan.statuses.length > 0) {
    conditions.push(inArray(entries.status, params.plan.statuses));
  }
  if (params.plan.contactName) {
    const key = normalizeContactKey(params.plan.contactName);
    const likeContact = `%${escapeLike(params.plan.contactName.trim())}%`;
    const contactCond = key
      ? or(
          eq(entries.contactKey, key),
          sql`${entries.contactName} ILIKE ${likeContact} ESCAPE '\\'`,
        )
      : sql`${entries.contactName} ILIKE ${likeContact} ESCAPE '\\'`;
    if (contactCond) {
      conditions.push(contactCond);
    }
  }

  if (params.plan.searchTerms && params.plan.searchTerms.length > 0) {
    const termCond = buildTermOrConditions(params.plan.searchTerms);
    if (termCond) {
      conditions.push(termCond);
    }
  }

  if (params.plan.dateFrom && isValidIsoDate(params.plan.dateFrom)) {
    conditions.push(
      sql`coalesce(${entries.dueDate}, ${entries.eventDate}, (${entries.createdAt} AT TIME ZONE ${params.timeZone})::date) >= ${params.plan.dateFrom}::date`,
    );
  }
  if (params.plan.dateTo && isValidIsoDate(params.plan.dateTo)) {
    conditions.push(
      sql`coalesce(${entries.dueDate}, ${entries.eventDate}, (${entries.createdAt} AT TIME ZONE ${params.timeZone})::date) <= ${params.plan.dateTo}::date`,
    );
  }

  let rows: EntryRowWithAuthor[] = await params.db
    .select(entrySelectCols)
    .from(entries)
    .leftJoin(members, eq(entries.createdByMemberId, members.id))
    .where(and(...conditions))
    .orderBy(desc(entries.createdAt), desc(entries.id))
    .limit(limit);

  // Broad fallback ONLY on open-ended general_search when explicit filters weren't set
  const hasStructuredFilter =
    Boolean(params.plan.types?.length) ||
    Boolean(params.plan.categories?.length) ||
    Boolean(params.plan.statuses?.length) ||
    Boolean(params.plan.contactName);

  if (rows.length === 0 && params.plan.queryKind === 'general_search' && !hasStructuredFilter) {
    const fallbackTerms = params.question
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !ASK_STOPWORDS.has(w.toLowerCase()))
      .slice(0, 6);
    const fallbackCond = buildTermOrConditions(fallbackTerms);
    if (fallbackCond) {
      rows = await params.db
        .select(entrySelectCols)
        .from(entries)
        .leftJoin(members, eq(entries.createdByMemberId, members.id))
        .where(and(...baseConditions, fallbackCond))
        .orderBy(desc(entries.createdAt), desc(entries.id))
        .limit(limit);
    }
  }

  return rows.map((row) => toEntryDTO(row, params.now, params.timeZone));
}
