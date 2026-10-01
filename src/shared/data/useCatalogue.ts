import { useMutation, useQuery } from '@tanstack/react-query';
import { api, toPackage, toPaymentMethod } from '../api';
import type { QuoteRequest } from '../api';
import { useSession } from '../store/session';
import { keys } from './keys';

/**
 * The package list. Wholesale prices only come back for suppliers, so the role
 * is part of the cache key — otherwise a supplier signing out and a customer
 * signing in would see the wrong prices from cache.
 */
export function usePackages() {
  const role = useSession((s) => s.user?.role ?? 'customer');

  return useQuery({
    queryKey: keys.catalogue.packages(role),
    queryFn: () => api.catalogue.packages(role),
    select: (rows) => rows.map(toPackage),
    // Prices change rarely, and this is the first thing on the Packages tab.
    staleTime: 10 * 60_000,
  });
}

export function usePackage(id: string) {
  const role = useSession((s) => s.user?.role ?? 'customer');

  return useQuery({
    queryKey: keys.catalogue.package(id),
    queryFn: () => api.catalogue.package(id),
    select: toPackage,
    staleTime: 10 * 60_000,
    enabled: Boolean(id),
  });
}

export function usePaymentMethods() {
  return useQuery({
    queryKey: keys.catalogue.paymentMethods,
    queryFn: () => api.catalogue.paymentMethods(),
    select: (rows) => rows.map(toPaymentMethod),
    staleTime: 10 * 60_000,
  });
}

/**
 * Prices the custom-package slider. A mutation rather than a query because the
 * result is a commitment with an expiry, not a cacheable fact — and because we
 * only want it to fire when the user settles on a value, not on every frame of
 * the drag.
 */
export function useQuote() {
  return useMutation({ mutationFn: (body: QuoteRequest) => api.catalogue.quote(body) });
}

/**
 * Vanity code check for the "NL…" field. Debounce the input before passing it
 * in; `enabled` guards the obviously-too-short cases so we do not ask the
 * server about "NL".
 */
export function useCodeAvailability(code: string) {
  const normalised = code.trim().toUpperCase();

  return useQuery({
    queryKey: keys.catalogue.codeAvailability(normalised),
    queryFn: () => api.catalogue.checkCode(normalised),
    enabled: normalised.length >= 6,
    staleTime: 30_000,
    retry: false,
  });
}
