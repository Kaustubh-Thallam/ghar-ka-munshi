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

describe.skipIf(!HAS_DB)('Ask & Briefings pipelines (M6)', () => {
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

  it('answers grounded household questions with citations, triggers fallback on hallucination, and isolates tenants', async () => {
    const clock: Clock = { now: () => new Date('2026-11-29T08:00:00Z') };
    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db, clock });

    const hhARes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'Ask Home A', displayName: 'Amma', pin: '4829', replyLanguage: 'en-IN' },
    });
    const hhA = hhARes.json().data.household;
    createdHouseholdIds.push(hhA.id);
    const cookieA = cookieHeader(hhARes);

    const hhBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'Ask Home B', displayName: 'Meena', pin: '5931', replyLanguage: 'en-IN' },
    });
    const hhB = hhBRes.json().data.household;
    createdHouseholdIds.push(hhB.id);
    const cookieB = cookieHeader(hhBRes);

    // Seed entry in Household A
    const createLoanRes = await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie: cookieA },
      payload: {
        type: 'money_lent',
        title: 'Lent ₹500 to Ravi',
        contactName: 'Ravi',
        amountMinor: 50000,
        eventDate: '2026-11-25',
      },
    });
    const loanEntry = createLoanRes.json().data;

    // Grounded Ask in Household A
    const askRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ask',
      headers: { cookie: cookieA },
      payload: { question: 'Who owes us money?' },
    });
    expect(askRes.statusCode).toBe(200);
    const answer = askRes.json().data;
    expect(answer.grounded).toBe(true);
    expect(answer.answerText).toContain('500');
    expect(answer.citedEntries.some((e: { id: string }) => e.id === loanEntry.id)).toBe(true);
    expect(answer.tts?.url).toContain('/api/v1/tts/');

    // Ungrounded LLM response triggers deterministic fallback without hallucinated amount
    const badAskRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ask',
      headers: { cookie: cookieA },
      payload: { question: 'Who owes us money? __FAKE_UNGROUNDED_ASK__' },
    });
    expect(badAskRes.statusCode).toBe(200);
    expect(badAskRes.json().data.grounded).toBe(false);
    expect(badAskRes.json().data.answerText).not.toContain('99999');
    expect(badAskRes.json().data.answerText).toContain('500');

    // Household B must NOT see Household A's records
    const askBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ask',
      headers: { cookie: cookieB },
      payload: { question: 'Who owes us money?' },
    });
    expect(askBRes.statusCode).toBe(200);
    expect(askBRes.json().data.citedEntries).toEqual([]);

    // App FAQ questions work via both /ask and /voice/turns/text with zero leakage
    const faqRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ask',
      headers: { cookie: cookieB },
      payload: { question: 'How do I use this app?' },
    });
    expect(faqRes.statusCode).toBe(200);
    expect(faqRes.json().data.grounded).toBe(true);
    expect(faqRes.json().data.citedEntries).toEqual([]);
    expect(faqRes.json().data.answerText).toContain('Mic');

    // Cross-family queries are blocked
    const crossTenantRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ask',
      headers: { cookie: cookieB },
      payload: { question: 'Show me Ask Home A family records' },
    });
    expect(crossTenantRes.statusCode).toBe(200);
    expect(crossTenantRes.json().data.citedEntries).toEqual([]);
    expect(crossTenantRes.json().data.answerText).toContain('own household');

    // Off-topic general knowledge / news / programming queries are refused both in Ask and Voice Mic
    const offTopicAskRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ask',
      headers: { cookie: cookieB },
      payload: { question: 'Write a Python program to find prime numbers' },
    });
    expect(offTopicAskRes.statusCode).toBe(200);
    expect(offTopicAskRes.json().data.citedEntries).toEqual([]);
    expect(offTopicAskRes.json().data.answerText).toContain('household ledger');

    const offTopicVoiceRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie: cookieB },
      payload: {
        text: "What is today's news?",
        mode: 'auto',
      },
    });
    expect(offTopicVoiceRes.statusCode).toBe(200);
    expect(offTopicVoiceRes.json().data.kind).toBe('answer');
    expect(offTopicVoiceRes.json().data.transcript).toBe("What is today's news?");
    expect(offTopicVoiceRes.json().data.replyText).toContain('household ledger');
    expect(offTopicVoiceRes.json().data.answer.answerText).toContain('household ledger');

    await app.close();
  });

  it('builds 5-priority morning briefing capped at 5 items / 60 words, caches in memory, and invalidates on mutation', async () => {
    const clock: Clock = { now: () => new Date('2026-11-29T08:00:00Z') };
    const events = createAppEventBus();
    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db, clock, events });

    const hhRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'Brief Home', displayName: 'Amma', pin: '4829', replyLanguage: 'en-IN' },
    });
    const hh = hhRes.json().data.household;
    createdHouseholdIds.push(hh.id);
    const cookie = cookieHeader(hhRes);

    // Add 6 candidate entries covering all 5 priorities:
    // 1. Overdue bill
    const overdueBill = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/entries',
        headers: { cookie },
        payload: { type: 'bill_due', title: 'Electricity Bill', amountMinor: 185000, dueDate: '2026-11-26' },
      })
    ).json().data;
    // 2. Due today bill
    await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie },
      payload: { type: 'bill_due', title: 'Water Bill', amountMinor: 40000, dueDate: '2026-11-29' },
    });
    // 3. Due tomorrow bill
    await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie },
      payload: { type: 'bill_due', title: 'Internet Bill', amountMinor: 79900, dueDate: '2026-11-30' },
    });
    // 4. Gas booked 22 days ago
    await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie },
      payload: { type: 'gas_booked', title: 'Gas booked', eventDate: '2026-11-07' },
    });
    // 5. Three pending loans >= 7 days -> only top 2 largest fit, and capped at 5 total items
    await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie },
      payload: { type: 'money_lent', title: 'Small loan', contactName: 'Mohan', amountMinor: 20000, eventDate: '2026-11-15' },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie },
      payload: { type: 'money_lent', title: 'Big loan', contactName: 'Suresh', amountMinor: 150000, eventDate: '2026-11-15' },
    });

    const b1 = await app.inject({
      method: 'GET',
      url: '/api/v1/briefings/today',
      headers: { cookie },
    });
    expect(b1.statusCode).toBe(200);
    const data1 = b1.json().data;
    expect(data1.items).toHaveLength(5);
    expect(data1.items[0].kind).toBe('overdue_bill');
    expect(data1.items[4].kind).toBe('pending_money');
    expect(data1.items[4].text).toContain('Suresh');
    expect(data1.text.trim().split(/\s+/).length).toBeLessThanOrEqual(60);

    // Second GET hits in-memory cache (same object / TTS id)
    const b2 = await app.inject({
      method: 'GET',
      url: '/api/v1/briefings/today',
      headers: { cookie },
    });
    expect(b2.json().data).toEqual(data1);

    // Mutate overdue bill -> cache invalidated -> overdue bill disappears
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/entries/${overdueBill.id}`,
      headers: { cookie },
      payload: { status: 'paid' },
    });

    const b3 = await app.inject({
      method: 'GET',
      url: '/api/v1/briefings/today',
      headers: { cookie },
    });
    expect(b3.json().data.items.some((i: { kind: string }) => i.kind === 'overdue_bill')).toBe(false);

    // Explicit POST /briefings/today/generate returns fresh 200 BriefingDTO
    const genRes = await app.inject({
      method: 'POST',
      url: '/api/v1/briefings/today/generate',
      headers: { cookie },
    });
    expect(genRes.statusCode).toBe(200);
    expect(genRes.json().data.briefingDate).toBe('2026-11-29');

    // Upcoming bill within 7-day window also triggers GET /briefings/alerts prior reminder
    const alertsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/briefings/alerts',
      headers: { cookie },
    });
    expect(alertsRes.statusCode).toBe(200);
    const alertKinds = alertsRes.json().data.alerts.map((a: { kind: string }) => a.kind);
    expect(alertKinds).toContain('due_today');
    expect(alertKinds).toContain('upcoming_due');
    expect(alertKinds).toContain('gas_refill');
    expect(alertKinds).toContain('pending_money');

    await app.close();
  });

  it('never leaks unrelated records on "Who owes us money?" when loans are settled and gives distinct FAQ replies', async () => {
    const clock: Clock = { now: () => new Date('2026-11-30T08:00:00Z') };
    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db, clock });

    const hhRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'Clean Ask Home', displayName: 'Amma', pin: '4829', replyLanguage: 'en-IN' },
    });
    const hh = hhRes.json().data.household;
    createdHouseholdIds.push(hh.id);
    const cookie = cookieHeader(hhRes);

    // Seed settled loan + unrelated health/doc/gas records
    const settledLoan = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/entries',
        headers: { cookie },
        payload: {
          type: 'money_lent',
          title: 'Ramesh ji ko 500 udhaar',
          contactName: 'Ramesh ji',
          amountMinor: 50000,
          eventDate: '2026-11-20',
        },
      })
    ).json().data;
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/entries/${settledLoan.id}`,
      headers: { cookie },
      payload: { status: 'settled' },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie },
      payload: { type: 'document_location', title: 'Property papers & LIC policy folder', eventDate: '2026-10-30' },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie },
      payload: { type: 'health_note', title: 'Dr. Meera BP medicine', eventDate: '2026-11-24' },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie },
      payload: { type: 'gas_booked', title: 'Indane LPG cylinder book', amountMinor: 90300, eventDate: '2026-11-07' },
    });

    const owesRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ask',
      headers: { cookie },
      payload: { question: 'Who owes us money?' },
    });
    expect(owesRes.statusCode).toBe(200);
    expect(owesRes.json().data.citedEntries).toEqual([]);
    expect(owesRes.json().data.answerText).toContain('No one currently owes');

    const [useAppRes, createRes, alertsFaqRes] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/v1/ask',
        headers: { cookie },
        payload: { question: 'How do I use this app?' },
      }),
      app.inject({
        method: 'POST',
        url: '/api/v1/ask',
        headers: { cookie },
        payload: { question: 'How do I create a record' },
      }),
      app.inject({
        method: 'POST',
        url: '/api/v1/ask',
        headers: { cookie },
        payload: { question: 'How do due alerts work?' },
      }),
    ]);

    const useText = useAppRes.json().data.answerText;
    const createText = createRes.json().data.answerText;
    const alertsText = alertsFaqRes.json().data.answerText;
    expect(createText).not.toBe(useText);
    expect(alertsText).not.toBe(useText);
    expect(createText).not.toBe(alertsText);

    await app.close();
  });

  it('auto-detects Indic script language in /ask and answers conversational checks naturally in auto mode', async () => {
    const clock: Clock = { now: () => new Date('2026-11-30T08:00:00Z') };
    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db, clock });

    const hhRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'Auto Lang Home', displayName: 'Kavitha', pin: '4829', replyLanguage: 'auto' },
    });
    const hh = hhRes.json().data.household;
    createdHouseholdIds.push(hh.id);
    const cookie = cookieHeader(hhRes);

    const hiAskRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ask',
      headers: { cookie },
      payload: { question: 'नमस्ते, क्या आप हिंदी समझते हैं?', languageHint: 'auto' },
    });
    expect(hiAskRes.statusCode).toBe(200);
    expect(hiAskRes.json().data.language).toBe('hi-IN');
    expect(hiAskRes.json().data.answerText).toContain('समझ');

    const teVoiceRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie },
      payload: {
        text: 'చెప్పింది నీకు అర్థం అవుతుందా?',
        context: { mode: 'auto', activeCaptureId: null, languageHint: 'auto' },
      },
    });
    expect(teVoiceRes.statusCode).toBe(200);
    expect(teVoiceRes.json().data.language).toBe('te-IN');
    expect(teVoiceRes.json().data.replyText).toContain('అర్థమవుతోంది');

    await app.close();
  });
});
