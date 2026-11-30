import type { ErrorCode } from "./errors";

function normalizeApiBase(raw: string | undefined): string {
  const trimmed = (raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "/api/v1";
  return trimmed.endsWith("/api/v1") ? trimmed : `${trimmed}/api/v1`;
}

export const API_BASE = normalizeApiBase(import.meta.env.VITE_API_BASE_URL);
const IS_CROSS_ORIGIN_API = /^https?:\/\//i.test(API_BASE);
const SESSION_TOKEN_KEY = "gkm-session-token";

export function getAuthToken(): string | null {
  if (!IS_CROSS_ORIGIN_API) return null;
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  if (!IS_CROSS_ORIGIN_API) return;
  try {
    if (token) {
      localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export interface ApiSuccess<T> {
  data: T;
  meta?: {
    nextCursor?: string | null;
    requestId: string;
  };
}

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
    requestId: string;
  };
}

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;
  readonly retryAfterSec?: number;

  constructor(code: ErrorCode, message: string, status: number, details?: unknown, retryAfterSec?: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
    this.retryAfterSec = retryAfterSec;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  timeoutMs?: number;
  onUnauthorized?: () => void;
  skipUnauthorizedHandler?: boolean;
}

const inflightGets = new Map<string, Promise<unknown>>();

async function requestEnvelope<T>(path: string, options: RequestOptions = {}): Promise<ApiSuccess<T>> {
  const { body, timeoutMs = 15000, headers, onUnauthorized, skipUnauthorizedHandler, ...rest } = options;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const token = getAuthToken();
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const finalHeaders: Record<string, string> = {
    "Accept-Language": "en",
    "X-Client-Timezone": Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(isFormData || body === undefined ? {} : { "Content-Type": "application/json" }),
    ...(headers as Record<string, string> | undefined),
  };

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      credentials: "include",
      headers: finalHeaders,
      body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const contentType = response.headers.get("content-type") || "";
    const json =
      response.status !== 204 && contentType.includes("application/json")
        ? await response.json()
        : null;

    if (response.status === 401) {
      if (!skipUnauthorizedHandler) {
        setAuthToken(null);
        (onUnauthorized ?? unauthorizedHandler)?.();
      }
      const errBody = json as ApiErrorBody | null;
      throw new ApiError(
        "UNAUTHENTICATED",
        errBody?.error?.message || "Session expired",
        401,
        errBody?.error?.details,
      );
    }

    if (!response.ok) {
      const errBody = json as ApiErrorBody | null;
      const retryAfterHeader = response.headers.get("Retry-After");
      const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : undefined;
      throw new ApiError(
        errBody?.error?.code || (response.status === 429 ? "RATE_LIMITED" : "UNKNOWN"),
        errBody?.error?.message || `Request failed with status ${response.status}`,
        response.status,
        errBody?.error?.details,
        Number.isFinite(retryAfterSec) ? retryAfterSec : undefined,
      );
    }

    if (response.status === 204 || json === null) {
      return { data: undefined as T };
    }

    if (typeof json === "object" && json !== null && "data" in json) {
      return json as ApiSuccess<T>;
    }
    return { data: json as T };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("TIMEOUT", "Request timed out", 408);
    }
    throw new ApiError("NETWORK_ERROR", "Unable to reach server", 0);
  } finally {
    window.clearTimeout(timer);
  }
}

function getDeduplicatedEnvelope<T>(path: string, options?: RequestOptions): Promise<ApiSuccess<T>> {
  const key = `${getAuthToken() ?? "cookie"}:${path}`;
  const existing = inflightGets.get(key) as Promise<ApiSuccess<T>> | undefined;
  if (existing) {
    return existing;
  }
  const req = requestEnvelope<T>(path, { ...options, method: "GET" }).finally(() => {
    inflightGets.delete(key);
  });
  inflightGets.set(key, req);
  return req;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) =>
    getDeduplicatedEnvelope<T>(path, options).then((env) => env.data),
  getEnvelope: <T>(path: string, options?: RequestOptions) =>
    getDeduplicatedEnvelope<T>(path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    requestEnvelope<T>(path, { ...options, method: "POST", body }).then((env) => env.data),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    requestEnvelope<T>(path, { ...options, method: "PATCH", body }).then((env) => env.data),
  delete: <T>(path: string, options?: RequestOptions) =>
    requestEnvelope<T>(path, { ...options, method: "DELETE" }).then((env) => env.data),
};
