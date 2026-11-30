import type {
  EntryCategory,
  EntryStatus,
  EntrySummaryDTO,
  EntryType,
} from '@gkm/shared';
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { DbClient } from '../../db/client.js';
import { entries, households, members } from '../../db/schema.js';
import { daysBetween, getLocalTodayIso } from '../../domain/dates.js';
import { decodeEntryCursor, encodeEntryCursor, type EntryRowWithAuthor } from './dto.js';

export type DbExecutor = Pick<
  DbClient,
  'select' | 'insert' | 'update' | 'delete' | 'execute'
>;

export interface InsertEntryRowInput {
  householdId: string;
  type: EntryType;
  category: EntryCategory;
  status: EntryStatus;
  title: string;
  contactName: string | null;
  contactKey: string | null;
  amountMinor: number | null;
  outstandingMinor: number | null;
  eventDate: string | null;
  dueDate: string | null;
  attributes: Record<string, unknown>;
  notes: string | null;
  relatedEntryId?: string | null;
  sourceCaptureId?: string | null;
  language: string;
  searchText: string;
  createdByMemberId: string;
  updatedByMemberId: string;
  now?: Date;
}

const entrySelectColumns = {
  id: entries.id,
  type: entries.type,
  category: entries.category,
  status: entries.status,
  title: entries.title,
  contactName: entries.contactName,
  amountMinor: entries.amountMinor,
  outstandingMinor: entries.outstandingMinor,
  eventDate: entries.eventDate,
  dueDate: entries.dueDate,
  attributes: entries.attributes,
  notes: entries.notes,
  sourceCaptureId: entries.sourceCaptureId,
  language: entries.language,
  createdByMemberId: entries.createdByMemberId,
  deletedAt: entries.deletedAt,
  createdAt: entries.createdAt,
  creatorDisplayName: members.displayName,
};

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export async function getHouseholdTimezone(
  db: DbExecutor,
  householdId: string,
): Promise<string> {
  const [row] = await db
    .select({ timezone: households.timezone })
    .from(households)
    .where(and(eq(households.id, householdId), isNull(households.deletedAt)))
    .limit(1);
  return row?.timezone ?? 'Asia/Kolkata';
}

export async function getMemberDisplayName(
  db: DbExecutor,
  memberId: string,
): Promise<string> {
  const [row] = await db
    .select({ displayName: members.displayName })
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);
  return row?.displayName ?? 'Family Member';
}

export async function findEntryById(
  db: DbExecutor,
  householdId: string,
  entryId: string,
  opts: { includeDeleted?: boolean } = {},
): Promise<EntryRowWithAuthor | null> {
  const conditions = [
    eq(entries.id, entryId),
    eq(entries.householdId, householdId),
  ];
  if (!opts.includeDeleted) {
    conditions.push(isNull(entries.deletedAt));
  }

  const [row] = await db
    .select(entrySelectColumns)
    .from(entries)
    .leftJoin(members, eq(entries.createdByMemberId, members.id))
    .where(and(...conditions))
    .limit(1);

  return row ?? null;
}

