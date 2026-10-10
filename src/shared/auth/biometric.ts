import * as LocalAuthentication from 'expo-local-authentication';
import i18n from 'i18next';

/**
 * Unlocking the app with a fingerprint or a face.
 *
 * ─── What this protects, and what it does not ────────────────────────────
 *
 * It protects against somebody picking up an unlocked handset. That is the
 * realistic threat for this app: a prepaid code is worth money, phones are
 * shared, and the app keeps you signed in for ninety days on purpose.
 *
 * It does NOT protect the account. The tokens are in the Keychain or the
 * Android Keystore and are what the server actually trusts; this flag lives
 * in AsyncStorage and the phone's owner could clear it. Anyone describing
 * this as securing the account is describing something else.
 *
 * ─── Why enabling requires authenticating ────────────────────────────────
 *
 * Turning the lock on asks for the fingerprint first. Two reasons, and the
 * second is the important one:
 *
 *   - it proves the thing works on this device before anything depends on it
 *   - it stops somebody else enabling it on a handset they have borrowed,
 *     which would lock the owner out of their own app
 *
 * ─── Why capability is checked before the toggle is offered ──────────────
 *
 * A switch that cannot do anything is worse than no switch. On a phone with
 * no sensor, or with a sensor and no enrolled finger, the toggle is shown
 * disabled with the reason — "add a fingerprint in your phone's settings
 * first" is actionable, and a switch that silently refuses to move is not.
 */

export type BiometricKind = 'fingerprint' | 'face' | 'iris' | 'none';

export interface BiometricCapability {
  /** There is a sensor. */
  hasHardware: boolean;

  /** The phone's owner has actually enrolled a finger or a face. */
  isEnrolled: boolean;

  /** What to call it, so the label matches what the customer will be shown. */
  kind: BiometricKind;

  /** The only thing a screen usually needs. */
  usable: boolean;
}

export async function capability(): Promise<BiometricCapability> {
  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);

    return {
      hasHardware,
      isEnrolled,
      kind: kindOf(types),
      usable: hasHardware && isEnrolled,
    };
  } catch {
    // A device that cannot answer is a device that cannot do it. Reported as
    // "no hardware" rather than thrown, because every caller's response to a
    // failure here is the same as its response to a phone with no sensor.
    return { hasHardware: false, isEnrolled: false, kind: 'none', usable: false };
  }
}

function kindOf(types: LocalAuthentication.AuthenticationType[]): BiometricKind {
  // Order matters: a phone offering both reports both, and fingerprint is
  // what the overwhelming majority of this market actually uses.
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return 'fingerprint';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return 'face';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
    return 'iris';
  }
  return 'none';
}

export type AuthOutcome =
  | { ok: true }
  /** They cancelled, or failed and gave up. Not an error — offer the way out. */
  | { ok: false; reason: 'cancelled' }
  /** The device cannot do it: no sensor, nothing enrolled, sensor locked out. */
  | { ok: false; reason: 'unavailable' };

/**
 * Ask for the fingerprint.
 *
 * `disableDeviceFallback` is false, so a phone that offers a PIN as a backup
 * may use it. That is deliberate: the alternative is a customer whose finger
 * is wet, or burned, or who is wearing gloves, locked out of a code they paid
 * for while standing at a captive portal. The lock is a convenience and must
 * never become a trap.
 */
export async function authenticate(reason?: string): Promise<AuthOutcome> {
  const cap = await capability();
  if (!cap.usable) return { ok: false, reason: 'unavailable' };

  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason ?? i18n.t('biometric.prompt'),
      cancelLabel: i18n.t('common.cancel'),
      disableDeviceFallback: false,
    });

    if (result.success) return { ok: true };

    // The codes are not all the same kind of thing, and the difference
    // decides what the lock screen offers. Retrying a sensor that cannot work
    // is a dead end; retrying one the customer dismissed is the whole point
    // of the button.
    //
    // The list below is the actual union expo-local-authentication declares.
    // My first guess at it — 'lockout', 'lockout_permanent' — was not in it
    // at all, and the compiler said so; without that the branch would have
    // been dead code and every failure would have read as a cancellation.
    const error = 'error' in result ? result.error : '';
    switch (error) {
      case 'not_available':
      case 'not_enrolled':
      case 'passcode_not_set':
        return { ok: false, reason: 'unavailable' };
      default:
        // user_cancel, app_cancel, system_cancel, user_fallback, timeout,
        // authentication_failed, unable_to_process. All retryable, and all
        // answered by leaving the lock up with the button available.
        return { ok: false, reason: 'cancelled' };
    }
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
