import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from 'i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, loadTokens, onAuthFailure, toUser } from '../api';
import type { AuthSession, OtpChallenge, RegisterRequest } from '../api';
import type { User } from '../../types';
import { useSession } from '../store/session';
import { forgetCode } from './useCards';
import { queryClient } from './queryClient';

/**
 * The last profile we successfully read, kept so the app works with no
 * network.
 *
 * ─── Why this exists ─────────────────────────────────────────────────────
 *
 * PRD section 6, on the hardest constraint in the product: "when fully
 * offline, the customer must still be able to read the code they already paid
 * for." A customer opens this app precisely BECAUSE they have no internet —
 * standing at a captive portal, out of data.
 *
 * The session store is in-memory, so on a cold start the only persisted thing
 * was the token pair. Restoring needed GET /me to answer, and if it could not
 * — no signal, or our server down — the customer landed on Sign In holding
 * valid tokens, and signing in needs the connection they do not have.
 *
 * useLastKnownCode already does this for the code itself. This is the same
 * idea one level up: enough of the account to get past the door.
 *
 * ─── What it is not ──────────────────────────────────────────────────────
 *
 * Not authority. It is written only after the server has confirmed the
 * session, it is erased the moment a token is rejected, and nothing privileged
 * is decided from it — the role on it hides tabs, and every route that matters
 * is checked on the server against the token.
 */
const CACHED_USER_KEY = 'netlink.session.user';

/**
 * Whether the server rejected the token, as opposed to failing to answer.
 *
 * Reads the status as well as the code because the two travel separately:
 * ApiError carries both, and a caller constructing one by hand — a test, or a
 * future wrapper — may set only one.
 */
function rejectedToken(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const e = error as { status?: number; code?: string };
  return e.status === 401 || e.code === 'UNAUTHORIZED' || e.code === 'TOKEN_EXPIRED';
}

async function rememberUser(user: User): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
  } catch {
    // Best effort. Failing to cache must never fail a sign-in; the cost is
    // that the next cold start without a network shows Sign In, which is
    // exactly where we were before this existed.
  }
}

async function forgetUser(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CACHED_USER_KEY);
  } catch {
    // As above.
  }
}

async function rememberedUser(): Promise<User | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as User;
    // A shape check, not validation. The thing that can realistically be in
    // here is a profile written by an older version of the app, and a missing
    // id or role would crash a screen rather than degrade it.
    return parsed && parsed.id && parsed.role ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Restores the session on launch and keeps the store in step with the token
 * store. Mounted once, at the root.
 *
 * Before this existed the app dropped every user back on Sign In at each cold
 * start, because nothing persisted past the in-memory zustand store.
 */
export function useSessionBootstrap(): void {
  const signIn = useSession((s) => s.signIn);
  const signOut = useSession((s) => s.signOut);
  const setHydrated = useSession((s) => s.setHydrated);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const tokens = await loadTokens();
        if (!tokens) {
          // No tokens means no session, so a cached profile is stale by
          // definition. Cleared rather than left behind, or signing out on one
          // device and reinstalling on another shows the old name.
          await forgetUser();
          return;
        }

        // Also proves the token still works. A REJECTED one is handled
        // elsewhere and deliberately: http.ts clears the tokens and fires the
        // auth-failure listener below, which signs out and empties the cache.
        const profile = await api.me.profile();
        if (cancelled) return;

        const user = toUser(profile);
        signIn(user);
        void rememberUser(user);
      } catch (error) {
        if (__DEV__) console.warn('[netlink] session restore failed', error);

        // A rejected token is the one failure that really does end the
        // session, and it must not reach the fallback below.
        //
        // http.ts already handles it — it clears the tokens and fires the
        // auth-failure listener, which signs out and erases the cache — but
        // that listener's erase is asynchronous and this catch is running at
        // the same time. Without this check the two race, and the race is
        // winnable by the wrong side: we would read the cache a moment before
        // it is cleared and sign a rejected session back in.
        //
        // Found by a test that expected signing out and got a restored user.
        if (rejectedToken(error)) {
          if (!cancelled) signOut();
          await forgetUser();
          return;
        }

        // Everything else is a 500, a timeout, or no network at all. None of
        // those mean the session is over, and this is an app opened from
        // captive portals by people whose internet is unreliable — so fall
        // back to who we last knew they were rather than showing Sign In,
        // which needs the connection they have just demonstrated they do not
        // have.
        const cached = await rememberedUser();
        if (cancelled) return;

        if (cached) signIn(cached);
        else signOut();
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [signIn, signOut, setHydrated]);

  // A token the server rejected. The cached profile goes with it — it is a
  // convenience for an unreachable network, never a way to stay signed in
  // after being signed out.
  useEffect(
    () =>
      onAuthFailure(() => {
        signOut();
        void forgetUser();
        queryClient.clear();
      }),
    [signOut],
  );

  /**
   * Package names, notification bodies, FAQ answers and payment instructions
   * are localised by the *server*, per `Accept-Language`. Cached responses are
   * therefore language-specific, and switching language has to throw them away
   * — otherwise the chrome flips to Arabic while every server-supplied string
   * stays in English.
   */
  useEffect(() => {
    const onLanguageChanged = () => void queryClient.invalidateQueries();
    i18n.on('languageChanged', onLanguageChanged);
    return () => i18n.off('languageChanged', onLanguageChanged);
  }, []);
}

/** True when the server answered with a challenge rather than a session. */
export function isChallenge(result: AuthSession | OtpChallenge): result is OtpChallenge {
  return 'challengeId' in result;
}

export function useLogin() {
  const signIn = useSession((s) => s.signIn);

  return useMutation({
    mutationFn: ({ phone, password }: { phone: string; password: string }) =>
      api.auth.login(phone, password),
    onSuccess: (result) => {
      if (isChallenge(result)) return;
      const user = toUser(result.user);
      signIn(user);
      void rememberUser(user);
    },
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: (body: RegisterRequest) => api.auth.register(body),
  });
}

export function useVerifyOtp() {
  const signIn = useSession((s) => s.signIn);

  return useMutation({
    mutationFn: ({ challengeId, code }: { challengeId: string; code: string }) =>
      api.auth.verifyOtp(challengeId, code),
    onSuccess: (session) => {
      const user = toUser(session.user);
      signIn(user);
      void rememberUser(user);
    },
  });
}

export function useResendOtp() {
  return useMutation({ mutationFn: (challengeId: string) => api.auth.resendOtp(challengeId) });
}

export function useForgotPassword() {
  return useMutation({ mutationFn: (phone: string) => api.auth.forgotPassword(phone) });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (body: { challengeId: string; code: string; newPassword: string }) =>
      api.auth.resetPassword(body),
  });
}

export function useLogout() {
  const signOut = useSession((s) => s.signOut);
  const client = useQueryClient();

  return useMutation({
    mutationFn: () => api.auth.logout(),
    // Runs on failure too: if the revocation call fails the user still expects
    // to be signed out, and the tokens are cleared locally regardless.
    onSettled: () => {
      signOut();
      void forgetUser();
      // The code is a credential, and it outlives the query cache because it
      // is on disk. Without this the next account to sign in on this phone is
      // shown the previous one's code.
      void forgetCode();
      client.clear();
    },
  });
}
