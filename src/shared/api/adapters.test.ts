import { toNetworkSession, toPackage } from './adapters';
import type { ApiPackage } from './contract';

/**
 * A package exactly as the server sends one, minus the icon.
 *
 * This is not a hypothetical: every package on staging has an empty
 * icon_type column, and the server declares the field `omitempty`, so the
 * key is absent from the JSON altogether.
 */
function apiPackage(overrides: Partial<ApiPackage> = {}): ApiPackage {
  return {
    id: 'ca7b0a1e-0000-0000-0000-000000000001',
    name: '1 GB',
    price: { amount: 150000, currency: 'YER' },
    dataLimitBytes: 1073741824,
    timeLimitSeconds: 0,
    validitySeconds: 2592000,
    uploadBps: 2000000,
    downloadBps: 4000000,
    isActive: true,
    sortOrder: 0,
    ...overrides,
  };
}

describe('toPackage', () => {
  it('gives a package with no icon one anyway', () => {
    // The bug this is here for: ICON[undefined] is undefined, an icon chip
    // with no name draws the circle and no glyph, and the packages list
    // showed a plain orange dot on every row. Nothing threw.
    expect(toPackage(apiPackage()).iconType).toBe('basic');
  });

  it('keeps the icon the server did send', () => {
    expect(toPackage(apiPackage({ iconType: 'mega' })).iconType).toBe('mega');
  });

  it('falls back when the server sends an icon this version does not know', () => {
    // A newer server adding a fifth icon must not blank the row on an older
    // app. The wrong symbol is recoverable; a hole in the list is not.
    const unknown = { iconType: 'quantum' } as unknown as Partial<ApiPackage>;
    expect(toPackage(apiPackage(unknown)).iconType).toBe('basic');
  });

  it('does not treat the empty string as an icon', () => {
    // What a server without omitempty would send, and the shape most likely
    // to slip through a looser check than the one in iconTypeOf.
    const empty = { iconType: '' } as unknown as Partial<ApiPackage>;
    expect(toPackage(apiPackage(empty)).iconType).toBe('basic');
  });
});

/**
 * Coverage that spends the balance faster than standard.
 *
 * ─── Why the "no fields" case has its own test ───────────────────────────
 *
 * Because the phone and the API are released separately, and a phone newer
 * than the server is the ordinary state for weeks after a store release —
 * people update when they update. A build that read a missing weight as
 * anything other than "nothing unusual" would show every customer in the
 * country a warning about coverage that costs normal money.
 */
describe('toNetworkSession and what coverage costs', () => {
  const base = {
    sessionId: 's1',
    cardId: 'c1',
    networkName: 'شبكة المرتفعات',
    routerId: 'r1',
    startedAt: '2026-11-17T09:00:00Z',
    inputOctets: 1_000_000,
    outputOctets: 500_000,
    sessionSeconds: 300,
    uploadBps: 2_000_000,
    downloadBps: 4_000_000,
  };

  it('says nothing when the server sent no weight', () => {
    const s = toNetworkSession(base as never);

    expect(s.costsMore).toBe(false);
    expect(s.costMultiplier).toBe(1);
    expect(s.dataLeftHereMb).toBeNull();
  });

  it('says nothing at an operator charging the standard rate', () => {
    const s = toNetworkSession({ ...base, costWeightBps: 10000 } as never);
    expect(s.costsMore).toBe(false);
  });

  it('warns, and says by how much, where coverage costs more', () => {
    // 340 against a standard of 150 is 2.2666x — المرتفعات's real position.
    const s = toNetworkSession({
      ...base,
      costWeightBps: 22666,
      dataLeftHere: 441_189_446,
    } as never);

    expect(s.costsMore).toBe(true);
    expect(s.costMultiplier).toBeCloseTo(2.27, 2);

    // What the customer can really use here, not what the balance says.
    //
    // 441, not 420: bytesToMb is decimal (10^6), matching the server, which
    // prices and reports everything against 10^9 bytes per gigabyte because
    // that is what the operator agreements say.
    expect(s.dataLeftHereMb).toBe(441);
  });

  it('treats cheaper-than-standard coverage as unremarkable', () => {
    // A weight below 1.0 means the balance lasts LONGER. True, and not
    // something to interrupt somebody with — there is nothing to act on.
    const s = toNetworkSession({ ...base, costWeightBps: 6666 } as never);
    expect(s.costsMore).toBe(false);
  });
});
