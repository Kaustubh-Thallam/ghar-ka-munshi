import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CreateHouseholdSchema, MAX_AUDIO_BYTES } from '@gkm/shared';
import { SignJWT } from 'jose';
import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildApp } from '../../src/app.js';
import { parseEnv, type Env } from '../../src/config/env.js';
import { AppError } from '../../src/lib/errors.js';
import { createAppEventBus } from '../../src/lib/events.js';
import {
  requireAdminOrOwner,
  requireAuth,
  requireWriteAccess,
  signSessionToken,
  verifySessionToken,
} from '../../src/plugins/auth.js';

function makeTestEnv(overrides: Partial<NodeJS.ProcessEnv> = {}): Env {
  return parseEnv({
    NODE_ENV: 'test',
    PORT: '8080',
    PUBLIC_API_URL: 'http://localhost:8080',
    WEB_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/gkm_test',
    JWT_SECRET: 'a'.repeat(64),
    TTS_URL_SIGNING_SECRET: 'b'.repeat(32),
    DEFAULT_TIMEZONE: 'Asia/Kolkata',
    USE_FAKE_PROVIDERS: 'true',
    ...overrides,
  });
}

const MEMBER_ID = '20000000-0000-4000-8000-000000000001';
const HOUSEHOLD_ID = '10000000-0000-4000-8000-000000000001';

