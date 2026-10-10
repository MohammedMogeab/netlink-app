import { renderHook, waitFor } from '@testing-library/react-native';

import { useSessionBootstrap } from './useAuth';
import { useSession } from '../store/session';

/**
 * Restoring a session on launch.
 *
 * ─── The bug this is about ───────────────────────────────────────────────
 *
 * This hook is the only thing in the app that restores a sign-in. It reads
 * the stored tokens, calls GET /me to prove they still work, and puts the
 * user back in the store.
 *
 * While that endpoint did not exist, the 404 landed in the catch and the
 * catch called signOut() — so the app signed the customer out on every single
 * launch, and nothing else could put them back.
 *
 * The endpoint exists now, which hides the symptom and not the cause. The
 * cause is that the catch treats EVERY failure as "your session is invalid",
 * and almost none of them are:
 *
 *   401         the token is genuinely dead. Already handled, separately and
 *               correctly, by http.ts — it clears the tokens and fires the
 *               auth-failure listener this hook also subscribes to.
 *   500         our problem. The customer's session is fine.
 *   no network  their problem, and temporary.
 *
 * So the catch is only ever REACHED for the cases where signing out is wrong.
 *
 * That matters more here than it would elsewhere. This is an app for people
 * whose internet is unreliable, opened from a captive portal with no
 * connectivity — which is the whole premise of the walled-garden work. A cold
 * start with no signal must not log you out, because the next thing you need
 * in order to sign back in is a working connection.
 */

jest.mock('../api', () => {
  const actual = jest.requireActual('../api');
  return {
    ...actual,
    loadTokens: jest.fn(),
    api: {
      ...actual.api,
      me: { profile: jest.fn() },
    },
    onAuthFailure: jest.fn(() => () => {}),
  };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const mocked = require('../api') as {
  loadTokens: jest.Mock;
  api: { me: { profile: jest.Mock } };
  onAuthFailure: jest.Mock;
};

const someone = {
  id: 'u_1',
  phone: '+967771234567',
  fullName: 'Ahmed',
  role: 'customer' as const,
  locale: 'ar' as const,
  createdAt: new Date().toISOString(),
};

function signedInAlready() {
  useSession.setState({ user: someone, hydrated: false });
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ user: null, hydrated: false });
});

// ─── The happy path ──────────────────────────────────────────────────────

it('puts the customer back when the stored token still works', async () => {
  mocked.loadTokens.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
  mocked.api.me.profile.mockResolvedValue(someone);

  renderHook(() => useSessionBootstrap());

  await waitFor(() => expect(useSession.getState().hydrated).toBe(true));
  expect(useSession.getState().user).not.toBeNull();
});

// ─── The one that matters ────────────────────────────────────────────────

it('keeps the session when the server fails, rather than signing the customer out', async () => {
  signedInAlready();
  mocked.loadTokens.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
  mocked.api.me.profile.mockRejectedValue(
    Object.assign(new Error('Internal'), { status: 500, code: 'INTERNAL' }),
  );

  renderHook(() => useSessionBootstrap());

  await waitFor(() => expect(useSession.getState().hydrated).toBe(true));

  expect(useSession.getState().user).not.toBeNull();
});

it('keeps the session when there is no network at all', async () => {
  // The case this app exists for: opened at a captive portal, with nothing
  // reachable. Signing the customer out here is the worst possible answer,
  // because signing back in needs the connection they do not have.
  signedInAlready();
  mocked.loadTokens.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
  mocked.api.me.profile.mockRejectedValue(new TypeError('Network request failed'));

  renderHook(() => useSessionBootstrap());

  await waitFor(() => expect(useSession.getState().hydrated).toBe(true));

  expect(useSession.getState().user).not.toBeNull();
});

// ─── And the cases where signing out IS right ────────────────────────────

it('signs the customer out when the token is actually rejected', async () => {
  signedInAlready();
  mocked.loadTokens.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
  mocked.api.me.profile.mockRejectedValue(
    Object.assign(new Error('Unauthorized'), { status: 401, code: 'UNAUTHORIZED' }),
  );

  renderHook(() => useSessionBootstrap());

  await waitFor(() => expect(useSession.getState().hydrated).toBe(true));

  expect(useSession.getState().user).toBeNull();
});

it('does not try to restore anything when there is no stored token', async () => {
  mocked.loadTokens.mockResolvedValue(null);

  renderHook(() => useSessionBootstrap());

  await waitFor(() => expect(useSession.getState().hydrated).toBe(true));

  expect(mocked.api.me.profile).not.toHaveBeenCalled();
  expect(useSession.getState().user).toBeNull();
});

// ─── Hydration ───────────────────────────────────────────────────────────

it('always finishes hydrating, however it went', async () => {
  // The navigator holds on the splash screen while hydrated is false. A path
  // that throws before setting it leaves the app on the splash for ever,
  // which reads to a customer as the app being broken rather than as an
  // error they could act on.
  mocked.loadTokens.mockRejectedValue(new Error('secure store unavailable'));

  renderHook(() => useSessionBootstrap());

  await waitFor(() => expect(useSession.getState().hydrated).toBe(true));
});
