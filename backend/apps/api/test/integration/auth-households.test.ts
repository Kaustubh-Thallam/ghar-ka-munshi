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

function extractCookieValue(setCookie: string | string[] | undefined, name: string): string {
  const items = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const item of items) {
    const match = item.match(new RegExp(`^${name}=([^;]+)`));
    if (match?.[1]) {
      return match[1];
    }
  }
  return '';
}

describe.skipIf(!HAS_DB)('Auth & Households integration (M3)', () => {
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

  it('creates household, previews/joins, looks up members, logs in/out, and reads/updates /me', async () => {
    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db });

    // Rejects trivial PIN
    const badPinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: {
        householdName: 'Test Pariwar',
        displayName: 'Amma',
        pin: '1234',
      },
    });
    expect(badPinRes.statusCode).toBe(400);
    expect(badPinRes.json().error.code).toBe('VALIDATION_ERROR');

    // Create household + owner
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: {
        householdName: 'Test Pariwar',
        displayName: 'Amma',
        pin: '4829',
        replyLanguage: 'hi-IN',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const createBody = createRes.json();
    const household = createBody.data.household;
    const amma = createBody.data.member;
    createdHouseholdIds.push(household.id);

    expect(household.inviteCode).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
    expect(amma.role).toBe('owner');
    expect(amma.hasPin).toBe(true);
    const setCookieHeader = createRes.headers['set-cookie'];
    const ownerCookie = extractCookieValue(setCookieHeader, 'gkm_session');
    expect(ownerCookie.length).toBeGreaterThan(20);
    expect(String(setCookieHeader)).toContain('HttpOnly');
    expect(String(setCookieHeader)).toContain('SameSite=Lax');
    expect(String(setCookieHeader)).toContain('Path=/api/v1');

    // Preview invite (case-insensitive)
    const previewRes = await app.inject({
      method: 'GET',
      url: `/api/v1/invites/${household.inviteCode.toLowerCase()}/preview`,
    });
    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.json().data).toEqual({
      householdName: 'Test Pariwar',
      inviteCode: household.inviteCode,
    });

    const badInviteRes = await app.inject({
      method: 'GET',
      url: '/api/v1/invites/ZZZZZZ/preview',
    });
    expect(badInviteRes.statusCode).toBe(422);
    expect(badInviteRes.json().error.code).toBe('INVITE_INVALID');

    // Join as admin without PIN -> 400
    const adminNoPinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      payload: {
        code: household.inviteCode,
        displayName: 'Appa',
        role: 'admin',
      },
    });
    expect(adminNoPinRes.statusCode).toBe(400);

    // Join as member without PIN -> 200
    const joinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      payload: {
        code: household.inviteCode.toLowerCase(),
        displayName: 'Ravi',
        role: 'member',
        replyLanguage: 'ta-IN',
      },
    });
    expect(joinRes.statusCode).toBe(200);
    const ravi = joinRes.json().data.member;
    const raviCookie = extractCookieValue(joinRes.headers['set-cookie'], 'gkm_session');
    expect(ravi.hasPin).toBe(false);
    expect(ravi.role).toBe('member');

    // Duplicate displayName (case-insensitive) -> 400
    const dupJoinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      payload: {
        code: household.inviteCode,
        displayName: 'amma',
        role: 'member',
      },
    });
    expect(dupJoinRes.statusCode).toBe(400);
    expect(dupJoinRes.json().error.code).toBe('VALIDATION_ERROR');

    // Lookup members
    const lookupRes = await app.inject({
      method: 'GET',
      url: `/api/v1/households/lookup?code=${household.inviteCode}`,
    });
    expect(lookupRes.statusCode).toBe(200);
    expect(lookupRes.json().data.members).toHaveLength(2);
    expect(lookupRes.json().data.members[0]).not.toHaveProperty('pinHash');

    // /me via cookie
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: `gkm_session=${ownerCookie}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().data.member.id).toBe(amma.id);
    expect(meRes.json().data.members).toHaveLength(2);

    // /me via Bearer token
    const meBearerRes = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${raviCookie}` },
    });
    expect(meBearerRes.statusCode).toBe(200);
    expect(meBearerRes.json().data.member.id).toBe(ravi.id);

    // PATCH /me
    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: { cookie: `gkm_session=${raviCookie}` },
      payload: { fontScale: 150, replyLanguage: 'en-IN' },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().data.fontScale).toBe(150);
    expect(patchRes.json().data.replyLanguage).toBe('en-IN');

    // PATCH /me duplicate name -> 400
    const patchDupRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: { cookie: `gkm_session=${raviCookie}` },
      payload: { displayName: 'AMMA' },
    });
    expect(patchDupRes.statusCode).toBe(400);

    // Login: wrong PIN -> 401, missing PIN -> 401, correct PIN -> 200, member without PIN -> 200
    const wrongPinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { householdId: household.id, memberId: amma.id, pin: '9999' },
    });
    expect(wrongPinRes.statusCode).toBe(401);
    expect(wrongPinRes.json().error.code).toBe('UNAUTHENTICATED');

    const missingPinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { householdId: household.id, memberId: amma.id },
    });
    expect(missingPinRes.statusCode).toBe(401);

    const loginOwnerRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { householdId: household.id, memberId: amma.id, pin: '4829' },
    });
    expect(loginOwnerRes.statusCode).toBe(200);

    const loginMemberRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { householdId: household.id, memberId: ravi.id },
    });
    expect(loginMemberRes.statusCode).toBe(200);

    // Logout -> 204 & clears cookie
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
    });
    expect(logoutRes.statusCode).toBe(204);
    expect(String(logoutRes.headers['set-cookie'])).toContain('gkm_session=;');

    await app.close();
  });

  it('enforces dual /auth/login rate limits (5/15m per memberId and 20/15m per IP) with Retry-After', async () => {
    let nowMs = new Date('2026-11-29T10:00:00Z').getTime();
    const clock: Clock = { now: () => new Date(nowMs) };
    const app = await buildApp({ env: makeTestEnv(), db: dbHandle.db, clock });

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: {
        householdName: 'Rate Limit Family',
        displayName: 'Owner',
        pin: '5931',
      },
    });
    const household = createRes.json().data.household;
    const owner = createRes.json().data.member;
    createdHouseholdIds.push(household.id);

    // 5 attempts per memberId across distinct IPs -> 6th returns 429 RATE_LIMITED + Retry-After
    for (let i = 0; i < 5; i += 1) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { 'x-forwarded-for': `10.0.0.${i + 1}` },
        payload: { householdId: household.id, memberId: owner.id, pin: '0000' },
      });
      expect(res.statusCode).toBe(401);
    }

    const memberBlockedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'x-forwarded-for': '10.0.0.99' },
      payload: { householdId: household.id, memberId: owner.id, pin: '5931' },
    });
    expect(memberBlockedRes.statusCode).toBe(429);
    expect(memberBlockedRes.json().error.code).toBe('RATE_LIMITED');
    expect(Number(memberBlockedRes.headers['retry-after'])).toBeGreaterThan(0);

    // Advance clock past 15 minutes -> memberId limit resets
    nowMs += 15 * 60 * 1000 + 1000;
    const afterWindowRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'x-forwarded-for': '10.0.1.1' },
      payload: { householdId: household.id, memberId: owner.id, pin: '5931' },
    });
    expect(afterWindowRes.statusCode).toBe(200);

    // 20 attempts per IP across distinct memberIds -> 21st returns 429 RATE_LIMITED
    for (let i = 0; i < 20; i += 1) {
      const suffix = String(i + 10).padStart(2, '0');
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { 'x-forwarded-for': '192.168.50.10' },
        payload: {
          householdId: household.id,
          memberId: `90000000-0000-4000-8000-0000000000${suffix}`,
        },
      });
      expect(res.statusCode).toBe(404);
    }

    const ipBlockedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'x-forwarded-for': '192.168.50.10' },
      payload: {
        householdId: household.id,
        memberId: '90000000-0000-4000-8000-000000000099',
      },
    });
    expect(ipBlockedRes.statusCode).toBe(429);
    expect(ipBlockedRes.json().error.code).toBe('RATE_LIMITED');
    expect(Number(ipBlockedRes.headers['retry-after'])).toBeGreaterThan(0);

    await app.close();
  });
});