export async function listEntriesRepo(
  db: DbExecutor,
  params: {
    householdId: string;
    category?: EntryCategory;
    status?: EntryStatus;
    q?: string;
    cursor?: string;
    limit: number;
  },
): Promise<{ rows: EntryRowWithAuthor[]; nextCursor: string | null }> {
  const conditions = [
    eq(entries.householdId, params.householdId),
    isNull(entries.deletedAt),
  ];

  if (params.category) {
    conditions.push(eq(entries.category, params.category));
  }
  if (params.status) {
    conditions.push(eq(entries.status, params.status));
  }

  const trimmedQ = params.q?.trim();
  if (trimmedQ && trimmedQ.length > 0) {
    const decoded = params.cursor ? decodeEntryCursor(params.cursor, 'offset') : null;
    const offset = decoded?.mode === 'offset' ? decoded.offset : 0;
    const escapedLike = `%${escapeLikePattern(trimmedQ)}%`;

    const searchCond = or(
      sql`${entries.searchTsv} @@ plainto_tsquery('simple', ${trimmedQ})`,
      sql`${entries.searchTsv} @@ websearch_to_tsquery('simple', ${trimmedQ})`,
      sql`similarity(${entries.searchText}, ${trimmedQ}) > 0.12`,
      sql`${entries.searchText} ILIKE ${escapedLike} ESCAPE '\\'`,
      sql`${entries.title} ILIKE ${escapedLike} ESCAPE '\\'`,
    );
    if (searchCond) {
      conditions.push(searchCond);
    }

    const rankExpr = sql<number>`(
      ts_rank(${entries.searchTsv}, plainto_tsquery('simple', ${trimmedQ})) +
      greatest(similarity(${entries.searchText}, ${trimmedQ}), similarity(${entries.title}, ${trimmedQ}))
    )`;

    const rows = await db
      .select(entrySelectColumns)
      .from(entries)
      .leftJoin(members, eq(entries.createdByMemberId, members.id))
      .where(and(...conditions))
      .orderBy(desc(rankExpr), desc(entries.createdAt), desc(entries.id))
      .limit(params.limit + 1)
      .offset(offset);

    const hasMore = rows.length > params.limit;
    const slice = hasMore ? rows.slice(0, params.limit) : rows;
    const nextCursor = hasMore
      ? encodeEntryCursor({ mode: 'offset', offset: offset + slice.length })
      : null;

    return { rows: slice, nextCursor };
  }

  if (params.cursor) {
    const decoded = decodeEntryCursor(params.cursor, 'keyset');
    if (decoded.mode === 'keyset') {
      conditions.push(
        sql`(${entries.createdAt}, ${entries.id}) < (${decoded.createdAt}::timestamptz, ${decoded.id}::uuid)`,
      );
    }
  }

  const rows = await db
    .select(entrySelectColumns)
    .from(entries)
    .leftJoin(members, eq(entries.createdByMemberId, members.id))
    .where(and(...conditions))
    .orderBy(desc(entries.createdAt), desc(entries.id))
    .limit(params.limit + 1);

  const hasMore = rows.length > params.limit;
  const slice = hasMore ? rows.slice(0, params.limit) : rows;
  const lastRow = slice[slice.length - 1];
  const nextCursor =
    hasMore && lastRow
      ? encodeEntryCursor({
          mode: 'keyset',
          createdAt: lastRow.createdAt.toISOString(),
          id: lastRow.id,
        })
      : null;

  return { rows: slice, nextCursor };
}

export async function getEntriesSummaryRepo(
  db: DbExecutor,
  householdId: string,
  now: Date,
  timeZone: string,
): Promise<EntrySummaryDTO> {
  const todayIso = getLocalTodayIso(now, timeZone);

  const [agg] = await db
    .select({
      dueToday: sql<number>`coalesce(sum(case when ${entries.dueDate} = ${todayIso}::date and ${entries.status} not in ('paid', 'settled', 'info') then 1 else 0 end), 0)::int`,
      overdue: sql<number>`coalesce(sum(case when ${entries.dueDate} < ${todayIso}::date and ${entries.status} not in ('paid', 'settled', 'info') then 1 else 0 end), 0)::int`,
      owedToUsMinor: sql<string>`coalesce(sum(case when ${entries.type} = 'money_lent' and ${entries.status} in ('pending', 'partial') then coalesce(${entries.outstandingMinor}, ${entries.amountMinor}, 0) else 0 end), 0)::text`,
      weOweMinor: sql<string>`coalesce(sum(case when ${entries.type} = 'money_borrowed' and ${entries.status} in ('pending', 'partial') then coalesce(${entries.outstandingMinor}, ${entries.amountMinor}, 0) else 0 end), 0)::text`,
    })
    .from(entries)
    .where(and(eq(entries.householdId, householdId), isNull(entries.deletedAt)));

  const [latestGas] = await db
    .select({
      eventDate: entries.eventDate,
      createdAt: entries.createdAt,
    })
    .from(entries)
    .where(
      and(
        eq(entries.householdId, householdId),
        isNull(entries.deletedAt),
        inArray(entries.type, ['gas_booked', 'gas_delivered']),
      ),
    )
    .orderBy(
      desc(sql`coalesce(${entries.eventDate}, (${entries.createdAt} AT TIME ZONE ${timeZone})::date)`),
      desc(entries.createdAt),
    )
    .limit(1);

  let daysSinceGas: number | null = null;
  if (latestGas) {
    const gasDateIso = latestGas.eventDate ?? getLocalTodayIso(latestGas.createdAt, timeZone);
    daysSinceGas = Math.max(0, daysBetween(gasDateIso, todayIso));
  }

  return {
    dueToday: Number(agg?.dueToday ?? 0),
    overdue: Number(agg?.overdue ?? 0),
    owedToUsMinor: Number(agg?.owedToUsMinor ?? '0'),
    weOweMinor: Number(agg?.weOweMinor ?? '0'),
    daysSinceGas,
  };
}

