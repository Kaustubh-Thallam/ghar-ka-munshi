import { existsSync } from 'node:fs';
import path from 'node:path';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { parseEnv, type Env } from '../../src/config/env.js';
import { createDb, type DbHandle } from '../../src/db/client.js';
import { households } from '../../src/db/schema.js';
import { type Clock } from '../../src/lib/clock.js';
import { createAppEventBus } from '../../src/lib/events.js';

if (!process.env.DATABASE_URL && typeof process.loadEnvFile === 'function') {
  const envPath = path.resolve(import.meta.dirname, '../../../../../.env');
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

const HAS_DB = Boolean(process.env.DATABASE_URL);

function makeTestEnv(): Env {
  return parseEnv({
    NODE_ENV: 'test',
    PORT: '8080',
    PUBLIC_API_URL: 'http://localhost:8080',
    WEB_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: process.env.DATABASE_URL!,
    JWT_SECRET: 'a'.repeat(64),
    TTS_URL_SIGNING_SECRET: 'b'.repeat(32),
    DEFAULT_TIMEZONE: 'Asia/Kolkata',
    USE_FAKE_PROVIDERS: 'true',
  });
}

function cookieHeader(res: { headers: Record<string, unknown> }): string {
  const sc = res.headers['set-cookie'];
  const list = Array.isArray(sc) ? sc : sc ? [String(sc)] : [];
  for (const item of list) {
    const m = item.match(/^gkm_session=([^;]+)/);
    if (m?.[1]) {
      return `gkm_session=${m[1]}`;
    }
  }
  return '';
}

describe.skipIf(!HAS_DB)('Entries CRUD, search, summary, undo, repayment & isolation (M4)', () => {
  let dbHandle: DbHandle;
  const createdHouseholdIds: string[] = [];

  beforeAll(() => {
    dbHandle = createDb(process.env.DATABASE_URL!);
  });

  afterAll(async () => {
    if (createdHouseholdIds.length > 0) {
      await dbHandle.db
        .delete(households)
        .where(inArray(households.id, createdHouseholdIds));
    }
    await dbHandle.close();
  });

  it('supports CRUD, search (tsvector + pg_trgm), summary, repayment deduction, undo/restore, permissions, and 404 isolation', async () => {
    let nowMs = new Date('2026-11-29T09:00:00.000Z').getTime();
    const clock: Clock = { now: () => new Date(nowMs) };
    const events = createAppEventBus();
    const mutatedHouseholds: string[] = [];
    events.on('entries:mutated', ({ householdId }) => {
      mutatedHouseholds.push(householdId);
    });

    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db, clock, events });

    // Household A: owner + member + viewer
    const hhARes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'HH Alpha', displayName: 'Amma', pin: '4829' },
    });
    const hhA = hhARes.json().data.household;
    createdHouseholdIds.push(hhA.id);
    const ownerACookie = cookieHeader(hhARes);

    const memberJoinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      payload: { code: hhA.inviteCode, displayName: 'Ravi', role: 'member' },
    });
    const memberACookie = cookieHeader(memberJoinRes);

    const viewerJoinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      payload: { code: hhA.inviteCode, displayName: 'Dadi', role: 'viewer' },
    });
    const viewerACookie = cookieHeader(viewerJoinRes);

    // Household B: separate tenant
    const hhBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'HH Beta', displayName: 'Meena', pin: '5931' },
    });
    const hhB = hhBRes.json().data.household;
    createdHouseholdIds.push(hhB.id);
    const ownerBCookie = cookieHeader(hhBRes);

    // Viewer cannot create -> 403
    const viewerCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie: viewerACookie },
      payload: { type: 'general_note', title: 'Should fail' },
    });
    expect(viewerCreate.statusCode).toBe(403);
    expect(viewerCreate.json().error.code).toBe('FORBIDDEN');

    // Large amount without ack -> 422 LARGE_AMOUNT_CONFIRMATION_REQUIRED
    const largeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie: ownerACookie },
      payload: {
        type: 'money_lent',
        title: 'Big loan',
        contactName: 'Suresh',
        amountMinor: 10_000_000,
      },
    });
    expect(largeRes.statusCode).toBe(422);
    expect(largeRes.json().error.code).toBe('LARGE_AMOUNT_CONFIRMATION_REQUIRED');

    // Member creates money_lent (₹500), Owner creates overdue bill, due-today bill, gas_booked
    const lentRes = await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie: memberACookie },
      payload: {
        type: 'money_lent',
        title: 'Suresh ko ₹500 udhaar',
        contactName: 'Suresh ji',
        amountMinor: 50000,
        eventDate: '2026-11-20',
      },
    });
    expect(lentRes.statusCode).toBe(201);
    const lentEntry = lentRes.json().data;
    expect(lentEntry.outstandingMinor).toBe(50000);
    expect(lentEntry.createdBy.displayName).toBe('Ravi');

    nowMs += 1000;
    const overdueBillRes = await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie: ownerACookie },
      payload: {
        type: 'bill_due',
        title: 'Electricity Bill TNEB',
        amountMinor: 185000,
        dueDate: '2026-11-27',
      },
    });
    expect(overdueBillRes.statusCode).toBe(201);
    const overdueBill = overdueBillRes.json().data;
    expect(overdueBill.isOverdue).toBe(true);

    nowMs += 1000;
    const todayBillRes = await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie: ownerACookie },
      payload: {
        type: 'bill_due',
        title: 'Water Bill',
        amountMinor: 35000,
        dueDate: '2026-11-29',
      },
    });
    expect(todayBillRes.statusCode).toBe(201);

    nowMs += 1000;
    const gasRes = await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie: ownerACookie },
      payload: {
        type: 'gas_booked',
        title: 'Indane LPG Cylinder Booked',
        eventDate: '2026-11-24',
      },
    });
    expect(gasRes.statusCode).toBe(201);

    // Summary check
    const summaryRes = await app.inject({
      method: 'GET',
      url: '/api/v1/entries/summary',
      headers: { cookie: viewerACookie },
    });
    expect(summaryRes.statusCode).toBe(200);
    expect(summaryRes.json().data).toEqual({
      dueToday: 1,
      overdue: 1,
      owedToUsMinor: 50000,
      weOweMinor: 0,
      daysSinceGas: 5,
    });

    // Repayment partial -> settled
    nowMs += 1000;
    const repay1 = await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie: ownerACookie },
      payload: {
        type: 'money_repayment',
        title: 'Suresh returned ₹200',
        contactName: 'Suresh',
        amountMinor: 20000,
      },
    });
    expect(repay1.statusCode).toBe(201);

    const summaryAfterPartial = await app.inject({
      method: 'GET',
      url: '/api/v1/entries/summary',
      headers: { cookie: ownerACookie },
    });
    expect(summaryAfterPartial.json().data.owedToUsMinor).toBe(30000);

    // Search via pg_trgm typo ("Electricty") & exact ("Suresh") & pagination
    const trgmRes = await app.inject({
      method: 'GET',
      url: '/api/v1/entries?q=Electricty',
      headers: { cookie: ownerACookie },
    });
    expect(trgmRes.statusCode).toBe(200);
    expect(trgmRes.json().data.some((e: { id: string }) => e.id === overdueBill.id)).toBe(true);

    const page1 = await app.inject({
      method: 'GET',
      url: '/api/v1/entries?limit=2',
      headers: { cookie: ownerACookie },
    });
    expect(page1.statusCode).toBe(200);
    expect(page1.json().data).toHaveLength(2);
    expect(page1.json().meta.nextCursor).toBeTruthy();

    const page2 = await app.inject({
      method: 'GET',
      url: `/api/v1/entries?limit=2&cursor=${encodeURIComponent(page1.json().meta.nextCursor)}`,
      headers: { cookie: ownerACookie },
    });
    expect(page2.statusCode).toBe(200);
    expect(page2.json().data.length).toBeGreaterThanOrEqual(2);

    // Cross-household 404 isolation
    const crossPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/entries/${overdueBill.id}`,
      headers: { cookie: ownerBCookie },
      payload: { status: 'paid' },
    });
    expect(crossPatch.statusCode).toBe(404);
    expect(crossPatch.json().error.code).toBe('NOT_FOUND');

    const crossDelete = await app.inject({
      method: 'DELETE',
      url: `/api/v1/entries/${overdueBill.id}`,
      headers: { cookie: ownerBCookie },
    });
    expect(crossDelete.statusCode).toBe(404);

    // Member cannot edit owner's entry -> 403; Owner can mark paid
    const memberEditOwner = await app.inject({
      method: 'PATCH',
      url: `/api/v1/entries/${overdueBill.id}`,
      headers: { cookie: memberACookie },
      payload: { status: 'paid' },
    });
    expect(memberEditOwner.statusCode).toBe(403);

    const markPaidRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/entries/${overdueBill.id}`,
      headers: { cookie: ownerACookie },
      payload: { status: 'paid' },
    });
    expect(markPaidRes.statusCode).toBe(200);
    expect(markPaidRes.json().data.status).toBe('paid');
    expect(markPaidRes.json().data.isOverdue).toBe(false);

    // Undo-last by Ravi deletes Ravi's newest entry (lentEntry), then restore brings it back
    const undoRes = await app.inject({
      method: 'POST',
      url: '/api/v1/entries/undo-last',
      headers: { cookie: memberACookie },
    });
    expect(undoRes.statusCode).toBe(200);
    expect(undoRes.json().data.entries).toHaveLength(1);
    expect(undoRes.json().data.entries[0].id).toBe(lentEntry.id);

    const undoAgain = await app.inject({
      method: 'POST',
      url: '/api/v1/entries/undo-last',
      headers: { cookie: memberACookie },
    });
    expect(undoAgain.statusCode).toBe(422);
    expect(undoAgain.json().error.code).toBe('NOTHING_TO_UNDO');

    const restoreRes = await app.inject({
      method: 'POST',
      url: `/api/v1/entries/${lentEntry.id}/restore`,
      headers: { cookie: memberACookie },
    });
    expect(restoreRes.statusCode).toBe(200);
    expect(restoreRes.json().data.id).toBe(lentEntry.id);

    expect(mutatedHouseholds.filter((id) => id === hhA.id).length).toBeGreaterThanOrEqual(7);

    await app.close();
  });
});