describe('Fastify core shell, plugins, health & auth', () => {
  const tempWebDistDir = path.join(import.meta.dirname, '.tmp-web-dist');

  afterAll(() => {
    rmSync(tempWebDistDir, { recursive: true, force: true });
  });

  it('serves /api/v1/healthz and /api/v1/readyz with security headers', async () => {
    const app = await buildApp({
      env: makeTestEnv(),
      checkDbReady: async () => {},
    });

    const healthRes = await app.inject({ method: 'GET', url: '/api/v1/healthz' });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.json()).toEqual({
      data: { status: 'ok' },
      meta: { requestId: expect.any(String) },
    });

    const readyRes = await app.inject({ method: 'GET', url: '/api/v1/readyz' });
    expect(readyRes.statusCode).toBe(200);
    expect(readyRes.json()).toEqual({
      data: { status: 'ready', db: 'ok' },
      meta: { requestId: expect.any(String) },
    });

    await app.close();
  });

  it('returns 503 INTERNAL from /api/v1/readyz when database check fails', async () => {
    const app = await buildApp({
      env: makeTestEnv(),
      checkDbReady: async () => {
        throw new Error('Connection refused');
      },
    });

    const res = await app.inject({ method: 'GET', url: '/api/v1/readyz' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({
      error: {
        code: 'INTERNAL',
        message: 'Database unavailable',
        requestId: expect.any(String),
      },
    });

    await app.close();
  });

  it('validates @gkm/shared Zod v3 schemas cleanly via fastify-type-provider-zod', async () => {
    const app = await buildApp({ env: makeTestEnv() });
    app.post(
      '/api/v1/test-zod',
      { schema: { body: CreateHouseholdSchema } },
      async (req) => ({ data: req.body }),
    );
    await app.ready();

    const okRes = await app.inject({
      method: 'POST',
      url: '/api/v1/test-zod',
      payload: {
        householdName: 'Sharma Family',
        displayName: 'Amma',
        pin: '4829',
      },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json().data.householdName).toBe('Sharma Family');

    const badRes = await app.inject({
      method: 'POST',
      url: '/api/v1/test-zod',
      payload: {
        householdName: '',
        displayName: 'Amma',
        pin: '1234',
      },
    });
    expect(badRes.statusCode).toBe(400);
    const badBody = badRes.json();
    expect(badBody.error.code).toBe('VALIDATION_ERROR');
    expect(badBody.error.requestId).toEqual(expect.any(String));
    expect(Array.isArray(badBody.error.details.issues)).toBe(true);

    await app.close();
  });

  it('normalizes AppError, ZodError, malformed JSON, multipart 413, rate-limit 429, and 500 without leaking internals', async () => {
    const app = await buildApp({ env: makeTestEnv() });

    app.get('/api/v1/err-app', async () => {
      throw new AppError('INVITE_INVALID', 'Invalid invite code', {
        details: { code: 'BAD000' },
      });
    });

    app.get('/api/v1/err-zod', async () => {
      z.object({ count: z.number() }).parse({ count: 'nope' });
      return { ok: true };
    });

    app.get('/api/v1/err-unknown', async () => {
      throw new Error('SECRET_DB_PASSWORD_LEAK');
    });

    app.post('/api/v1/upload-limit', async (request) => {
      const part = await request.file();
      if (part) {
        await part.toBuffer();
      }
      return { ok: true };
    });

    app.get(
      '/api/v1/limited',
      {
        config: {
          rateLimit: {
            max: 1,
            timeWindow: '1 minute',
          },
        },
      },
      async () => ({ data: { ok: true } }),
    );

    const appErrRes = await app.inject({ method: 'GET', url: '/api/v1/err-app' });
    expect(appErrRes.statusCode).toBe(422);
    expect(appErrRes.json()).toEqual({
      error: {
        code: 'INVITE_INVALID',
        message: 'Invalid invite code',
        details: { code: 'BAD000' },
        requestId: expect.any(String),
      },
    });

    const zodErrRes = await app.inject({ method: 'GET', url: '/api/v1/err-zod' });
    expect(zodErrRes.statusCode).toBe(400);
    expect(zodErrRes.json().error.code).toBe('VALIDATION_ERROR');

    const badJsonRes = await app.inject({
      method: 'POST',
      url: '/api/v1/healthz',
      headers: { 'content-type': 'application/json' },
      payload: '{bad json',
    });
    expect(badJsonRes.statusCode).toBe(400);
    expect(badJsonRes.json().error.code).toBe('VALIDATION_ERROR');

    const unknownRes = await app.inject({ method: 'GET', url: '/api/v1/err-unknown' });
    expect(unknownRes.statusCode).toBe(500);
    expect(unknownRes.body).not.toContain('SECRET_DB_PASSWORD_LEAK');
    expect(unknownRes.json()).toEqual({
      error: {
        code: 'INTERNAL',
        message: 'Internal server error',
        requestId: expect.any(String),
      },
    });

    const boundary = '----gkmtestboundary';
    const bigPayload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="big.webm"\r\nContent-Type: audio/webm\r\n\r\n`,
      ),
      Buffer.alloc(MAX_AUDIO_BYTES + 1024, 0x61),
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const bigRes = await app.inject({
      method: 'POST',
      url: '/api/v1/upload-limit',
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: bigPayload,
    });
    expect(bigRes.statusCode).toBe(413);
    expect(bigRes.json().error.code).toBe('PAYLOAD_TOO_LARGE');

    const firstLimitRes = await app.inject({ method: 'GET', url: '/api/v1/limited' });
    expect(firstLimitRes.statusCode).toBe(200);
    const secondLimitRes = await app.inject({ method: 'GET', url: '/api/v1/limited' });
    expect(secondLimitRes.statusCode).toBe(429);
    expect(secondLimitRes.headers['retry-after']).toBeDefined();
    expect(secondLimitRes.json().error.code).toBe('RATE_LIMITED');

    await app.close();
  });

  it('always returns JSON 404 for /api/* and conditionally serves SPA static when webDistDir exists', async () => {
    const noStaticApp = await buildApp({
      env: makeTestEnv(),
      webDistDir: path.join(import.meta.dirname, '.non-existent-web-dist'),
    });
    const apiMissing = await noStaticApp.inject({
      method: 'GET',
      url: '/api/v1/missing',
    });
    expect(apiMissing.statusCode).toBe(404);
    expect(apiMissing.json()).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
        requestId: expect.any(String),
      },
    });
    const spaMissing = await noStaticApp.inject({ method: 'GET', url: '/welcome' });
    expect(spaMissing.statusCode).toBe(404);
    expect(spaMissing.json().error.code).toBe('NOT_FOUND');
    await noStaticApp.close();

    mkdirSync(tempWebDistDir, { recursive: true });
    writeFileSync(
      path.join(tempWebDistDir, 'index.html'),
      '<!doctype html><html><body>Ghar Ka Munshi</body></html>',
      'utf8',
    );

    const staticApp = await buildApp({
      env: makeTestEnv(),
      webDistDir: tempWebDistDir,
    });

    const rootRes = await staticApp.inject({ method: 'GET', url: '/' });
    expect(rootRes.statusCode).toBe(200);
    expect(rootRes.body).toContain('Ghar Ka Munshi');

    const spaFallbackRes = await staticApp.inject({ method: 'GET', url: '/welcome' });
    expect(spaFallbackRes.statusCode).toBe(200);
    expect(spaFallbackRes.body).toContain('Ghar Ka Munshi');

    const api404Get = await staticApp.inject({ method: 'GET', url: '/api/v1/missing' });
    expect(api404Get.statusCode).toBe(404);
    expect(api404Get.json().error.code).toBe('NOT_FOUND');

    const api404Post = await staticApp.inject({
      method: 'POST',
      url: '/api/v1/missing',
    });
    expect(api404Post.statusCode).toBe(404);
    expect(api404Post.json().error.code).toBe('NOT_FOUND');

    await staticApp.close();
  });

  it('authenticates gkm_session cookie & Bearer token, enforces fail-closed active member & roles, and sets secure cookie in prod', async () => {
    const env = makeTestEnv();
    let activeRole: 'owner' | 'member' | 'viewer' | null = 'member';

    const app = await buildApp({
      env,
      verifyActiveMember: async (memberId, householdId) => {
        if (!activeRole || memberId !== MEMBER_ID || householdId !== HOUSEHOLD_ID) {
          return null;
        }
        return { memberId, householdId, role: activeRole };
      },
    });

    app.get('/api/v1/protected', { preHandler: [requireAuth] }, async (req) => ({
      data: req.ctx,
    }));
    app.get(
      '/api/v1/write-only',
      { preHandler: [requireWriteAccess] },
      async (req) => ({ data: req.ctx }),
    );
    app.get(
      '/api/v1/admin-only',
      { preHandler: [requireAdminOrOwner] },
      async (req) => ({ data: req.ctx }),
    );
    app.post('/api/v1/test-cookie', async (_req, reply) => {
      const token = await app.auth.signToken({
        memberId: MEMBER_ID,
        householdId: HOUSEHOLD_ID,
        role: 'owner',
      });
      app.auth.setSessionCookie(reply, token);
      return { data: { ok: true } };
    });
    app.post('/api/v1/test-logout', async (_req, reply) => {
      app.auth.clearSessionCookie(reply);
      return reply.code(204).send();
    });

    const token = await signSessionToken(env.JWT_SECRET, {
      memberId: MEMBER_ID,
      householdId: HOUSEHOLD_ID,
      role: 'member',
    });

    // Missing auth -> 401
    const noAuth = await app.inject({ method: 'GET', url: '/api/v1/protected' });
    expect(noAuth.statusCode).toBe(401);
    expect(noAuth.json().error.code).toBe('UNAUTHENTICATED');

    // Invalid JWT -> 401
    const badAuth = await app.inject({
      method: 'GET',
      url: '/api/v1/protected',
      headers: { authorization: 'Bearer invalid.jwt.token' },
    });
    expect(badAuth.statusCode).toBe(401);

    // Non-UUID claims rejected -> null
    const badClaimsJwt = await new SignJWT({ hid: 'not-uuid', role: 'owner' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('also-not-uuid')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(env.JWT_SECRET));
    await expect(verifySessionToken(env.JWT_SECRET, badClaimsJwt)).resolves.toBeNull();

    // Bearer auth -> 200
    const bearerOk = await app.inject({
      method: 'GET',
      url: '/api/v1/protected',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(bearerOk.statusCode).toBe(200);
    expect(bearerOk.json().data).toEqual({
      memberId: MEMBER_ID,
      householdId: HOUSEHOLD_ID,
      role: 'member',
    });

    // Cookie auth -> 200
    const cookieOk = await app.inject({
      method: 'GET',
      url: '/api/v1/protected',
      cookies: { gkm_session: token },
    });
    expect(cookieOk.statusCode).toBe(200);

    // Member cannot access admin-only -> 403 FORBIDDEN
    const memberAdmin = await app.inject({
      method: 'GET',
      url: '/api/v1/admin-only',
      cookies: { gkm_session: token },
    });
    expect(memberAdmin.statusCode).toBe(403);
    expect(memberAdmin.json().error.code).toBe('FORBIDDEN');

    // Viewer cannot access write-only -> 403 FORBIDDEN
    activeRole = 'viewer';
    const viewerWrite = await app.inject({
      method: 'GET',
      url: '/api/v1/write-only',
      cookies: { gkm_session: token },
    });
    expect(viewerWrite.statusCode).toBe(403);

    // Owner can access admin-only -> 200
    activeRole = 'owner';
    const ownerAdmin = await app.inject({
      method: 'GET',
      url: '/api/v1/admin-only',
      cookies: { gkm_session: token },
    });
    expect(ownerAdmin.statusCode).toBe(200);

    // Soft-deleted member (verifier returns null) -> 401
    activeRole = null;
    const deletedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/protected',
      cookies: { gkm_session: token },
    });
    expect(deletedRes.statusCode).toBe(401);

    // Cookie attributes in test (non-production)
    const loginCookieRes = await app.inject({
      method: 'POST',
      url: '/api/v1/test-cookie',
    });
    const setCookieHeader = String(loginCookieRes.headers['set-cookie']);
    expect(setCookieHeader).toContain('gkm_session=');
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');
    expect(setCookieHeader).toContain('Path=/api/v1');
    expect(setCookieHeader).toContain('Max-Age=604800');
    expect(setCookieHeader).not.toContain('Secure');

    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/test-logout',
    });
    expect(logoutRes.statusCode).toBe(204);
    expect(String(logoutRes.headers['set-cookie'])).toContain('gkm_session=;');

    await app.close();

    // Production cookie must include Secure
    const prodApp = await buildApp({
      env: makeTestEnv({ NODE_ENV: 'production' }),
      logger: false,
    });
    prodApp.post('/api/v1/prod-cookie', async (_req, reply) => {
      prodApp.auth.setSessionCookie(reply, 'tok');
      return { ok: true };
    });
    const prodRes = await prodApp.inject({ method: 'POST', url: '/api/v1/prod-cookie' });
    expect(String(prodRes.headers['set-cookie'])).toContain('Secure');
    await prodApp.close();
  });

  it('responds to CORS preflight and delivers AppEventBus events', async () => {
    const bus = createAppEventBus();
    const received: string[] = [];
    const unsubscribe = bus.on('entries:mutated', ({ householdId }) => {
      received.push(householdId);
    });
    bus.emit('entries:mutated', { householdId: HOUSEHOLD_ID });
    unsubscribe();
    bus.emit('entries:mutated', { householdId: 'other' });
    expect(received).toEqual([HOUSEHOLD_ID]);

    const app = await buildApp({ env: makeTestEnv() });
    const preflight = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/healthz',
      headers: {
        origin: 'http://localhost:5173',
        'access-control-request-method': 'GET',
      },
    });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(preflight.headers['access-control-allow-credentials']).toBe('true');

    const patchPreflight = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/auth/me',
      headers: {
        origin: 'http://localhost:5173',
        'access-control-request-method': 'PATCH',
      },
    });
    expect(patchPreflight.statusCode).toBe(204);
    expect(String(patchPreflight.headers['access-control-allow-methods'])).toContain('PATCH');
    expect(String(patchPreflight.headers['access-control-allow-methods'])).toContain('DELETE');
    await app.close();
  });
});
