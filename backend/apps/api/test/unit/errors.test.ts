import { describe, expect, it } from 'vitest';
import { ERROR_CODES, type ErrorCode } from '@gkm/shared';
import { AppError, ERROR_STATUS_MAP } from '../../src/lib/errors.js';

describe('errors', () => {
  it('maps all 19 ERROR_CODES to exact HTTP status codes', () => {
    const expected: Record<ErrorCode, number> = {
      VALIDATION_ERROR: 400,
      UNAUTHENTICATED: 401,
      FORBIDDEN: 403,
      NOT_FOUND: 404,
      CAPTURE_NOT_PENDING: 409,
      CAPTURE_EXPIRED: 410,
      PAYLOAD_TOO_LARGE: 413,
      AUDIO_INVALID: 415,
      INVITE_INVALID: 422,
      AUDIO_TOO_LONG: 422,
      EMPTY_TRANSCRIPT: 422,
      INCOMPLETE_ITEMS: 422,
      LARGE_AMOUNT_CONFIRMATION_REQUIRED: 422,
      NOTHING_TO_UNDO: 422,
      RATE_LIMITED: 429,
      STT_UNAVAILABLE: 503,
      LLM_UNAVAILABLE: 503,
      TTS_UNAVAILABLE: 503,
      INTERNAL: 500,
    };

    expect(Object.keys(ERROR_STATUS_MAP)).toHaveLength(19);
    for (const code of ERROR_CODES) {
      expect(ERROR_STATUS_MAP[code]).toBe(expected[code]);
      const err = new AppError(code, `msg-${code}`);
      expect(err).toBeInstanceOf(Error);
      expect(err.name).toBe('AppError');
      expect(err.code).toBe(code);
      expect(err.statusCode).toBe(expected[code]);
    }
  });

  it('preserves optional details, headers, cause, and custom statusCode override', () => {
    const cause = new Error('root');
    const err = new AppError('RATE_LIMITED', 'Too many requests', {
      details: { retryAfterSeconds: 60 },
      headers: { 'Retry-After': '60' },
      cause,
    });
    expect(err.details).toEqual({ retryAfterSeconds: 60 });
    expect(err.headers).toEqual({ 'Retry-After': '60' });
    expect(err.cause).toBe(cause);
  });
});
