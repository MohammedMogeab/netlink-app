import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, toDistribution, toInventoryGroup } from '../api';
import type {
  ContactMatch,
  ContactMatchRequest,
  DistributeRequest,
  TopUpRequest,
} from '../api';
import { batched, readContacts, type MatchedContact } from '../contacts/contacts';
import { keys } from './keys';

export function useSupplierSummary() {
  return useQuery({
    queryKey: keys.supplier.summary,
    queryFn: () => api.supplier.summary(),
    staleTime: 30_000,
  });
}

export function useWallet() {
  return useQuery({
    queryKey: keys.supplier.wallet,
    queryFn: () => api.supplier.wallet(),
    staleTime: 15_000,
  });
}

export function useTopUpWallet() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (body: TopUpRequest) => api.supplier.topUp(body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.supplier.all }),
  });
}

export function useInventory() {
  return useQuery({
    queryKey: keys.supplier.inventory,
    queryFn: () => api.supplier.inventory(),
    select: (rows) => rows.map(toInventoryGroup),
  });
}

export function useBuyInventory() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({ packageId, quantity }: { packageId: string; quantity: number }) =>
      api.supplier.buyInventory(packageId, quantity),
    // Stock, wallet and the dashboard headline all move together.
    onSuccess: () => client.invalidateQueries({ queryKey: keys.supplier.all }),
  });
}

/**
 * Sends vouchers. The request returns as soon as the server has queued the
 * job — delivery itself happens on the backend, so the supplier's handset is
 * never asked to open WhatsApp or the SMS composer.
 *
 * The response is the only place the voucher passwords appear, so the success
 * screen must render them from this result rather than refetching.
 */
export function useDistribute() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (body: DistributeRequest) => api.supplier.distribute(body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.supplier.all }),
  });
}

export function useDistributions(status?: string) {
  return useQuery({
    queryKey: keys.supplier.distributions(status),
    queryFn: () => api.supplier.distributions({ status }),
    select: (page) => page.items.map(toDistribution),
  });
}

/**
 * One delivery, polled while it is still in flight so the sales list stops
 * saying "queued" without the user pulling to refresh.
 */
export function useDistribution(id: string | undefined) {
  return useQuery({
    queryKey: keys.supplier.distribution(id ?? ''),
    queryFn: () => api.supplier.distribution(id as string),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'queued' || status === 'sent' ? 3000 : false;
    },
  });
}

export function useResendDistribution() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.supplier.resend(id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.supplier.all }),
  });
}

export function useSupplierCustomers(search?: string) {
  return useQuery({
    queryKey: keys.supplier.customers(search),
    queryFn: () => api.supplier.customers({ search }),
    select: (page) => page.items,
  });
}

export function useSupplierReport(from: string, to: string, granularity: 'day' | 'week' | 'month' = 'day') {
  return useQuery({
    queryKey: keys.supplier.report(from, to),
    queryFn: () => api.supplier.report(from, to, granularity),
    staleTime: 5 * 60_000,
  });
}

/**
 * Matches the supplier's address book against NetLink accounts. Raw numbers
 * never leave the device — the caller hashes first; see `hashPhone`.
 */
export function useMatchContacts() {
  return useMutation({
    mutationFn: (body: ContactMatchRequest) => api.supplier.matchContacts(body),
  });
}

/**
 * Read the address book, hash every number, and ask the server which of them
 * have NetLink accounts.
 *
 * ─── Why this is a mutation and not a query ──────────────────────────────
 *
 * It has a side effect the customer must consciously cause: a permission
 * prompt. A query runs on mount and on every refocus, which would mean the
 * system dialog appearing because somebody navigated — exactly the behaviour
 * that gets an app rejected for contact access.
 *
 * ─── Batched, because the server bounds the request ──────────────────────
 *
 * At most 500 hashes per call. A real address book is usually under that; a
 * large one is split rather than refused, and the matches are merged.
 */
export function useSyncContacts() {
  return useMutation({
    mutationFn: async (): Promise<MatchedContact[]> => {
      const contacts = await readContacts();
      if (contacts.length === 0) return [];

      const byHash = new Map(contacts.map((c) => [c.phoneHash, c]));
      const known = new Map<string, ContactMatch>();

      for (const group of batched(contacts)) {
        const { matches } = await api.supplier.matchContacts({
          phoneHashes: group.map((c) => c.phoneHash),
        });
        for (const m of matches) known.set(m.phoneHash, m);
      }

      // Merged back onto the device entries. The server answers about hashes
      // and knows nothing else; the name and number stay here, which is the
      // whole point of hashing them in the first place.
      return [...byHash.values()].map((c) => {
        const match = known.get(c.phoneHash);
        return {
          ...c,
          isNetLinkUser: match?.isNetLinkUser ?? false,
          // Only present when that customer allowed being named. Most will
          // not have, so the address-book name is what is shown.
          displayName: match?.displayName || c.name,
        };
      });
    },
  });
}
