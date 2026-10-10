import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import type { Language } from '../i18n';

/**
 * Preferences that survive closing the app.
 *
 * ─── Why this exists ─────────────────────────────────────────────────────
 *
 * Every toggle on the Settings screen was `useState`. All five of them: push,
 * low balance, expiry, promotions, and unlock-with-biometrics. Nothing was
 * saved and nothing read them, so the screen was decoration — flip a switch,
 * close the app, and it is back where it started.
 *
 * The biometric one was the worst, because it is a claim about security. A
 * customer turning it on believed their prepaid credit was behind a
 * fingerprint, and it was behind nothing.
 *
 * This is the same failure as `query.data ?? []` elsewhere in this app: a UI
 * that looks finished and does nothing, which nobody reports because there is
 * nothing to see.
 *
 * ─── Why AsyncStorage and not SecureStore ────────────────────────────────
 *
 * None of this is a secret. "Prefers Arabic, wants expiry warnings, has the
 * biometric lock on" is not worth protecting, and the Keystore is for the
 * tokens. Putting preferences there would make the thing that matters harder
 * to reason about by sharing a box with the thing that does not.
 *
 * Note what biometricLock therefore is NOT: it is not the thing protecting
 * the account. A phone's owner could clear this value. It is a lock on the
 * door of a house whose safe is already locked — it stops somebody who picks
 * up an unlocked handset, and it is honest about stopping nothing else.
 */

export interface Settings {
  /**
   * Alerts. These are about what the SERVER writes to the bell, because that
   * is the only notification channel that exists — there is no push in this
   * app at all, despite `pushToken` being in the API contract.
   */
  lowBalanceAlerts: boolean;
  expiryAlerts: boolean;
  promotionAlerts: boolean;

  /** Require a fingerprint or face to open the app. */
  biometricLock: boolean;

  /**
   * The language the customer CHOSE, or null to follow the phone.
   *
   * null is the important value and it is not the same as "en". The app
   * detects the device language on launch — a handset in the Gulf gets
   * Arabic, one in the USA gets English — and that detection must keep
   * working on a phone whose owner has never opened Settings.
   *
   * Storing a chosen language is what stops the detection overriding somebody
   * who disagreed with it. Before this, switching to Arabic lasted until the
   * app was closed and the device won again, every single launch.
   */
  language: Language | null;

  /** Shown once. In-memory before this, so it was shown every launch. */
  hasSeenOnboarding: boolean;
}

const DEFAULTS: Settings = {
  // On by default, because both are about money running out and a customer
  // who is cut off without warning blames us rather than the setting they
  // never saw.
  lowBalanceAlerts: true,
  expiryAlerts: true,

  // Off by default. Marketing a customer did not ask for is the fastest way
  // to have the bell ignored, and then the two above stop working too.
  promotionAlerts: false,

  // Off. A lock the customer did not choose is a lock they cannot open.
  biometricLock: false,

  // Follow the phone until told otherwise.
  language: null,

  hasSeenOnboarding: false,
};

const KEY = 'netlink.settings';

interface SettingsState extends Settings {
  /**
   * False until the stored values have been read. Screens must wait: a
   * toggle rendered from DEFAULTS and then corrected flickers, and a
   * biometric gate that checks before loading would let somebody straight in.
   */
  loaded: boolean;

  load: () => Promise<void>;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
}

export const useSettings = create<SettingsState>((setState, getState) => ({
  ...DEFAULTS,
  loaded: false,

  load: async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const stored = JSON.parse(raw) as Partial<Settings>;
        // Spread over the defaults rather than replacing them, so a value
        // added in a later version of the app has its default instead of
        // being undefined — which for a boolean renders as "off" and would
        // silently turn a new alert off for every existing customer.
        setState({ ...DEFAULTS, ...stored });
      }
    } catch {
      // Unreadable preferences are not worth failing a launch over. The
      // defaults are deliberately the safe ones.
    } finally {
      setState({ loaded: true });
    }
  },

  set: (key, value) => {
    setState({ [key]: value } as unknown as Partial<SettingsState>);

    // Written from the whole current state rather than merged into what is on
    // disk, because the store is the truth once it has loaded. Fire and
    // forget: a failed write costs one preference, and blocking a switch on a
    // disk round trip makes the UI feel broken.
    const { loaded: _loaded, load: _load, set: _set, ...rest } = getState();
    void AsyncStorage.setItem(KEY, JSON.stringify({ ...rest, [key]: value }));
  },
}));
