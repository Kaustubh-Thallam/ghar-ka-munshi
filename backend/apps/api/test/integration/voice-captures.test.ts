import { existsSync } from 'node:fs';
import path from 'node:path';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { parseEnv, type Env } from '../../src/config/env.js';
import { createDb, type DbHandle } from '../../src/db/client.js';
import { households } from '../../src/db/schema.js';
import { type Clock } from '../../src/lib/clock.js';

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

function buildMultipartAudio(params: {
  boundary: string;
  filename: string;
  mimeType: string;
  audioBytes: Buffer;
  context?: Record<string, unknown>;
}): Buffer {
  const chunks: Buffer[] = [];
  if (params.context) {
    chunks.push(
      Buffer.from(
        `--${params.boundary}\r\nContent-Disposition: form-data; name="context"\r\n\r\n${JSON.stringify(params.context)}\r\n`,
        'utf8',
      ),
    );
  }
  chunks.push(
    Buffer.from(
      `--${params.boundary}\r\nContent-Disposition: form-data; name="audio"; filename="${params.filename}"\r\nContent-Type: ${params.mimeType}\r\n\r\n`,
      'utf8',
    ),
  );
  chunks.push(params.audioBytes);
  chunks.push(Buffer.from(`\r\n--${params.boundary}--\r\n`, 'utf8'));
  return Buffer.concat(chunks);
}

