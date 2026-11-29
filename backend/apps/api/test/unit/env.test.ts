import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env.js';

const baseValidEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  PUBLIC_API_URL: 'http://localhost:8080',
  WEB_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/gkm',
  JWT_SECRET: 'a'.repeat(64),
  TTS_URL_SIGNING_SECRET: 'b'.repeat(32),
  SARVAM_API_KEY: 'sk_test_sarvam',
  GROQ_API_KEY: 'gsk_test_groq',
  USE_FAKE_PROVIDERS: 'false',
};

describe('parseEnv', () => {
  it('applies defaults and parses USE_FAKE_PROVIDERS="false" as boolean false', () => {
    const env = parseEnv(baseValidEnv);
    expect(env.PORT).toBe(8080);
    expect(env.USE_FAKE_PROVIDERS).toBe(false);
    expect(env.SARVAM_STT_MODEL).toBe('saaras:v4');
    expect(env.SARVAM_TTS_MODEL).toBe('bulbul:v3');
    expect(env.SARVAM_TTS_PACE).toBe(0.92);
    expect(env.GROQ_LLM_MODEL).toBe('openai/gpt-oss-120b');
    expect(env.DEFAULT_TIMEZONE).toBe('Asia/Kolkata');
  });

  it('requires SARVAM_API_KEY and GROQ_API_KEY when USE_FAKE_PROVIDERS is false', () => {
    expect(() =>
      parseEnv({
        ...baseValidEnv,
        SARVAM_API_KEY: '',
        GROQ_API_KEY: '',
        USE_FAKE_PROVIDERS: 'false',
      }),
    ).toThrow(/SARVAM_API_KEY/);
  });

  it('allows missing provider keys when USE_FAKE_PROVIDERS is true', () => {
    const env = parseEnv({
      ...baseValidEnv,
      SARVAM_API_KEY: '',
      GROQ_API_KEY: '',
      USE_FAKE_PROVIDERS: 'true',
    });
    expect(env.USE_FAKE_PROVIDERS).toBe(true);
    expect(env.SARVAM_API_KEY).toBeUndefined();
    expect(env.GROQ_API_KEY).toBeUndefined();
  });

  it('rejects weak JWT_SECRET, weak TTS_URL_SIGNING_SECRET, invalid URLs, and bad timezone', () => {
    expect(() =>
      parseEnv({ ...baseValidEnv, JWT_SECRET: 'short' }),
    ).toThrow(/JWT_SECRET/);

    expect(() =>
      parseEnv({ ...baseValidEnv, JWT_SECRET: ' '.repeat(64) }),
    ).toThrow(/JWT_SECRET/);

    expect(() =>
      parseEnv({ ...baseValidEnv, TTS_URL_SIGNING_SECRET: 'short' }),
    ).toThrow(/TTS_URL_SIGNING_SECRET/);

    expect(() =>
      parseEnv({ ...baseValidEnv, TTS_URL_SIGNING_SECRET: ' '.repeat(32) }),
    ).toThrow(/TTS_URL_SIGNING_SECRET/);

    expect(() =>
      parseEnv({ ...baseValidEnv, PUBLIC_API_URL: 'not-a-url' }),
    ).toThrow();

    expect(() =>
      parseEnv({ ...baseValidEnv, DATABASE_URL: 'mysql://localhost/db' }),
    ).toThrow(/PostgreSQL/);

    expect(() =>
      parseEnv({ ...baseValidEnv, DEFAULT_TIMEZONE: 'Mars/Olympus_Mons' }),
    ).toThrow(/timezone/i);
  });
});
