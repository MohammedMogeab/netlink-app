import i18n from 'i18next';
import { API_BASE_URL, APP_VERSION, REQUEST_TIMEOUT_MS } from './config';
import { ApiError } from './errors';
import type { AuthTokens } from './contract';
import { clearTokens, isExpired, loadTokens, saveTokens } from './tokens';

/**
 * The one place the app performs HTTP.
 *
 * Responsibilities, in order: attach auth, refresh it exactly once when it has
 * gone stale, time the request out, retry transient failures with backoff, and
 * normalise every possible outcome into either parsed JSON or an ApiError.
 * Nothing above this layer should ever see a Response object.
 */

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  /** Skip the Authorization header. Auth endpoints use this. */
  anonymous?: boolean;
  /**
   * Makes a POST safe to retry: the server must return the original result
   * rather than acting twice. Mandatory for anything that moves money.
   */
  idempotencyKey?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Overrides the default retry policy (GETs retry, writes do not). */
  retries?: number;
}

type Listener = () => void;
const authFailureListeners = new Set<Listener>();

/**
 * Fires when the refresh token itself is rejected — the session is
 * unrecoverable and the navigator must return to Sign In.
 */
export function onAuthFailure(listener: Listener): () => void {
  authFailureListeners.add(listener);
  return () => authFailureListeners.delete(listener);
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.append(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

/** Cheap unique id; good enough for correlating a request with a server log. */
function requestId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* Token refresh                                                       */
/* ------------------------------------------------------------------ */

/**
 * Shared so that N concurrent 401s produce one refresh, not N. Without this the
 * home screen's three parallel queries would each burn a refresh token.
 */
let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  refreshInFlight ??= (async () => {
    try {
      const stored = await loadTokens();
      if (!stored) return null;

      // Deliberately raw fetch: going through `request` would recurse.
      const response = await fetch(buildUrl('/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: stored.refreshToken }),
      });

      if (!response.ok) {
        await clearTokens();
        authFailureListeners.forEach((listener) => listener());
        return null;
      }

      const tokens = (await response.json()) as AuthTokens;
      const saved = await saveTokens(tokens);
      return saved.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function authHeader(): Promise<string | null> {
  const stored = await loadTokens();
  if (!stored) return null;
  if (isExpired(stored)) {
    const fresh = await refreshAccessToken();
    return fresh ? `Bearer ${fresh}` : null;
  }
  return `Bearer ${stored.accessToken}`;
}

/* ------------------------------------------------------------------ */
/* Core                                                                */
/* ------------------------------------------------------------------ */

async function once<T>(path: string, options: RequestOptions, retryAuth: boolean): Promise<T> {
  const {
    method = 'GET',
    body,
    query,
    anonymous = false,
    idempotencyKey,
    timeoutMs = REQUEST_TIMEOUT_MS,
    signal,
  } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    // The server localises names, error messages and payment instructions.
    'Accept-Language': i18n.language?.startsWith('ar') ? 'ar-YE' : 'en',
    'X-Request-Id': requestId(),
    'X-App-Version': APP_VERSION,
  };

  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  if (!anonymous) {
    const auth = await authHeader();
    if (auth) headers.Authorization = auth;
  }

  // Compose our timeout with any caller-supplied cancellation.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), timeoutMs);
  const abortFromCaller = () => controller.abort('caller');
  signal?.addEventListener('abort', abortFromCaller);

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (cause) {
    if (signal?.aborted) {
      throw new ApiError({ code: 'ABORTED', message: 'Request cancelled' });
    }
    if (controller.signal.aborted) {
      throw new ApiError({ code: 'TIMEOUT', message: 'The server took too long to respond' });
    }
    throw new ApiError({
      code: 'NETWORK',
      message: 'Could not reach NetLink. Check your connection.',
      details: { cause: String(cause) },
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abortFromCaller);
  }

  if (response.status === 204) return undefined as T;

  let payload: unknown;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      throw new ApiError({
        code: 'PARSE',
        message: 'The server sent something we could not read',
        status: response.status,
      });
    }
  }

  if (response.ok) return payload as T;

  // One transparent retry after refreshing. If it fails again the session is
  // genuinely dead and the listener sends the user back to Sign In.
  if (response.status === 401 && retryAuth && !anonymous) {
    const fresh = await refreshAccessToken();
    if (fresh) return once<T>(path, options, false);
    authFailureListeners.forEach((listener) => listener());
  }

  throw ApiError.fromBody(response.status, payload);
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const isRead = (options.method ?? 'GET') === 'GET';
  // Writes are only retried when the caller supplied an idempotency key —
  // otherwise a retry could charge someone twice.
  const maxRetries = options.retries ?? (isRead || options.idempotencyKey ? 2 : 0);

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await once<T>(path, options, true);
    } catch (error) {
      lastError = error;
      const apiError = error instanceof ApiError ? error : null;
      if (!apiError?.isTransient || attempt === maxRetries) break;
      // Exponential with jitter, so a flaky tower does not sync every client.
      const backoff = apiError.retryAfter
        ? apiError.retryAfter * 1000
        : 400 * 2 ** attempt + Math.random() * 200;
      await sleep(backoff);
    }
  }
  throw lastError;
}

export const http = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'PATCH', body }),
  // PUT for a replace that can be repeated safely — setting a push token is
  // the same operation however many times it runs, which is what lets the
  // app re-register on every launch without thinking about it.
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'PUT', body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'DELETE' }),
};

/** For `Idempotency-Key`. Stable per user intent, not per attempt. */
export function idempotencyKey(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
}
