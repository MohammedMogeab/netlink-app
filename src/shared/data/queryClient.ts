import { QueryClient, type QueryClientConfig } from '@tanstack/react-query';
import { ApiError } from '../api';

/**
 * Cache policy, tuned for Yemen rather than for a fast office connection.
 *
 * Connectivity here is intermittent and metered, so the defaults lean towards
 * showing something slightly stale over showing a spinner, and towards not
 * re-fetching on every screen focus. Individual hooks tighten this where
 * freshness genuinely matters — the live session, an order being paid.
 */
const config: QueryClientConfig = {
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: (failureCount, error) => {
        // The http layer already retried transient failures; anything that
        // reaches here and is not transient will not improve by asking again.
        if (error instanceof ApiError && !error.isTransient) return false;
        return failureCount < 1;
      },
    },
    mutations: {
      // Never automatic. A retried payment must go through an idempotency key,
      // and that is the caller's decision, not the cache's.
      retry: false,
    },
  },
};

export const queryClient = new QueryClient(config);