export async function insertEntryRow(
  db: DbExecutor,
  values: InsertEntryRowInput,
): Promise<EntryRowWithAuthor> {
  const [inserted] = await db
    .insert(entries)
    .values({
      id: uuidv7(),
      householdId: values.householdId,
      type: values.type,
      category: values.category,
      status: values.status,
      title: values.title,
      contactName: values.contactName,
      contactKey: values.contactKey,
      amountMinor: values.amountMinor,
      outstandingMinor: values.outstandingMinor,
      eventDate: values.eventDate,
      dueDate: values.dueDate,
      attributes: values.attributes,
      notes: values.notes,
      relatedEntryId: values.relatedEntryId ?? null,
      sourceCaptureId: values.sourceCaptureId ?? null,
      language: values.language,
      searchText: values.searchText,
      createdByMemberId: values.createdByMemberId,
      updatedByMemberId: values.updatedByMemberId,
      ...(values.now ? { createdAt: values.now, updatedAt: values.now } : {}),
    })
    .returning({
      id: entries.id,
      type: entries.type,
      category: entries.category,
      status: entries.status,
      title: entries.title,
      contactName: entries.contactName,
      amountMinor: entries.amountMinor,
      outstandingMinor: entries.outstandingMinor,
      eventDate: entries.eventDate,
      dueDate: entries.dueDate,
      attributes: entries.attributes,
      notes: entries.notes,
      sourceCaptureId: entries.sourceCaptureId,
      language: entries.language,
      createdByMemberId: entries.createdByMemberId,
      deletedAt: entries.deletedAt,
      createdAt: entries.createdAt,
    });

  if (!inserted) {
    throw new Error('Failed to insert entry');
  }

  const creatorDisplayName = await getMemberDisplayName(db, values.createdByMemberId);
  return {
    ...inserted,
    creatorDisplayName,
  };
}

export async function findOpenLoanByIdForUpdate(
  tx: DbExecutor,
  householdId: string,
  entryId: string,
) {
  const rows = await tx
    .select({
      id: entries.id,
      amountMinor: entries.amountMinor,
      outstandingMinor: entries.outstandingMinor,
      status: entries.status,
    })
    .from(entries)
    .where(
      and(
        eq(entries.id, entryId),
        eq(entries.householdId, householdId),
        isNull(entries.deletedAt),
        inArray(entries.type, ['money_lent', 'money_borrowed']),
        inArray(entries.status, ['pending', 'partial']),
        sql`coalesce(${entries.outstandingMinor}, ${entries.amountMinor}, 0) > 0`,
      ),
    )
    .limit(1)
    .for('update');

  return rows[0] ?? null;
}

export async function findOldestOpenLoanForUpdate(
  tx: DbExecutor,
  householdId: string,
  contactKey: string,
) {
  const rows = await tx
    .select({
      id: entries.id,
      amountMinor: entries.amountMinor,
      outstandingMinor: entries.outstandingMinor,
      status: entries.status,
    })
    .from(entries)
    .where(
      and(
        eq(entries.householdId, householdId),
        eq(entries.contactKey, contactKey),
        isNull(entries.deletedAt),
        inArray(entries.type, ['money_lent', 'money_borrowed']),
        inArray(entries.status, ['pending', 'partial']),
        sql`coalesce(${entries.outstandingMinor}, ${entries.amountMinor}, 0) > 0`,
      ),
    )
    .orderBy(
      sql`coalesce(${entries.eventDate}, ${entries.createdAt}::date) ASC`,
      entries.createdAt,
      entries.id,
    )
    .limit(1)
    .for('update');

  return rows[0] ?? null;
}

export async function findLatestUndoableEntries(
  db: DbExecutor,
  householdId: string,
  memberId: string,
  cutoff: Date,
): Promise<EntryRowWithAuthor[]> {
  const [newest] = await db
    .select(entrySelectColumns)
    .from(entries)
    .leftJoin(members, eq(entries.createdByMemberId, members.id))
    .where(
      and(
        eq(entries.householdId, householdId),
        eq(entries.createdByMemberId, memberId),
        isNull(entries.deletedAt),
        gte(entries.createdAt, cutoff),
      ),
    )
    .orderBy(desc(entries.createdAt), desc(entries.id))
    .limit(1);

  if (!newest) {
    return [];
  }

  if (newest.sourceCaptureId) {
    return db
      .select(entrySelectColumns)
      .from(entries)
      .leftJoin(members, eq(entries.createdByMemberId, members.id))
      .where(
        and(
          eq(entries.householdId, householdId),
          eq(entries.createdByMemberId, memberId),
          eq(entries.sourceCaptureId, newest.sourceCaptureId),
          isNotNull(entries.sourceCaptureId),
          isNull(entries.deletedAt),
          gte(entries.createdAt, cutoff),
        ),
      )
      .orderBy(desc(entries.createdAt), desc(entries.id));
  }

  return [newest];
}
