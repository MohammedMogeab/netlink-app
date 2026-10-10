import * as LocalAuthentication from 'expo-local-authentication';

import { authenticate, capability } from './biometric';

/**
 * Unlocking with a fingerprint.
 *
 * ─── What this replaced ──────────────────────────────────────────────────
 *
 * A Switch bound to `useState(false)`. It moved, it saved nothing, and
 * nothing in the app ever asked for a fingerprint. A customer who turned on
 * "Unlock with biometrics" believed their prepaid credit was behind a
 * fingerprint and it was behind nothing — which is the one kind of fake UI
 * that is worse than a missing feature, because it is a claim about safety.
 *
 * ─── What is actually worth testing ──────────────────────────────────────
 *
 * Not the sensor. The decisions AROUND it: which failures can be retried and
 * which cannot, because that is what decides whether the lock screen offers
 * a button that works or a dead end.
 */

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(),
  isEnrolledAsync: jest.fn(),
  supportedAuthenticationTypesAsync: jest.fn(),
  authenticateAsync: jest.fn(),
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
}));

const mocked = LocalAuthentication as jest.Mocked<typeof LocalAuthentication>;

function device({
  hardware = true,
  enrolled = true,
  types = [1],
}: { hardware?: boolean; enrolled?: boolean; types?: number[] } = {}) {
  mocked.hasHardwareAsync.mockResolvedValue(hardware);
  mocked.isEnrolledAsync.mockResolvedValue(enrolled);
  mocked.supportedAuthenticationTypesAsync.mockResolvedValue(
    types as LocalAuthentication.AuthenticationType[],
  );
}

beforeEach(() => jest.clearAllMocks());

// ─── Capability ──────────────────────────────────────────────────────────

it('a phone with a sensor and an enrolled finger can use it', async () => {
  device();
  const cap = await capability();

  expect(cap.usable).toBe(true);
  expect(cap.kind).toBe('fingerprint');
});

it('a sensor with nothing enrolled is not usable', async () => {
  // The case that matters for the toggle: the hardware is there, so a naive
  // check passes, and then every unlock fails. The Settings screen uses this
  // to say "add a fingerprint in your phone's settings first".
  device({ enrolled: false });
  const cap = await capability();

  expect(cap.hasHardware).toBe(true);
  expect(cap.isEnrolled).toBe(false);
  expect(cap.usable).toBe(false);
});

it('a phone with no sensor at all is not usable', async () => {
  device({ hardware: false, enrolled: false, types: [] });
  expect((await capability()).usable).toBe(false);
});

it('a device that throws is treated as having no sensor', async () => {
  mocked.hasHardwareAsync.mockRejectedValue(new Error('no native module'));
  mocked.isEnrolledAsync.mockResolvedValue(false);
  mocked.supportedAuthenticationTypesAsync.mockResolvedValue([]);

  const cap = await capability();

  // Not thrown. Every caller's answer to "it broke" is the same as its
  // answer to "there is no sensor", so there is nothing to handle twice.
  expect(cap.usable).toBe(false);
});

// ─── Authenticating ──────────────────────────────────────────────────────

it('a successful check unlocks', async () => {
  device();
  mocked.authenticateAsync.mockResolvedValue({ success: true });

  expect(await authenticate()).toEqual({ ok: true });
});

it('never prompts on a device that cannot answer', async () => {
  device({ hardware: false, enrolled: false });

  expect(await authenticate()).toEqual({ ok: false, reason: 'unavailable' });
  expect(mocked.authenticateAsync).not.toHaveBeenCalled();
});

/**
 * The distinction the whole lock screen hangs on.
 *
 * A cancellation can be retried, and the button is the point. A device that
 * cannot do it must not offer a retry that can only fail again — it offers
 * signing out instead.
 *
 * My first version of this branch tested for 'lockout' and
 * 'lockout_permanent', which are not in the union expo-local-authentication
 * declares. The compiler caught it. Without that, the branch would have been
 * dead and every failure would have read as a cancellation — so a customer
 * whose finger was removed in system settings would have been offered a
 * retry button for ever, with no way out.
 */
describe('which failures can be retried', () => {
  const cannot = ['not_available', 'not_enrolled', 'passcode_not_set'];
  const can = [
    'user_cancel',
    'app_cancel',
    'system_cancel',
    'user_fallback',
    'authentication_failed',
    'unable_to_process',
    'timeout',
  ];

  it.each(cannot)('%s is a dead end', async (error) => {
    device();
    mocked.authenticateAsync.mockResolvedValue({
      success: false,
      error,
    } as Awaited<ReturnType<typeof LocalAuthentication.authenticateAsync>>);

    expect(await authenticate()).toEqual({ ok: false, reason: 'unavailable' });
  });

  it.each(can)('%s can be tried again', async (error) => {
    device();
    mocked.authenticateAsync.mockResolvedValue({
      success: false,
      error,
    } as Awaited<ReturnType<typeof LocalAuthentication.authenticateAsync>>);

    expect(await authenticate()).toEqual({ ok: false, reason: 'cancelled' });
  });
});

/**
 * The device's own PIN stays available as a fallback.
 *
 * Deliberate, and the reason is the market: a customer with a wet finger, a
 * burn, or gloves, standing at a captive portal needing a code they already
 * paid for. The lock is a convenience and must never become a trap.
 */
it('leaves the phone passcode available as a way in', async () => {
  device();
  mocked.authenticateAsync.mockResolvedValue({ success: true });

  await authenticate();

  expect(mocked.authenticateAsync).toHaveBeenCalledWith(
    expect.objectContaining({ disableDeviceFallback: false }),
  );
});
