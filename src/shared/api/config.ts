import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Where the app talks to.
 *
 * In development the default points at the mock server in `mock-server/`, which
 * implements the same contract as the real backend. On Android the emulator's
 * loopback is not the host's, so `npm run dev` sets up `adb reverse` for the
 * API port exactly as it does for Metro — see scripts/run.mjs.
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

/** Flip to false (or set `extra.useMockApi`) to hit the real backend. */
export const USE_MOCK_API = extra.useMockApi ?? __DEV__;

export const API_BASE_URL = USE_MOCK_API
  ? mockBaseUrl()
  : (extra.apiBaseUrl ?? 'https://api.netlinks.dev/v1');

/** Long enough for a wallet round-trip on a bad connection, short enough to fail. */
export const REQUEST_TIMEOUT_MS = 20_000;

/** Payment confirmation is slow and out of our hands. */
export const PAYMENT_TIMEOUT_MS = 90_000;

export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
