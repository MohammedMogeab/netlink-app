import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, toDistribution, toInventoryGroup } from '../api';
import type { ContactMatchRequest, DistributeRequest, TopUpRequest } from '../api';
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
