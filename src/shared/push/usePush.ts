import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { useQueryClient } from '@tanstack/react-query';

import { api, getInstallationId } from '../api';
import { keys } from '../data/keys';
import { useSession } from '../store/session';
import { payloadOf, registerForPush } from './push';

/**
 * Registers this phone for push once somebody is signed in, and keeps the
 * bell in step with what arrives.
 *
 * ─── Why after sign-in and not at launch ─────────────────────────────────
 *
 * Getting a token means asking for notification permission. A system prompt
 * on first open — before the customer knows what the app is — is the one
 * people deny, and on Android 13 and later a denial is close to permanent:
 * the system will not ask again, and the only route back is the phone's own
 * settings.
 *
 * So the prompt happens when there is already something to be notified
 * about: an account, a code, a balance that can run low.
 *
 * ─── Why it re-registers on every launch ─────────────────────────────────
 *
 * Tokens are reissued — a reinstall, cleared data, sometimes an OS update.
 * A token the server holds and the phone no longer owns fails with
 * DeviceNotRegistered, which the push job retires. Re-registering is cheap
 * and idempotent (PUT), and it is what makes that self-healing.
 */
export function usePushRegistration(): void {
  const user = useSession((s) => s.user);
  const client = useQueryClient();

  // Which token we last told the server about, so a launch with an unchanged
  // token is not a wasted request on a connection that may be expensive.
  const registered = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      registered.current = null;
      return;
    }

    let cancelled = false;

    void (async () => {
      const token = await registerForPush();
      if (cancelled) return;

      // null means refused, or a simulator, or no project id. All normal, and
      // none of them an error: the customer still has a working bell.
      if (!token || token === registered.current) return;

      try {
        await api.me.setPushToken(await getInstallationId(), token);
        if (!cancelled) registered.current = token;
      } catch (error) {
        // Never surfaced. A customer who cannot register for push has lost
        // nothing they can see, and an error about it would be the app
        // complaining about its own plumbing.
        if (__DEV__) console.warn('[netlink] push token not registered', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  /**
   * A push that arrives while the app is open means the bell is out of date.
   *
   * The notification row already exists on the server — push is the tap on
   * the shoulder, not the message — so the right response is to re-read the
   * list rather than to invent an entry from the banner. The two cannot then
   * disagree.
   */
  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener(() => {
      void client.invalidateQueries({ queryKey: keys.me.notifications });
      void client.invalidateQueries({ queryKey: keys.me.unreadCount });
    });

    return () => received.remove();
  }, [client]);
}

/**
 * What to do when the customer taps a notification.
 *
 * Separate from registration because it needs the navigator, which is not
 * mounted where the registration hook is. Returns the deep link rather than
 * navigating itself: this package has no business knowing the route names,
 * and a hook that imported them would be a cycle.
 */
export function useNotificationTap(onTap: (deepLink: string) => void): void {
  useEffect(() => {
    // A tap while the app was closed. getLastNotificationResponseAsync is the
    // one that covers a cold start — the listener below only fires for taps
    // that happen while this component is mounted, so without this a push
    // that launched the app does nothing at all.
    let cancelled = false;

    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (cancelled || !response) return;
      const link = payloadOf(response.notification).deepLink;
      if (link) onTap(link);
    });

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const link = payloadOf(response.notification).deepLink;
      if (link) onTap(link);
    });

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [onTap]);
}
