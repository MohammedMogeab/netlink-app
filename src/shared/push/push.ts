import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Getting a push token, so a closed app can still warn somebody.
 *
 * ─── Why push at all, when the bell already works ────────────────────────
 *
 * The two notifications that matter most are "your data is nearly finished"
 * and "your plan ends soon". Both are only useful BEFORE the customer is cut
 * off — a warning read the next time they happen to open the app is a warning
 * that arrives after the thing it was warning about.
 *
 * The bell is still the record. Push is a tap on the shoulder that may or may
 * not land: Expo queues it, Firebase queues it, and the handset gets it when
 * it next has a network. In this market that can be a while, which is exactly
 * why nothing is ever ONLY a push.
 *
 * ─── Why the token is not fetched at launch ──────────────────────────────
 *
 * Asking for notification permission is a system prompt, and a system prompt
 * on first open — before the customer knows what the app is — is the one
 * people deny. Denied is close to permanent: Android 13 and later will not
 * ask twice.
 *
 * So this is called after sign-in, when there is something to be notified
 * about, and the Settings screen is where it is asked for again.
 */

/**
 * How a notification behaves while the app is OPEN.
 *
 * Shown, with a sound. The alternative — suppressing it because the app is
 * foregrounded — assumes the customer is looking at the screen the
 * notification is about, and they are usually not: they are on the Connect
 * tab while the warning is about a card.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type PushPermission = 'granted' | 'denied' | 'unavailable';

/**
 * Ask for permission and return the token, or null.
 *
 * null is a normal outcome and not an error. A customer who says no still has
 * a working app and a working bell; nothing here is allowed to treat the
 * refusal as a failure.
 */
export async function registerForPush(): Promise<string | null> {
  // A simulator has no push service behind it and returns a token that goes
  // nowhere. Checked first so a developer does not spend an afternoon
  // wondering why nothing arrives.
  if (!Device.isDevice) return null;

  try {
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;

    // Only ask if we have not been refused. On Android 13+ a second request
    // after a denial does nothing at all, so asking again would be a silent
    // no-op that looks like a bug.
    if (status !== 'granted' && existing.canAskAgain) {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== 'granted') return null;

    // Android needs a channel or notifications arrive silently, with no
    // heads-up banner — which for a warning about being cut off is the same
    // as not arriving.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'NetLink',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF6B2C',
      });
    }

    // The project id is what ties the token to this app in Expo's service.
    // Without it the call fails on a standalone build while working fine in
    // Expo Go, which is the worst possible place for a difference.
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;

    if (!projectId) {
      // Said out loud rather than thrown. A build without it still works —
      // the bell is unaffected — and a crash on launch would be a far worse
      // outcome than no push.
      if (__DEV__) {
        console.warn(
          '[netlink] no EAS project id, so no push token can be issued. ' +
            'Set extra.eas.projectId in app.json.',
        );
      }
      return null;
    }

    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    return token.data;
  } catch (error) {
    if (__DEV__) console.warn('[netlink] push registration failed', error);
    return null;
  }
}

/** What the server attaches to every push, for the tap handler to read. */
export interface PushPayload {
  /** e.g. netlink://cards/<id>. Empty when there is nowhere useful to go. */
  deepLink?: string;
  /** The notification row, so the bell and the banner agree. */
  id?: string;
}

export function payloadOf(
  notification: Notifications.Notification,
): PushPayload {
  const data = notification.request.content.data;
  return {
    deepLink: typeof data?.deepLink === 'string' ? data.deepLink : undefined,
    id: typeof data?.id === 'string' ? data.id : undefined,
  };
}
