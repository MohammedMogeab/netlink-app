import AsyncStorage from '@react-native-async-storage/async-storage';

import { forgetCode, rememberCode } from './useCards';
import type { ApiCard } from '../api';

/**
 * Signing out has to take the code with it.
 *
 * ─── The bug this is about ───────────────────────────────────────────────
 *
 * The app keeps the current code on the phone, for a good reason stated where
 * it is written: the customer needs it exactly when he has no connectivity,
 * standing at a captive portal with nothing left to spend. Reading it from
 * disk is the only way that screen works offline.
 *
 * Signing out cleared three things — the tokens, the cached user and the
 * query cache — and not this one, because it lives under its own key and
 * forgetUser() only removes CACHED_USER_KEY. So it survived.
 *
 * The consequence is not a stale render. There is no password in this
 * product; the code IS the credential. A man signs out, his brother signs in
 * on the same phone, opens My Code, and is shown a working code belonging to
 * somebody else — along with a Copy button and a Share button.
 *
 * Phones get shared. That is the normal case here, not the edge one.
 */

const card = { loginId: 'NLS7HHE9HDACQPN' } as ApiCard;

test('the code is gone after forgetCode, so the next account cannot read it', async () => {
  await rememberCode(card);
  expect(await AsyncStorage.getItem('netlink.lastKnownCode')).toBe(card.loginId);

  await forgetCode();

  expect(await AsyncStorage.getItem('netlink.lastKnownCode')).toBeNull();
});

/**
 * Failing to clear it must not block the sign-out. Being unable to leave is
 * worse than a stale code, and a customer who cannot sign out has no second
 * way to try.
 */
test('a storage failure does not stop the sign-out', async () => {
  const removeItem = jest
    .spyOn(AsyncStorage, 'removeItem')
    .mockRejectedValueOnce(new Error('storage is full'));

  await expect(forgetCode()).resolves.toBeUndefined();

  removeItem.mockRestore();
});
