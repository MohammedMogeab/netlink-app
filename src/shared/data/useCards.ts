import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { api, toAccessCode, toNetworkSession, toPlan } from '../api';
import type { ApiCard, ApiOrder, CreateOrderRequest } from '../api';
import { keys } from './keys';

/**
 * The card behind the Home balance card, already flattened into the `Plan`
 * shape the UI speaks. Returns `plan: null` when the user has never bought —
 * the empty state, not an error.
 */
export function useActivePlan() {
  const query = useQuery({
    queryKey: keys.cards.active,
    queryFn: () => api.cards.active(),
    // Usage moves constantly; a minute-old figure on Home is misleading.
    staleTime: 20_000,
    refetchInterval: 60_000,
  });

  return {
    ...query,
    plan: query.data?.card && query.data.usage ? toPlan(query.data.card, query.data.usage) : null,
    card: query.data?.card ?? null,
    usage: query.data?.usage ?? null,
    accessCode: query.data?.card ? toAccessCode(query.data.card) : null,
  };
}

export function useCards(status?: string) {
  return useQuery({
    queryKey: keys.cards.list(status),
    queryFn: () => api.cards.list({ status }),
    select: (page) => page.items,
  });
}

export function useCard(id: string) {
  return useQuery({
    queryKey: keys.cards.detail(id),
    queryFn: () => api.cards.get(id),
    enabled: Boolean(id),
  });
}

export function useCardUsage(id: string) {
  return useQuery({
    queryKey: keys.cards.usage(id),
    queryFn: () => api.cards.usage(id),
    enabled: Boolean(id),
    staleTime: 20_000,
  });
}

/* ------------------------------------------------------------------ */
/* Code management                                                     */
/* ------------------------------------------------------------------ */

const LAST_CODE_KEY = 'netlink.lastKnownCode';

/**
 * Remembers the current code on the device.
 *
 * There is no password — the code is the whole credential — so the customer
 * needs it at exactly the moment they have no connectivity: standing in front
 * of a captive portal with no data left. Keeping a local copy means the voucher
 * screen still works with the network down.
 */
export async function rememberCode(card: ApiCard): Promise<void> {
  await AsyncStorage.setItem(LAST_CODE_KEY, card.loginId);
}

/**
 * Removes it. Called on sign-out.
 *
 * It has to be, and for six weeks it was not. Signing out cleared the tokens,
 * the cached user and the query cache, but not this — so the next person to
 * sign in on the same phone opened My Code and was shown the previous
 * account's code, which, as the comment above says, IS the credential. On a
 * shared phone that is somebody else's internet, handed over by the app.
 */
export async function forgetCode(): Promise<void> {
  try {
    await AsyncStorage.removeItem(LAST_CODE_KEY);
  } catch {
    // Best effort, like forgetUser. A failure here must not block a sign-out:
    // being unable to leave is worse than a stale code, and the user would
    // have no way to try again.
  }
}

/** The last code we saw, for rendering before the network answers. */
export function useLastKnownCode(): string | null {
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(LAST_CODE_KEY).then((value) => {
      if (!cancelled) setCode(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return code;
}

/**
 * Adds a voucher bought by someone else — the supplier-SMS and gift cases.
 * No password: the code is the credential, so that is all it takes.
 */
export function useClaimCard() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (loginId: string) => api.cards.claim(loginId),
    // `card`, not the result itself. The server answers `{ card, alsoHeld }`,
    // and this read `.loginId` straight off the envelope — undefined, which
    // AsyncStorage.setItem refuses because it is not a string. A claim that
    // succeeded on the server threw on the way back.
    onSuccess: (result) => {
      void rememberCode(result.card);
      client.invalidateQueries({ queryKey: keys.cards.all });
    },
  });
}

/**
 * Issues a new code for the same balance. The recovery path when a code leaks
 * — without it a compromised code is unfixable, since one session per card
 * means whoever has it can keep the owner offline.
 */
export function useRotateCode() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (cardId: string) => api.cards.rotateCode(cardId),
    onSuccess: (card) => {
      void rememberCode(card);
      client.invalidateQueries({ queryKey: keys.cards.all });
    },
  });
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export function useCreateOrder() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (body: CreateOrderRequest) => api.orders.create(body),
    onSuccess: (order) => {
      client.setQueryData(keys.orders.detail(order.id), order);
      client.invalidateQueries({ queryKey: keys.orders.list });
    },
  });
}

/** Terminal states stop the payment screen polling. */
const SETTLED: ApiOrder['status'][] = ['fulfilled', 'failed', 'cancelled', 'refunded'];

/**
 * Follows an order while it settles. The payment screen mounts this and does
 * nothing else — the polling stops by itself once the order reaches a terminal
 * state, so there is no interval to tear down by hand.
 */
export function useOrder(id: string | undefined, { poll = false } = {}) {
  const client = useQueryClient();

  const query = useQuery({
    queryKey: keys.orders.detail(id ?? ''),
    queryFn: () => api.orders.get(id as string),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      if (!poll) return false;
      const status = query.state.data?.status;
      return status && SETTLED.includes(status) ? false : 2000;
    },
    staleTime: 0,
  });

  useEffect(() => {
    const order = query.data;
    if (order?.status !== 'fulfilled') return;
    // A top-up changes the code, so the local copy has to be refreshed here —
    // this is the moment the old one stopped working.
    //
    // This read `order.cards[0]`, and the backend sends `cardId` rather than a
    // card, so `cards` is undefined and indexing it threw. In this hook, which
    // the payment screen polls — so it fired the instant an order became
    // fulfilled, before the success screen had mounted.
    //
    // Fetching the card rather than giving up on it: rememberCode is what puts
    // the code in local storage, and reading it with no internet is the whole
    // point of the app. Skipping it here would break that on the one path
    // where a code is first issued.
    const issued = order.cards?.[0];
    const cached = issued
      ? rememberCode(issued)
      : order.cardId
        ? api.cards.get(order.cardId).then(rememberCode)
        : Promise.resolve();

    // Swallowed: a failed cache refresh must not stop the lists updating. The
    // customer has paid and the card exists either way.
    void cached.catch(() => undefined).then(() => {
      client.invalidateQueries({ queryKey: keys.cards.all });
      client.invalidateQueries({ queryKey: keys.me.transactions() });
    });
  }, [query.data, client]);

  return query;
}

export function useCancelOrder() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.orders.cancel(id),
    onSuccess: (order) => client.setQueryData(keys.orders.detail(order.id), order),
  });
}

/* ------------------------------------------------------------------ */
/* Connect                                                             */
/* ------------------------------------------------------------------ */

/**
 * The live session for the Connect tab. Polls while the screen is open because
 * the whole point is watching consumption move; `null` means not connected,
 * which is a state the screen renders rather than an error.
 */
export function useNetworkSession({ poll = true } = {}) {
  const query = useQuery({
    queryKey: keys.network.session,
    queryFn: () => api.network.session(),
    refetchInterval: poll ? 15_000 : false,
    staleTime: 5_000,
  });

  return {
    ...query,
    session: query.data?.session ? toNetworkSession(query.data.session) : null,
    raw: query.data?.session ?? null,
  };
}
