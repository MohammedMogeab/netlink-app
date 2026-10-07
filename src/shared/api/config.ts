import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Where the app talks to.
 *
 * `extra.useMockApi` in app.json decides, and nothing else. It used to default
 * to `__DEV__`, which meant a development build could not reach the real
 * backend at all: `npm run dev -- --no-api` stopped *starting* the mock server
 * in `mock-server/`, but the app still pointed at it, so the flag produced
 * network errors instead of real requests.
 *
 * On Android the emulator's loopback is not the host's, so `npm run dev` sets
 * up `adb reverse` for the API port exactly as it does for Metro — see
 * scripts/run.mjs.
 */
const extra = (Constants.expoConfig?.extra ?? {}) as {
  apiBaseUrl?: string;
  mockApiBaseUrl?: string;
  useMockApi?: boolean;
};

const MOCK_PORT = 4000;

function mockBaseUrl(): string {
  if (extra.mockApiBaseUrl) return extra.mockApiBaseUrl;
  // `adb reverse` makes the device's localhost the host's, so this works for
  // the emulator, a physical device over USB, and iOS simulator alike.
  return Platform.OS === 'web'
    ? `http://localhost:${MOCK_PORT}/v1`
    : `http://127.0.0.1:${MOCK_PORT}/v1`;
}

/** Set in app.json. Absent means the real backend, not the mock. */
export const USE_MOCK_API = extra.useMockApi ?? false;

// api-staging, not api. Both names resolve to the same host, but only
// api-staging has an nginx server block and a certificate — `api` fails the
// TLS handshake, which is why this default was unreachable rather than wrong.
export const API_BASE_URL = USE_MOCK_API
  ? mockBaseUrl()
  : (extra.apiBaseUrl ?? 'https://api-staging.netlinks.dev/v1');

/** Long enough for a wallet round-trip on a bad connection, short enough to fail. */
export const REQUEST_TIMEOUT_MS = 20_000;

/** Payment confirmation is slow and out of our hands. */
export const PAYMENT_TIMEOUT_MS = 90_000;

export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
