/**
 * The seam between screens and the network.
 *
 * Screens import from here and nothing else — never `../api` directly, and
 * never `../mock/data`. Every hook returns TanStack Query's usual
 * `{ data, isPending, isError, error, refetch }`, so loading and failure are
 * states the screen has to handle rather than cases it can forget.
 */
export { queryClient } from './queryClient';
export { keys } from './keys';

export * from './useAuth';
export * from './useCatalogue';
export * from './useCards';
export * from './useMe';
export * from './useSupplier';