describe.skipIf(!HAS_DB)('Voice turns, Captures, Fast-Path, Guardrails & Repayments (M7)', () => {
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

  it('handles multipart .webm/.mp4 voice capture, fast-path confirm, repayment deduction, correction, undo, ask & briefing', async () => {
    let nowMs = new Date('2026-11-29T09:00:00Z').getTime();
    const clock: Clock = { now: () => new Date(nowMs) };
    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db, clock });

    const hhRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'Voice Home', displayName: 'Amma', pin: '4829', replyLanguage: 'auto' },
    });
    const hh = hhRes.json().data.household;
    createdHouseholdIds.push(hh.id);
    const cookie = cookieHeader(hhRes);

    // 1. Multipart .webm capture -> 3 items (gas_booked, money_lent Ravi 500, bill_due)
    const webmBuf = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.from('__FAKE_TRANSCRIPT__:hi-IN:Aaj gas book kiya, Ravi ko 500 rupaye diye, aur EB bill 15 tarikh ko hai.', 'utf8'),
    ]);
    const boundary = '----GkmBoundary123';
    const voiceRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns',
      headers: {
        cookie,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: buildMultipartAudio({
        boundary,
        filename: 'clip.webm',
        mimeType: 'audio/webm;codecs=opus',
        audioBytes: webmBuf,
        context: { mode: 'auto', durationMs: 4200, languageHint: 'auto' },
      }),
    });
    expect(voiceRes.statusCode).toBe(200);
    const v1 = voiceRes.json().data;
    expect(v1.kind).toBe('capture_created');
    expect(v1.capture.items).toHaveLength(3);
    expect(v1.tts?.url).toContain('/api/v1/tts/');

    // 2. Reject + amount ("No, 5000") routes to LLM correct -> updates Ravi loan to 5000 rupees
    const correctRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie },
      payload: {
        text: 'No, 5000',
        context: { mode: 'auto', activeCaptureId: v1.capture.id, languageHint: 'auto' },
      },
    });
    expect(correctRes.statusCode).toBe(200);
    const corrected = correctRes.json().data;
    expect(corrected.kind).toBe('capture_updated');
    const raviItem = corrected.capture.items.find((i: { contactName: string | null }) => i.contactName === 'Ravi');
    expect(raviItem.amountMinor).toBe(500_000);

    // 3. Fast-path multilingual confirm ("Haan, save kar do") -> capture_confirmed, 3 entries saved
    const confirmVoiceRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie },
      payload: {
        text: 'Haan, save kar do',
        context: { mode: 'auto', activeCaptureId: v1.capture.id, languageHint: 'hi-IN' },
      },
    });
    expect(confirmVoiceRes.statusCode).toBe(200);
    const confirmed = confirmVoiceRes.json().data;
    expect(confirmed.kind).toBe('capture_confirmed');
    expect(confirmed.entries).toHaveLength(3);

    // 4. iOS .mp4 upload recording repayment from Ravi (2000 rupees) + confirm via REST POST /captures/:id/confirm (empty body!)
    nowMs += 1000;
    const mp4Buf = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]),
      Buffer.from('__FAKE_TRANSCRIPT__:en-IN:Ravi returned 2000', 'utf8'),
    ]);
    const repayVoiceRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns',
      headers: {
        cookie,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: buildMultipartAudio({
        boundary,
        filename: 'ios.mp4',
        mimeType: 'audio/mp4',
        audioBytes: mp4Buf,
      }),
    });
    expect(repayVoiceRes.statusCode).toBe(200);
    const repayCapId = repayVoiceRes.json().data.capture.id;

    const restConfirmRes = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${repayCapId}/confirm`,
      headers: { cookie },
    });
    expect(restConfirmRes.statusCode).toBe(201);
    expect(restConfirmRes.json().data.entries[0].type).toBe('money_repayment');

    // Verify Ravi loan outstanding dropped from 5000 to 3000 (partial)
    const summaryRes = await app.inject({
      method: 'GET',
      url: '/api/v1/entries/summary',
      headers: { cookie },
    });
    expect(summaryRes.json().data.owedToUsMinor).toBe(300_000);

    // Double confirm -> 409 CAPTURE_NOT_PENDING
    const doubleConfirm = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${repayCapId}/confirm`,
      headers: { cookie },
      payload: {},
    });
    expect(doubleConfirm.statusCode).toBe(409);
    expect(doubleConfirm.json().error.code).toBe('CAPTURE_NOT_PENDING');

    // 5. Voice undo_last removes the repayment entry
    const undoVoiceRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie },
      payload: { text: 'delete the last one' },
    });
    expect(undoVoiceRes.statusCode).toBe(200);
    expect(undoVoiceRes.json().data.kind).toBe('undo_done');
    expect(undoVoiceRes.json().data.entries).toHaveLength(1);

    // 6. Voice Ask & Briefing through /voice/turns/text
    const askVoiceRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie },
      payload: { text: 'Who owes us money?' },
    });
    expect(askVoiceRes.statusCode).toBe(200);
    expect(askVoiceRes.json().data.kind).toBe('answer');

    const briefVoiceRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie },
      payload: { text: 'morning briefing' },
    });
    expect(briefVoiceRes.statusCode).toBe(200);
    expect(briefVoiceRes.json().data.kind).toBe('briefing');

    await app.close();
  });

  it('enforces read-back numeric/Indic guardrails, large-amount ack, capture expiry, PATCH/cancel, and upload bounds', async () => {
    let nowMs = new Date('2026-11-29T09:00:00Z').getTime();
    const clock: Clock = { now: () => new Date(nowMs) };
    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db, clock });

    const hhARes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'Guard Home A', displayName: 'Amma', pin: '4829', replyLanguage: 'hi-IN' },
    });
    const hhA = hhARes.json().data.household;
    createdHouseholdIds.push(hhA.id);
    const cookieA = cookieHeader(hhARes);

    const hhBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'Guard Home B', displayName: 'Meena', pin: '5931' },
    });
    createdHouseholdIds.push(hhBRes.json().data.household.id);
    const cookieB = cookieHeader(hhBRes);

    // Indic numerals in readBack pass verification
    const indicRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie: cookieA },
      payload: { text: 'Ravi ko 500 rupaye diye __FAKE_INDIC_READBACK__' },
    });
    expect(indicRes.statusCode).toBe(200);
    expect(indicRes.json().data.capture.readBackText).toContain('५००');

    // Missing amount in readBack falls back to deterministic English readBack containing 500
    const missingReadbackRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie: cookieA },
      payload: { text: 'Ravi ko 500 rupaye diye __FAKE_MISSING_READBACK__' },
    });
    expect(missingReadbackRes.statusCode).toBe(200);
    expect(missingReadbackRes.json().data.capture.readBackText).toContain('500 rupees');

    // Ungrounded extra amount (99999) falls back to deterministic readBack without 99999
    const ungroundedReadbackRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie: cookieA },
      payload: { text: 'Ravi ko 500 rupaye diye __FAKE_UNGROUNDED_READBACK__' },
    });
    expect(ungroundedReadbackRes.statusCode).toBe(200);
    expect(ungroundedReadbackRes.json().data.capture.readBackText).not.toContain('99999');
    expect(ungroundedReadbackRes.json().data.capture.readBackText).toContain('500 rupees');

    // PATCH capture + cross-household 404 + cancel
    const capId = indicRes.json().data.capture.id;
    const crossPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/captures/${capId}`,
      headers: { cookie: cookieB },
      payload: {
        items: [{ type: 'money_lent', title: 'Hack', contactName: 'Ravi', amountMinor: 50000, included: true }],
      },
    });
    expect(crossPatch.statusCode).toBe(404);

    const patchOk = await app.inject({
      method: 'PATCH',
      url: `/api/v1/captures/${capId}`,
      headers: { cookie: cookieA },
      payload: {
        items: [{ type: 'money_lent', title: 'Lent to Ravi', contactName: 'Ravi', amountMinor: 75000, included: true }],
      },
    });
    expect(patchOk.statusCode).toBe(200);
    expect(patchOk.json().data.readBackText).toContain('750 rupees');

    // Large amount ack flow (>= 1,00,000)
    const largeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie: cookieA },
      payload: { text: 'Lent 250000 to Vikram' },
    });
    const largeCapId = largeRes.json().data.capture.id;

    const voiceConfirmNoAck = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie: cookieA },
      payload: {
        text: 'Yes',
        context: { mode: 'auto', activeCaptureId: largeCapId, languageHint: 'auto' },
      },
    });
    expect(voiceConfirmNoAck.statusCode).toBe(200);
    expect(voiceConfirmNoAck.json().data.kind).toBe('needs_large_amount_ack');

    const restConfirmNoAck = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${largeCapId}/confirm`,
      headers: { cookie: cookieA },
      payload: { largeAmountAcknowledged: false },
    });
    expect(restConfirmNoAck.statusCode).toBe(422);
    expect(restConfirmNoAck.json().error.code).toBe('LARGE_AMOUNT_CONFIRMATION_REQUIRED');

    const restConfirmWithAck = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${largeCapId}/confirm`,
      headers: { cookie: cookieA },
      payload: { largeAmountAcknowledged: true },
    });
    expect(restConfirmWithAck.statusCode).toBe(201);

    // Repayment with no open loan -> 422 INCOMPLETE_ITEMS & capture remains pending
    const noLoanRepayRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie: cookieA },
      payload: { text: 'Karan returned 500' },
    });
    const noLoanCapId = noLoanRepayRes.json().data.capture.id;
    const failedConfirm = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${noLoanCapId}/confirm`,
      headers: { cookie: cookieA },
      payload: {},
    });
    expect(failedConfirm.statusCode).toBe(422);
    expect(failedConfirm.json().error.code).toBe('INCOMPLETE_ITEMS');

    // Cancel capture
    const cancelRes = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${noLoanCapId}/cancel`,
      headers: { cookie: cookieA },
    });
    expect(cancelRes.statusCode).toBe(200);

    // Expired capture -> 410 CAPTURE_EXPIRED
    nowMs += 20 * 60 * 1000;
    const expiredConfirm = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${capId}/confirm`,
      headers: { cookie: cookieA },
      payload: {},
    });
    expect(expiredConfirm.statusCode).toBe(410);
    expect(expiredConfirm.json().error.code).toBe('CAPTURE_EXPIRED');

    // Invalid MIME -> 415 AUDIO_INVALID, duration > 30s -> 422 AUDIO_TOO_LONG
    const boundary = '----GkmBoundary456';
    const badMimeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns',
      headers: { cookie: cookieA, 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: buildMultipartAudio({
        boundary,
        filename: 'note.txt',
        mimeType: 'text/plain',
        audioBytes: Buffer.from('hello world'),
      }),
    });
    expect(badMimeRes.statusCode).toBe(415);
    expect(badMimeRes.json().error.code).toBe('AUDIO_INVALID');

    const tooLongRes = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns',
      headers: { cookie: cookieA, 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: buildMultipartAudio({
        boundary,
        filename: 'long.webm',
        mimeType: 'audio/webm',
        audioBytes: Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5]),
        context: { mode: 'auto', durationMs: 31_000, languageHint: 'auto' },
      }),
    });
    expect(tooLongRes.statusCode).toBe(422);
    expect(tooLongRes.json().error.code).toBe('AUDIO_TOO_LONG');

    await app.close();
  });

  it('recognizes older payable records and bills in preview and updates them on confirm', async () => {
    const clock: Clock = { now: () => new Date('2026-11-29T09:00:00Z') };
    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db, clock });

    const hhRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'Update Preview Home', displayName: 'Amma', pin: '4829', replyLanguage: 'en-IN' },
    });
    const hhId = hhRes.json().data.household.id as string;
    createdHouseholdIds.push(hhId);
    const cookie = cookieHeader(hhRes);

    // 1. User initially records an obligation: "I have to pay Vikram 500"
    const oweTurn = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie },
      payload: { text: 'I have to pay Vikram 500' },
    });
    expect(oweTurn.statusCode).toBe(200);
    const oweCapture = oweTurn.json().data.capture;
    expect(oweCapture.items[0].type).toBe('money_borrowed');
    expect(oweCapture.items[0].targetEntry ?? null).toBeNull();

    const oweConfirm = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${oweCapture.id}/confirm`,
      headers: { cookie },
      payload: {},
    });
    expect(oweConfirm.statusCode).toBe(201);
    const oweEntryId = oweConfirm.json().data.entries[0].id as string;

    // 2. Days later, user says: "I have paid 500 to Vikram" -> preview shows targetEntry update
    const payTurn = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie },
      payload: { text: 'I have paid 500 to Vikram' },
    });
    expect(payTurn.statusCode).toBe(200);
    const payCapture = payTurn.json().data.capture;
    expect(payCapture.items[0].type).toBe('money_repayment');
    expect(payCapture.items[0].targetEntry).toMatchObject({
      entryId: oweEntryId,
      type: 'money_borrowed',
      status: 'pending',
      nextStatus: 'settled',
      nextOutstandingMinor: 0,
    });

    const payConfirm = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${payCapture.id}/confirm`,
      headers: { cookie },
      payload: {},
    });
    expect(payConfirm.statusCode).toBe(201);

    const listAfterPay = await app.inject({
      method: 'GET',
      url: '/api/v1/entries',
      headers: { cookie },
    });
    expect(listAfterPay.statusCode).toBe(200);
    const updatedOwe = listAfterPay
      .json()
      .data.find((item: { id: string }) => item.id === oweEntryId);
    expect(updatedOwe).toBeDefined();
    expect(updatedOwe.status).toBe('settled');
    expect(updatedOwe.outstandingMinor).toBe(0);

    // 3. Open bill_due recognized in preview and updated in-place to paid
    const createBill = await app.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: { cookie },
      payload: {
        type: 'bill_due',
        title: 'Water bill',
        amountMinor: 80_000,
        dueDate: '2026-12-02',
      },
    });
    expect(createBill.statusCode).toBe(201);
    const billId = createBill.json().data.id as string;

    const payBillTurn = await app.inject({
      method: 'POST',
      url: '/api/v1/voice/turns/text',
      headers: { cookie },
      payload: { text: 'Paid water bill' },
    });
    expect(payBillTurn.statusCode).toBe(200);
    const payBillCap = payBillTurn.json().data.capture;
    expect(payBillCap.items[0].type).toBe('bill_paid');
    expect(payBillCap.items[0].targetEntry).toMatchObject({
      entryId: billId,
      type: 'bill_due',
      status: 'due',
      nextStatus: 'paid',
    });

    const payBillConfirm = await app.inject({
      method: 'POST',
      url: `/api/v1/captures/${payBillCap.id}/confirm`,
      headers: { cookie },
      payload: {},
    });
    expect(payBillConfirm.statusCode).toBe(201);
    expect(payBillConfirm.json().data.entries[0].id).toBe(billId);
    expect(payBillConfirm.json().data.entries[0].status).toBe('paid');

    const listAfterBill = await app.inject({
      method: 'GET',
      url: '/api/v1/entries',
      headers: { cookie },
    });
    const updatedBill = listAfterBill
      .json()
      .data.find((item: { id: string }) => item.id === billId);
    expect(updatedBill.status).toBe('paid');

    await app.close();
  });
});
