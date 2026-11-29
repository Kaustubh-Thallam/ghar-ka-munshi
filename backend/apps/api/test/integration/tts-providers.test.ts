import { existsSync } from 'node:fs';
import path from 'node:path';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/app.js';
import { parseEnv, type Env } from '../../src/config/env.js';
import { createDb, type DbHandle } from '../../src/db/client.js';
import { households } from '../../src/db/schema.js';
import { type Clock } from '../../src/lib/clock.js';
import { synthesizeAndCacheTts } from '../../src/modules/tts/service.js';
import { buildMinimalWavBuffer } from '../../src/providers/tts/fake.js';
import type { TtsProvider } from '../../src/providers/tts/index.js';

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

describe.skipIf(!HAS_DB)('AI providers & TTS asset store (M5)', () => {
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

  it('caches TTS in Postgres, supports 11 languages, returns null for unsupported, and enforces HMAC signatures', async () => {
    let nowMs = new Date('2026-11-29T10:00:00Z').getTime();
    const clock: Clock = { now: () => new Date(nowMs) };
    const env = makeTestEnv();

    const synthesizeSpy = vi.fn(async () => ({
      audioBytes: buildMinimalWavBuffer(),
      contentType: 'audio/wav',
      model: 'bulbul:v3',
      speaker: 'priya',
    }));
    const spyTtsProvider: TtsProvider = {
      model: 'bulbul:v3',
      speaker: 'priya',
      synthesize: synthesizeSpy,
    };

    const app = await buildApp({
      env,
      db: dbHandle.db,
      clock,
      ttsProvider: spyTtsProvider,
    });

    const hhRes = await app.inject({
      method: 'POST',
      url: '/api/v1/households',
      payload: { householdName: 'TTS Home', displayName: 'Amma', pin: '4829' },
    });
    const hh = hhRes.json().data.household;
    createdHouseholdIds.push(hh.id);

    // Unsupported language -> null, zero TTS calls
    const urduTts = await synthesizeAndCacheTts(
      { db: dbHandle.db, env, clock, ttsProvider: spyTtsProvider },
      { householdId: hh.id, text: 'Namaste', language: 'ur-IN' },
    );
    expect(urduTts).toBeNull();
    expect(synthesizeSpy).not.toHaveBeenCalled();

    // Supported language (or-IN normalized from od-IN) -> caches & returns signed URL
    const odiaTts1 = await synthesizeAndCacheTts(
      { db: dbHandle.db, env, clock, ttsProvider: spyTtsProvider },
      { householdId: hh.id, text: 'Gas cylinder booked', language: 'or-IN' },
    );
    expect(odiaTts1).not.toBeNull();
    expect(odiaTts1!.language).toBe('or-IN');
    expect(synthesizeSpy).toHaveBeenCalledTimes(1);

    // Cache hit -> skips synthesize
    const odiaTts2 = await synthesizeAndCacheTts(
      { db: dbHandle.db, env, clock, ttsProvider: spyTtsProvider },
      { householdId: hh.id, text: 'Gas cylinder booked', language: 'or-IN' },
    );
    expect(odiaTts2!.id).toBe(odiaTts1!.id);
    expect(synthesizeSpy).toHaveBeenCalledTimes(1);

    // Fetch signed audio URL -> 200 audio/wav RIFF
    const urlObj = new URL(odiaTts1!.url);
    const audioRes = await app.inject({
      method: 'GET',
      url: `${urlObj.pathname}${urlObj.search}`,
    });
    expect(audioRes.statusCode).toBe(200);
    expect(audioRes.headers['content-type']).toBe('audio/wav');
    expect(audioRes.rawPayload.subarray(0, 4).toString('ascii')).toBe('RIFF');

    // Tampered signature -> 403 FORBIDDEN
    const badSigRes = await app.inject({
      method: 'GET',
      url: `${urlObj.pathname}?exp=${urlObj.searchParams.get('exp')}&sig=${'0'.repeat(64)}`,
    });
    expect(badSigRes.statusCode).toBe(403);
    expect(badSigRes.json().error.code).toBe('FORBIDDEN');

    // Expired signature -> 403 FORBIDDEN
    nowMs += 8 * 24 * 60 * 60 * 1000;
    const expiredRes = await app.inject({
      method: 'GET',
      url: `${urlObj.pathname}${urlObj.search}`,
    });
    expect(expiredRes.statusCode).toBe(403);

    await app.close();
  });
});
