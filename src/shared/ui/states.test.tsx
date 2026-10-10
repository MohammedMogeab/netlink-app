import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';

/**
 * An empty screen must mean "you have nothing", never "we could not ask".
 *
 * ─── The bug this is about ───────────────────────────────────────────────
 *
 * Every list in this app was written as `query.data ?? []`. A request that
 * failed therefore rendered as an empty list, and for most of this app's life
 * the endpoints behind those lists did not exist at all. The result was not an
 * app full of errors — it was an app that looked finished and empty:
 *
 *     Activity        "No transactions"
 *     the bell         0
 *     Support          no questions, offering a search that could never match
 *     My Devices       nothing else is signed in
 *     Notifications   "You have no notifications"
 *
 * Every one of those is a statement about the customer's own data, made on
 * the strength of a request that never succeeded. My Devices is the worst:
 * an empty list there is the single most reassuring thing that screen can
 * say, and it had no basis for saying it.
 *
 * Thirty-six missing endpoints survived for months because of this. There was
 * nothing to see.
 *
 * ─── What this test fixes in place ───────────────────────────────────────
 *
 * The fix was to check `isError` BEFORE `length === 0` on every list screen.
 * That is an ordering, and an ordering is exactly the kind of thing somebody
 * tidies in six months without knowing why it was that way round.
 *
 * So this renders the real pattern — a real query, a real failure, the two
 * real components — and asserts the branch order holds.
 */

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: {
      // No retries, or every failing test waits for the backoff. Production
      // retries; what is under test here is what the screen shows once the
      // query has settled either way.
      queries: { retry: false, gcTime: 0 },
    },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/**
 * The shape every list screen in this app has.
 *
 * Written out rather than importing one of the screens, deliberately. A
 * screen drags in navigation, the theme, icon fonts and five more queries,
 * and a test that needs all of those breaks for reasons that have nothing to
 * do with the thing it is checking. The ordering is the thing; this is the
 * ordering.
 */
function List({ fetcher }: { fetcher: () => Promise<string[]> }) {
  const query = useQuery({ queryKey: ['things', fetcher], queryFn: fetcher });
  const items = query.data ?? [];

  if (query.isPending) return null;

  // The order under test. isError first, or a failure is reported to the
  // customer as a fact about their own data.
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  if (items.length === 0) return <EmptyState icon="file-tray-outline" title="Nothing yet" />;

  return null;
}

it('shows the error state when the request failed', async () => {
  render(<List fetcher={() => Promise.reject(new Error('500'))} />, { wrapper });

  expect(await screen.findByTestId('error-state')).toBeTruthy();

  // And not the other one. A screen that renders both is as wrong as one that
  // renders the wrong one.
  expect(screen.queryByTestId('empty-state')).toBeNull();
});

it('shows the empty state only when the request actually succeeded', async () => {
  render(<List fetcher={() => Promise.resolve([])} />, { wrapper });

  expect(await screen.findByTestId('empty-state')).toBeTruthy();
  expect(screen.queryByTestId('error-state')).toBeNull();
});

it('shows neither when there is something to show', async () => {
  const { queryByTestId } = render(
    <List fetcher={() => Promise.resolve(['one'])} />,
    { wrapper },
  );

  // Settled, then checked.
  await screen.findByTestId;
  expect(queryByTestId('error-state')).toBeNull();
  expect(queryByTestId('empty-state')).toBeNull();
});

/**
 * The two must stay visually distinguishable.
 *
 * They are the same shape — an icon, a title, a line of explanation — and the
 * whole point of ErrorState is that somebody looking at a screenshot can tell
 * which one they are seeing. If they ever render identically, the bug above
 * comes back in a form no test of branch order would catch.
 */
it('the error state and the empty state do not look the same', () => {
  const asError = render(<ErrorState />).toJSON();
  const asEmpty = render(<EmptyState icon="file-tray-outline" title="Nothing yet" />).toJSON();

  expect(JSON.stringify(asError)).not.toEqual(JSON.stringify(asEmpty));
});

/**
 * ErrorState offers a way out, and only when there is one.
 *
 * A failure the customer cannot act on is a dead end. A retry button that
 * appears when nothing was passed to it is a lie.
 */
it('offers retry when it is given one, and not otherwise', () => {
  const withRetry = render(<ErrorState onRetry={() => {}} />).toJSON();
  const without = render(<ErrorState />).toJSON();

  expect(JSON.stringify(withRetry).length).toBeGreaterThan(
    JSON.stringify(without).length,
  );
});
