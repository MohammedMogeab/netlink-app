import * as SecureStore from 'expo-secure-store';
import type { AuthTokens } from './contract';

/**
 * Token storage.
 *
 * Tokens go in the Keychain / Android Keystore rather than AsyncStorage, which
 * is plain text on a rooted device. This is also what makes the session survive
 * a restart — before this the app dropped you back on Sign In every launch.
 */

const ACCESS = 'netlink.accessToken';
const REFRESH = 'netlink.refreshToken';
const EXPIRES = 'netlink.accessTokenExpiresAt';

/** Refresh this long before actual expiry, so a request never races the clock. */
const SKEW_MS = 60_000;

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch millis. */
  expiresAt: number;
}

let cache: StoredTokens | null = null;
let loaded = false;

export async function loadTokens(): Promise<StoredTokens | null> {
  if (loaded) return cache;
  loaded = true;
  try {
    const [accessToken, refreshToken, expiresAt] = await Promise.all([
      SecureStore.getItemAsync(ACCESS),
      SecureStore.getItemAsync(REFRESH),
      SecureStore.getItemAsync(EXPIRES),
    ]);
    cache =
      accessToken && refreshToken
        ? { accessToken, refreshToken, expiresAt: Number(expiresAt ?? 0) }
        : null;
  } catch (error) {
    // A locked or unavailable keystore is not worth crashing over; the user
    // signs in again. It is worth saying so in development, though — silently
    // falling back to "signed out" looks identical to an expired session.
    if (__DEV__) console.warn('[netlink] could not read stored tokens', error);
    cache = null;
  }
  return cache;
}

export async function saveTokens(tokens: AuthTokens): Promise<StoredTokens> {
  const stored: StoredTokens = {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: Date.now() + tokens.expiresIn * 1000,
  };
  cache = stored;
  loaded = true;
  await Promise.all([
    SecureStore.setItemAsync(ACCESS, stored.accessToken),
    SecureStore.setItemAsync(REFRESH, stored.refreshToken),
    SecureStore.setItemAsync(EXPIRES, String(stored.expiresAt)),
  ]);
  return stored;
}

export async function clearTokens(): Promise<void> {
  cache = null;
  loaded = true;
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS),
    SecureStore.deleteItemAsync(REFRESH),
    SecureStore.deleteItemAsync(EXPIRES),
  ]);
}

export function isExpired(tokens: StoredTokens): boolean {
  return tokens.expiresAt - SKEW_MS <= Date.now();
}

/** Synchronous peek, for code that cannot await. May be stale on first call. */
export function peekTokens(): StoredTokens | null {
  return cache;
}
