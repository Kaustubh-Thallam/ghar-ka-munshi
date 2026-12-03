import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const isPostgresUrl = (value: string): boolean =>
  value.startsWith('postgres://') || value.startsWith('postgresql://');

const isValidTimeZone = (tz: string): boolean => {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const EnvObjectSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(65535).default(8080),
    ),
    PUBLIC_API_URL: z.string().url(),
    WEB_ORIGIN: z.string().url(),
    DATABASE_URL: z
      .string()
      .min(1)
      .refine(isPostgresUrl, 'Must be a PostgreSQL connection URL'),
    DIRECT_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .min(1)
        .refine(isPostgresUrl, 'Must be a PostgreSQL connection URL')
        .optional(),
    ),
    JWT_SECRET: z
      .string()
      .refine((v) => v.trim().length >= 64, 'JWT_SECRET must be at least 64 characters'),
    TTS_URL_SIGNING_SECRET: z
      .string()
      .refine(
        (v) => v.trim().length >= 32,
        'TTS_URL_SIGNING_SECRET must be at least 32 characters',
      ),
    SARVAM_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    SARVAM_BASE_URL: z.preprocess(
      emptyToUndefined,
      z.string().url().default('https://api.sarvam.ai'),
    ),
    SARVAM_STT_MODEL: z.preprocess(
      emptyToUndefined,
      z.string().min(1).default('saaras:v4'),
    ),
    SARVAM_STT_MODE: z.preprocess(
      emptyToUndefined,
      z.string().min(1).default('codemix'),
    ),
    SARVAM_TTS_MODEL: z.preprocess(
      emptyToUndefined,
      z.string().min(1).default('bulbul:v3'),
    ),
    SARVAM_TTS_SPEAKER: z.preprocess(
      emptyToUndefined,
      z.string().min(1).default('priya'),
    ),
    SARVAM_TTS_PACE: z.preprocess(
      emptyToUndefined,
      z.coerce.number().min(0.5).max(2.0).default(0.92),
    ),
    GROQ_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    GROQ_LLM_MODEL: z.preprocess(
      emptyToUndefined,
      z.string().min(1).default('openai/gpt-oss-120b'),
    ),
    DEFAULT_TIMEZONE: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .min(1)
        .default('Asia/Kolkata')
        .refine(isValidTimeZone, 'Invalid IANA timezone'),
    ),
    USE_FAKE_PROVIDERS: z.preprocess(
      emptyToUndefined,
      z
        .enum(['true', 'false'])
        .default('false')
        .transform((value) => value === 'true'),
    ),
});

export const EnvSchema = EnvObjectSchema.superRefine((data, ctx) => {
  if (!data.USE_FAKE_PROVIDERS) {
    if (!data.SARVAM_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SARVAM_API_KEY'],
        message: 'SARVAM_API_KEY is required when USE_FAKE_PROVIDERS is false',
      });
    }
    if (!data.GROQ_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['GROQ_API_KEY'],
        message: 'GROQ_API_KEY is required when USE_FAKE_PROVIDERS is false',
      });
    }
  }
});

const ServerEnvSchema = EnvObjectSchema.extend({
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(['development', 'test', 'production']).default('development'),
  ),
  PUBLIC_API_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  WEB_ORIGIN: z.preprocess(emptyToUndefined, z.string().url().optional()),
  DATABASE_URL: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .min(1)
      .refine(isPostgresUrl, 'Must be a PostgreSQL connection URL')
      .optional(),
  ),
  JWT_SECRET: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .refine((v) => v.trim().length >= 64, 'JWT_SECRET must be at least 64 characters')
      .optional(),
  ),
  TTS_URL_SIGNING_SECRET: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .refine(
        (v) => v.trim().length >= 32,
        'TTS_URL_SIGNING_SECRET must be at least 32 characters',
      )
      .optional(),
  ),
});

export type Env = z.infer<typeof EnvSchema>;
export type ServerEnv = Omit<Env, 'DATABASE_URL'> & { DATABASE_URL?: string };

export function parseEnv(raw: NodeJS.ProcessEnv = process.env): Env {
  return EnvSchema.parse(raw);
}

/** Parses process env with safe defaults so the server boots without .env or AI keys. */
export function parseServerEnv(raw: NodeJS.ProcessEnv = process.env): ServerEnv {
  const parsed = ServerEnvSchema.parse(raw);
  const defaultOrigin = `http://localhost:${parsed.PORT}`;
  return {
    ...parsed,
    PUBLIC_API_URL:
      parsed.PUBLIC_API_URL ??
      (process.env.RENDER_EXTERNAL_URL?.trim() || defaultOrigin),
    WEB_ORIGIN: parsed.WEB_ORIGIN ?? defaultOrigin,
    JWT_SECRET: parsed.JWT_SECRET ?? randomBytes(48).toString('hex'),
    TTS_URL_SIGNING_SECRET:
      parsed.TTS_URL_SIGNING_SECRET ?? randomBytes(24).toString('hex'),
  };
}
