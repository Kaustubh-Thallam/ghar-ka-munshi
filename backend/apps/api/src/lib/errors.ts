import type { ErrorCode } from '@gkm/shared';

export const ERROR_STATUS_MAP: Record<ErrorCode, number> = {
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

export interface AppErrorOptions {
  details?: unknown;
  statusCode?: number;
  headers?: Record<string, string>;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details?: unknown;
  readonly headers?: Record<string, string>;

  constructor(code: ErrorCode, message: string, opts?: AppErrorOptions) {
    super(message, { cause: opts?.cause });
    this.name = 'AppError';
    this.code = code;
    this.statusCode = opts?.statusCode ?? ERROR_STATUS_MAP[code];
    this.details = opts?.details;
    this.headers = opts?.headers;
  }
}
