import type { ApiErrorBody, ApiErrorCode } from './contract';

/**
 * Everything thrown by the API layer is one of these, including transport
 * failures — screens should never have to tell a `TypeError: Network request
 * failed` apart from a 500.
 */
export class ApiError extends Error {
  readonly code: ApiErrorCode | 'NETWORK' | 'TIMEOUT' | 'ABORTED' | 'PARSE';
  readonly status: number;
  readonly details?: Record<string, string>;
  readonly requestId?: string;
  readonly retryAfter?: number;

  constructor(init: {
    code: ApiError['code'];
    message: string;
    status?: number;
    details?: Record<string, string>;
    requestId?: string;
    retryAfter?: number;
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.code = init.code;
    this.status = init.status ?? 0;
    this.details = init.details;
    this.requestId = init.requestId;
    this.retryAfter = init.retryAfter;
  }

  /** The device could not reach the server at all. */
  get isOffline(): boolean {
    return this.code === 'NETWORK' || this.code === 'TIMEOUT';
  }

  /** Worth retrying unchanged — the request itself was not the problem. */
  get isTransient(): boolean {
    return (
      this.isOffline ||
      this.code === 'INTERNAL' ||
      this.code === 'SERVICE_UNAVAILABLE' ||
      this.code === 'RATE_LIMITED'
    );
  }

  /** The access token is gone or stale; the session must be re-established. */
  get isAuthFailure(): boolean {
    return this.code === 'UNAUTHORIZED' || this.code === 'TOKEN_EXPIRED';
  }

  static fromBody(status: number, body: unknown): ApiError {
    const parsed = body as Partial<ApiErrorBody>;
    if (parsed?.error?.code) {
      return new ApiError({
        code: parsed.error.code,
        message: parsed.error.message || 'Request failed',
        status,
        details: parsed.error.details,
        requestId: parsed.error.requestId,
        retryAfter: parsed.error.retryAfter,
      });
    }
    return new ApiError({
      code: status >= 500 ? 'INTERNAL' : 'BAD_REQUEST',
      message: `Request failed with status ${status}`,
      status,
    });
  }
}

/**
 * i18n key for an error code, so screens can render a branded, translated
 * message instead of whatever the server happened to say. Falls back to the
 * generic key, which every code is allowed to land on.
 */
export function errorMessageKey(error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'INTERNAL';
  return `errors.${code}`;
}
