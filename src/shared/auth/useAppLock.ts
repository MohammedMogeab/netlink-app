import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { authenticate } from './biometric';
import { useSettings } from '../store/settings';
import { useSession } from '../store/session';

/**
 * Holds the app behind a fingerprint while the lock is on.
 *
 * ─── When it asks ────────────────────────────────────────────────────────
 *
 * On launch, and on coming back from the background after a grace period.
 * Not on every return: switching to the SMS app to read a code and coming
 * straight back is the single most common thing a customer does here, and
 * demanding a fingerprint each time would have them turn the lock off.
 *
 * ─── Why the grace period is short ───────────────────────────────────────
 *
 * Thirty seconds. Long enough to copy a code out of a message, short enough
 * that a phone left on a table is locked by the time somebody else picks it
 * up — which is the whole threat this defends against.
 *
 * ─── Why a failure does not sign anybody out ─────────────────────────────
 *
 * A failed fingerprint means a wet finger far more often than it means a
 * thief. Signing out on failure would destroy a session over a smudge, and
 * the customer would then need the network they may not have to sign back in.
 * So the app stays locked and offers a retry, and the way out of a sensor
 * that will not cooperate is to sign out deliberately.
 */

const GRACE_MS = 30_000;

export interface AppLock {
  /** True while the app should be covered. */
  locked: boolean;

  /** Ask again. Wired to the retry button on the lock screen. */
  unlock: () => Promise<void>;

  /** True while the prompt is up, so the button can show it is busy. */
  checking: boolean;

  /**
   * True when the device cannot do it at all any more — the finger was
   * removed in system settings, or the sensor locked out. The lock screen
   * offers signing out instead of a retry that cannot succeed.
   */
  unavailable: boolean;
}

export function useAppLock(): AppLock {
  const biometricLock = useSettings((s) => s.biometricLock);
  const settingsLoaded = useSettings((s) => s.loaded);
  const user = useSession((s) => s.user);

  // Only a signed-in customer has anything to lock. Locking the sign-in
  // screen would be asking for a fingerprint to reach a password field.
  const shouldLock = settingsLoaded && biometricLock && user !== null;

  const [locked, setLocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  // When the app last went to the background. A ref, not state: changing it
  // must not re-render, and the AppState listener needs the current value
  // without being re-subscribed every time it moves.
  const backgroundedAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    setChecking(true);
    try {
      const outcome = await authenticate();
      if (outcome.ok) {
        setLocked(false);
        setUnavailable(false);
        return;
      }
      setUnavailable(outcome.reason === 'unavailable');
    } finally {
      setChecking(false);
    }
  }, []);

  // Lock on launch, once the settings are known.
  //
  // Guarded on settingsLoaded for a reason that matters: before the stored
  // values are read, biometricLock is its default of false, and acting on
  // that would show the app for a moment to somebody who should be looking
  // at a lock screen.
  useEffect(() => {
    if (!shouldLock) {
      setLocked(false);
      return;
    }
    setLocked(true);
    void unlock();
    // Deliberately keyed on shouldLock alone. Re-running this when `unlock`
    // changes identity would re-lock an app the customer has just opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldLock]);

  // Lock again after a spell in the background.
  useEffect(() => {
    if (!shouldLock) return;

    const onChange = (next: AppStateStatus) => {
      if (next === 'background' || next === 'inactive') {
        // 'inactive' fires for a notification shade pull on iOS as well as a
        // real switch away. Recorded rather than acted on, so a glance at the
        // shade does not lock the app; only the elapsed time below decides.
        backgroundedAt.current ??= Date.now();
        return;
      }

      if (next === 'active') {
        const since = backgroundedAt.current;
        backgroundedAt.current = null;
        if (since !== null && Date.now() - since > GRACE_MS) {
          setLocked(true);
          void unlock();
        }
      }
    };

    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [shouldLock, unlock]);

  return { locked, unlock, checking, unavailable };
}
