import AsyncStorage from '@react-native-async-storage/async-storage';

import { useSettings } from './settings';

/**
 * Preferences that survive closing the app.
 *
 * ─── The bug these are about ─────────────────────────────────────────────
 *
 * Every toggle on the Settings screen was `useState`. All five: push, low
 * balance, expiry, promotions, and unlock-with-biometrics. Nothing was saved
 * and nothing read them, so the screen was decoration — flip a switch, close
 * the app, and it was back where it started.
 *
 * Nobody reports that, because nothing looks wrong. The switch moves.
 */

beforeEach(async () => {
  await AsyncStorage.clear();
  useSettings.setState({
    lowBalanceAlerts: true,
    expiryAlerts: true,
    promotionAlerts: false,
    biometricLock: false,
    hasSeenOnboarding: false,
    loaded: false,
  });
});

it('a preference survives a restart', async () => {
  useSettings.getState().set('biometricLock', true);

  // Flush the fire-and-forget write.
  await new Promise((r) => setTimeout(r, 0));

  // A restart: the store is back to its defaults and reads from disk.
  useSettings.setState({ biometricLock: false, loaded: false });
  await useSettings.getState().load();

  expect(useSettings.getState().biometricLock).toBe(true);
});

it('setting one preference does not wipe the others', async () => {
  const s = useSettings.getState();
  s.set('biometricLock', true);
  await new Promise((r) => setTimeout(r, 0));
  s.set('promotionAlerts', true);
  await new Promise((r) => setTimeout(r, 0));

  useSettings.setState({ biometricLock: false, promotionAlerts: false, loaded: false });
  await useSettings.getState().load();

  expect(useSettings.getState().biometricLock).toBe(true);
  expect(useSettings.getState().promotionAlerts).toBe(true);
});

/**
 * A preference added in a later version of the app gets its DEFAULT, not
 * undefined.
 *
 * This is the one worth a test. Stored JSON written by an older build will
 * not have the new key, and `undefined` for a boolean renders as off — so a
 * new alert would arrive silently disabled for every existing customer, and
 * the symptom would be "some people never get the warning" months later.
 */
it('a preference the stored data has never heard of falls back to its default', async () => {
  await AsyncStorage.setItem(
    'netlink.settings',
    JSON.stringify({ biometricLock: true }),
  );

  await useSettings.getState().load();

  expect(useSettings.getState().biometricLock).toBe(true);

  // Never written, so it must be the default rather than undefined.
  expect(useSettings.getState().lowBalanceAlerts).toBe(true);
  expect(useSettings.getState().expiryAlerts).toBe(true);
  expect(useSettings.getState().promotionAlerts).toBe(false);
});

it('unreadable stored preferences do not stop the app loading', async () => {
  await AsyncStorage.setItem('netlink.settings', 'not json at all');

  await useSettings.getState().load();

  // loaded must become true whatever happened, or useAppLock waits for ever
  // and the app never gets past the lock check.
  expect(useSettings.getState().loaded).toBe(true);
  expect(useSettings.getState().lowBalanceAlerts).toBe(true);
});

/**
 * The defaults are a product decision, not an accident.
 *
 * The two money alerts are ON: a customer cut off without warning blames us
 * rather than a setting they never saw. Promotions are OFF: marketing nobody
 * asked for is how the bell stops being read, and then the two above stop
 * working too. The lock is OFF, because a lock the customer did not choose is
 * a lock they cannot open.
 */
it('defaults to warning about money and not about marketing', async () => {
  await useSettings.getState().load();
  const s = useSettings.getState();

  expect(s.lowBalanceAlerts).toBe(true);
  expect(s.expiryAlerts).toBe(true);
  expect(s.promotionAlerts).toBe(false);
  expect(s.biometricLock).toBe(false);
});

it('does not persist its own internals', async () => {
  useSettings.getState().set('expiryAlerts', false);
  await new Promise((r) => setTimeout(r, 0));

  const raw = await AsyncStorage.getItem('netlink.settings');
  const stored = JSON.parse(raw ?? '{}') as Record<string, unknown>;

  // `load` and `set` are functions and `loaded` is about this run. Writing
  // them would be writing a function to disk as null and then loading it
  // back over the real one.
  expect(stored.load).toBeUndefined();
  expect(stored.set).toBeUndefined();
  expect(stored.loaded).toBeUndefined();
  expect(stored.expiryAlerts).toBe(false);
});
