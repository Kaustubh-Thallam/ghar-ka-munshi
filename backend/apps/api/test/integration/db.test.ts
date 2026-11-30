import { existsSync } from 'node:fs';
import path from 'node:path';
import { sql as drizzleSql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type DbClient, type DbHandle } from '../../src/db/client.js';
import * as schema from '../../src/db/schema.js';
import { SEED_IDS } from '../../src/db/seed.js';
import { verifyPin } from '../../src/modules/auth/pin.js';
import { createDbActiveMemberVerifier } from '../../src/plugins/auth.js';

if (!process.env.DATABASE_URL && typeof process.loadEnvFile === 'function') {
  const envPath = path.resolve(import.meta.dirname, '../../../../../.env');
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

class RollbackTransaction extends Error {}

const HAS_DB = Boolean(process.env.DATABASE_URL);

function getPgErrorCode(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null) {
    return undefined;
  }
  const direct = (err as { code?: unknown }).code;
  if (typeof direct === 'string') {
    return direct;
  }
  const cause = (err as { cause?: unknown }).cause;
  if (typeof cause === 'object' && cause !== null) {
    const nested = (cause as { code?: unknown }).code;
    if (typeof nested === 'string') {
      return nested;
    }
  }
  return undefined;
}

describe.skipIf(!HAS_DB)(
  'Neon PostgreSQL 16 schema, constraints, seed & auth DB verifier',
  () => {
    let dbHandle: DbHandle;

    beforeAll(() => {
      dbHandle = createDb(process.env.DATABASE_URL!);
    });

    afterAll(async () => {
      await dbHandle.close();
    });

    async function withRollback(fn: (txDb: DbClient) => Promise<void>): Promise<void> {
      try {
        await dbHandle.db.transaction(async (tx) => {
          await fn(tx as unknown as DbClient);
          throw new RollbackTransaction();
        });
      } catch (err) {
        if (!(err instanceof RollbackTransaction)) {
          throw err;
        }
      }
    }

    it('verifies seeded household, members, Amma scrypt PIN, and 6 entries with populated search_tsv', async () => {
      const [hh] = await dbHandle.db
        .select()
        .from(schema.households)
        .where(drizzleSql`${schema.households.id} = ${SEED_IDS.household}`);
      expect(hh).toBeDefined();
      expect(hh?.name).toBe('Sharma Family');
      expect(hh?.inviteCode).toBe('GHAR26');

      const mems = await dbHandle.db
        .select()
        .from(schema.members)
        .where(drizzleSql`${schema.members.householdId} = ${SEED_IDS.household}`);
      const memberIds = new Set(mems.map((m) => m.id));
      expect(memberIds.has(SEED_IDS.amma)).toBe(true);
      expect(memberIds.has(SEED_IDS.appa)).toBe(true);
      expect(memberIds.has(SEED_IDS.ravi)).toBe(true);
      const amma = mems.find((m) => m.id === SEED_IDS.amma);
      expect(amma?.role).toBe('owner');
      expect(amma?.pinHash).toBeTruthy();
      await expect(verifyPin('4829', amma!.pinHash!)).resolves.toBe(true);

      const tsvRows = (await dbHandle.db.execute(
        drizzleSql`SELECT id, search_tsv IS NOT NULL AS has_tsv FROM entries WHERE household_id = ${SEED_IDS.household}`,
      )) as unknown as Array<{ id: string; has_tsv: boolean }>;
      const entryIds = new Set(tsvRows.map((row) => row.id));
      const seededEntryIds = [
        SEED_IDS.entryMoneyLent,
        SEED_IDS.entryBillOverdue,
        SEED_IDS.entryBillToday,
        SEED_IDS.entryGasBooked,
        SEED_IDS.entryHealthNote,
        SEED_IDS.entryDocument,
      ];
      for (const seededId of seededEntryIds) {
        expect(entryIds.has(seededId)).toBe(true);
      }
      for (const row of tsvRows) {
        expect(row.has_tsv).toBe(true);
      }
    });

    it('enforces members_hh_name_uq partial unique index (case-insensitive active only, allows reuse after soft delete)', async () => {
      await withRollback(async (txDb) => {
        // Savepoint so expected constraint failure does not abort outer transaction
        let dupError: unknown;
        try {
          await txDb.transaction(async (sp) => {
            await sp.insert(schema.members).values({
              householdId: SEED_IDS.household,
              displayName: 'amma',
              role: 'member',
            });
          });
        } catch (err) {
          dupError = err;
        }
        expect(getPgErrorCode(dupError)).toBe('23505');

        // Soft-delete existing Amma, then re-inserting 'Amma' succeeds
        await txDb
          .update(schema.members)
          .set({ deletedAt: new Date() })
          .where(drizzleSql`${schema.members.id} = ${SEED_IDS.amma}`);

        const inserted = await txDb
          .insert(schema.members)
          .values({
            householdId: SEED_IDS.household,
            displayName: 'Amma',
            role: 'member',
          })
          .returning({ id: schema.members.id });
        expect(inserted).toHaveLength(1);
      });
    });

    it('enforces CHECK constraints on members and entries', async () => {
      await withRollback(async (txDb) => {
        const expectCheckViolation = async (fn: (sp: DbClient) => Promise<void>) => {
          let caught: unknown;
          try {
            await txDb.transaction(async (sp) => {
              await fn(sp as unknown as DbClient);
            });
          } catch (err) {
            caught = err;
          }
          expect(getPgErrorCode(caught)).toBe('23514');
        };

        // owner/admin without pin_hash -> fails members_admin_pin_chk
        await expectCheckViolation(async (sp) => {
          await sp.insert(schema.members).values({
            householdId: SEED_IDS.household,
            displayName: 'NewAdmin',
            role: 'admin',
            pinHash: null,
          });
        });

        // font_scale out of [100, 200] -> fails members_font_scale_chk
        await expectCheckViolation(async (sp) => {
          await sp.insert(schema.members).values({
            householdId: SEED_IDS.household,
            displayName: 'SmallFont',
            role: 'member',
            fontScale: 99,
          });
        });

        await expectCheckViolation(async (sp) => {
          await sp.insert(schema.members).values({
            householdId: SEED_IDS.household,
            displayName: 'BigFont',
            role: 'member',
            fontScale: 201,
          });
        });

        // amount_minor = 0 -> fails entries_amount_minor_chk
        await expectCheckViolation(async (sp) => {
          await sp.insert(schema.entries).values({
            householdId: SEED_IDS.household,
            type: 'bill_due',
            category: 'bills',
            status: 'due',
            title: 'Zero bill',
            amountMinor: 0,
            language: 'en-IN',
            searchText: 'Zero bill',
            createdByMemberId: SEED_IDS.ravi,
            updatedByMemberId: SEED_IDS.ravi,
          });
        });

        // amount_minor = 1_000_000_001 -> fails entries_amount_minor_chk
        await expectCheckViolation(async (sp) => {
          await sp.insert(schema.entries).values({
            householdId: SEED_IDS.household,
            type: 'bill_due',
            category: 'bills',
            status: 'due',
            title: 'Huge bill',
            amountMinor: 1_000_000_001,
            language: 'en-IN',
            searchText: 'Huge bill',
            createdByMemberId: SEED_IDS.ravi,
            updatedByMemberId: SEED_IDS.ravi,
          });
        });

        // outstanding_minor = -1 -> fails entries_outstanding_minor_chk
        await expectCheckViolation(async (sp) => {
          await sp.insert(schema.entries).values({
            householdId: SEED_IDS.household,
            type: 'money_lent',
            category: 'money',
            status: 'pending',
            title: 'Negative balance',
            amountMinor: 5000,
            outstandingMinor: -1,
            language: 'en-IN',
            searchText: 'Negative balance',
            createdByMemberId: SEED_IDS.ravi,
            updatedByMemberId: SEED_IDS.ravi,
          });
        });
      });
    });

    it('supports search_tsv and pg_trgm queries and fail-closed DB member verifier', async () => {
      await withRollback(async (txDb) => {
        const ftsMatches = await txDb.execute(
          drizzleSql`SELECT id FROM entries WHERE household_id = ${SEED_IDS.household} AND search_tsv @@ plainto_tsquery('simple', 'Ramesh')`,
        );
        expect(ftsMatches.length).toBeGreaterThanOrEqual(1);

        const trgmMatches = await txDb.execute(
          drizzleSql`SELECT id FROM entries WHERE household_id = ${SEED_IDS.household} AND search_text ILIKE '%Airtel%'`,
        );
        expect(trgmMatches.length).toBeGreaterThanOrEqual(1);

        const verifier = createDbActiveMemberVerifier(txDb);
        const active = await verifier(SEED_IDS.amma, SEED_IDS.household);
        expect(active).toEqual({
          memberId: SEED_IDS.amma,
          householdId: SEED_IDS.household,
          role: 'owner',
        });

        await txDb
          .update(schema.members)
          .set({ deletedAt: new Date() })
          .where(drizzleSql`${schema.members.id} = ${SEED_IDS.amma}`);
        await expect(verifier(SEED_IDS.amma, SEED_IDS.household)).resolves.toBeNull();
      });
    });
  },
);
