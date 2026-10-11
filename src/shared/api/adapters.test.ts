import { toPackage } from './adapters';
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
