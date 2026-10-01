import { useEffect } from 'react';
import i18n from 'i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, loadTokens, onAuthFailure, toUser } from '../api';
import type { AuthSession, OtpChallenge, RegisterRequest } from '../api';
import { useSession } from '../store/session';
import { queryClient } from './queryClient';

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
        if (!tokens) return;
        // Also proves the token still works; a rejected one clears itself in
        // the http layer and trips the auth-failure listener below.
        const profile = await api.me.profile();
        if (!cancelled) signIn(toUser(profile));
      } catch (error) {
        if (__DEV__) console.warn('[netlink] session restore failed', error);
        if (!cancelled) signOut();
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [signIn, signOut, setHydrated]);

  useEffect(
    () =>
      onAuthFailure(() => {
        signOut();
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
      if (!isChallenge(result)) signIn(toUser(result.user));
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
    onSuccess: (session) => signIn(toUser(session.user)),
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
      client.clear();
    },
  });
}
