import { isNull, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  CAPTURE_SOURCES,
  CAPTURE_STATUSES,
  ENTRY_CATEGORIES,
  ENTRY_STATUSES,
  ENTRY_TYPES,
  MEMBER_ROLES,
  type CaptureItemDTO,
} from '@gkm/shared';

export const citext = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'citext';
  },
});

export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
  toDriver(value) {
    return value;
  },
  fromDriver(value) {
    return Buffer.isBuffer(value) ? value : Buffer.from(value);
  },
});

export const tsvector = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'tsvector';
  },
});

// 6 DB enums aligned 1:1 with @gkm/shared (NO language enum)
export const memberRoleEnum = pgEnum('member_role', MEMBER_ROLES);
export const entryTypeEnum = pgEnum('entry_type', ENTRY_TYPES);
export const entryCategoryEnum = pgEnum('entry_category', ENTRY_CATEGORIES);
export const entryStatusEnum = pgEnum('entry_status', ENTRY_STATUSES);
export const captureStatusEnum = pgEnum('capture_status', CAPTURE_STATUSES);
export const captureSourceEnum = pgEnum('capture_source', CAPTURE_SOURCES);

export const households = pgTable(
  'households',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    inviteCode: citext('invite_code').notNull().unique(),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    gasCycleDays: smallint('gas_cycle_days').notNull().default(21),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    check('households_name_len_chk', sql`char_length(${t.name}) BETWEEN 1 AND 60`),
    check('households_invite_code_len_chk', sql`char_length(${t.inviteCode}) = 6`),
  ],
);

export const members = pgTable(
  'members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    role: memberRoleEnum('role').notNull().default('member'),
    pinHash: text('pin_hash'),
    replyLanguage: text('reply_language').notNull().default('auto'),
    fontScale: smallint('font_scale').notNull().default(100),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('members_hh_name_uq')
      .on(t.householdId, sql`lower(${t.displayName})`)
      .where(isNull(t.deletedAt)),
    check(
      'members_display_name_len_chk',
      sql`char_length(${t.displayName}) BETWEEN 1 AND 30`,
    ),
    check('members_font_scale_chk', sql`${t.fontScale} BETWEEN 100 AND 200`),
    check(
      'members_admin_pin_chk',
      sql`${t.role} NOT IN ('owner', 'admin') OR ${t.pinHash} IS NOT NULL`,
    ),
  ],
);

export const captures = pgTable(
  'captures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id),
    source: captureSourceEnum('source').notNull(),
    transcript: text('transcript').notNull(),
    language: text('language').notNull(),
    status: captureStatusEnum('status').notNull().default('pending_confirmation'),
    readbackText: text('readback_text').notNull(),
    clarificationQuestion: text('clarification_question'),
    ackRequested: boolean('ack_requested').notNull().default(false),
    items: jsonb('items').$type<CaptureItemDTO[]>().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '15 minutes'`),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('captures_hh_member_status_idx').on(t.householdId, t.memberId, t.status),
  ],
);

export const entries = pgTable(
  'entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    type: entryTypeEnum('type').notNull(),
    category: entryCategoryEnum('category').notNull(),
    status: entryStatusEnum('status').notNull(),
    title: text('title').notNull(),
    contactName: text('contact_name'),
    contactKey: text('contact_key'),
    amountMinor: bigint('amount_minor', { mode: 'number' }),
    currency: char('currency', { length: 3 }).notNull().default('INR'),
    outstandingMinor: bigint('outstanding_minor', { mode: 'number' }),
    eventDate: date('event_date', { mode: 'string' }),
    dueDate: date('due_date', { mode: 'string' }),
    attributes: jsonb('attributes').$type<Record<string, unknown>>().notNull().default({}),
    notes: text('notes'),
    relatedEntryId: uuid('related_entry_id'),
    sourceCaptureId: uuid('source_capture_id'),
    language: text('language').notNull(),
    searchText: text('search_text').notNull(),
    searchTsv: tsvector('search_tsv').generatedAlwaysAs(
      () => sql`to_tsvector('simple', search_text || ' ' || title)`,
    ),
    createdByMemberId: uuid('created_by_member_id')
      .notNull()
      .references(() => members.id),
    updatedByMemberId: uuid('updated_by_member_id')
      .notNull()
      .references(() => members.id),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('entries_hh_created_id_idx')
      .on(t.householdId, sql`${t.createdAt} DESC`, sql`${t.id} DESC`)
      .where(isNull(t.deletedAt)),
    index('entries_hh_type_date_idx')
      .on(t.householdId, t.type, sql`coalesce(${t.eventDate}, ${t.dueDate}) DESC`)
      .where(isNull(t.deletedAt)),
    index('entries_hh_status_idx')
      .on(t.householdId, t.status)
      .where(isNull(t.deletedAt)),
    index('entries_hh_contact_key_idx')
      .on(t.householdId, t.contactKey)
      .where(isNull(t.deletedAt)),
    index('entries_search_tsv_gin_idx').using('gin', t.searchTsv),
    index('entries_search_text_trgm_idx').using('gin', t.searchText.op('gin_trgm_ops')),
    check('entries_title_len_chk', sql`char_length(${t.title}) BETWEEN 1 AND 120`),
    check(
      'entries_amount_minor_chk',
      sql`${t.amountMinor} > 0 AND ${t.amountMinor} <= 1000000000`,
    ),
    check('entries_outstanding_minor_chk', sql`${t.outstandingMinor} >= 0`),
  ],
);

export const ttsAssets = pgTable(
  'tts_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    textHash: char('text_hash', { length: 64 }).notNull(),
    language: text('language').notNull(),
    model: text('model').notNull(),
    speaker: text('speaker').notNull(),
    text: text('text').notNull(),
    contentType: text('content_type').notNull().default('audio/wav'),
    audioBytes: bytea('audio_bytes'),
    expiresAt: timestamp('expires_at', { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '7 days'`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('tts_assets_cache_uq').on(
      t.householdId,
      t.textHash,
      t.language,
      t.model,
      t.speaker,
    ),
  ],
);
