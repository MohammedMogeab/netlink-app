import { render, screen } from '@testing-library/react-native';

import { ConnectScreen } from './ConnectScreen';
import { useActivePlan, useNetworkSession } from '../../shared/data';
import type { NetworkSession } from '../../types';

/**
 * The banner that tells a customer why his balance is draining faster.
 *
 * ─── What it is for ──────────────────────────────────────────────────────
 *
 * A card holds a balance reckoned at the standard rate. At an operator whose
 * internet costs us more, one byte of real traffic spends more than one byte
 * of that balance — so a gigabyte bought at 150 buys 441 MB at an operator
 * charging 340.
 *
 * Weighting is switched on. Without this banner a customer standing at
 * شبكة المرتفعات watches his balance fall at more than twice the rate he is used
 * to, with nothing anywhere on the screen to tell him why, and the only
 * conclusion available to him is that he is being robbed.
 *
 * ─── Why it is tested by rendering and not by reading the adapter ────────
 *
 * adapters.test.ts already pins the three fields the adapter produces —
 * costsMore, costMultiplier, dataLeftHereMb — and those tests pass. They
 * passed while nobody had ever seen this banner on a screen.
 *
 * The thing that can break between a correct adapter and a customer being
 * told is the rendering condition. It reads
 *
 *     isConnected && session?.costsMore
 *
 * which is two conditions, one of them derived elsewhere, and either of them
 * silently going false shows the customer nothing at all. A banner that
 * fails by being absent is the kind that is never noticed: the screen still
 * looks right, and the only person who finds out is the customer who thinks
 * his data is being stolen.
 */

/*
  The banner's own words, read from the bundle the app reads.

  Hard-coding the English would pin this test to a language, and the app
  renders in whatever locale the device reports — in the test environment
  that is not English. Worse, an English literal here would keep passing
  after somebody edits the Arabic, which is the language almost every
  customer of this product actually sees.

  So the expected string comes from the same file the screen renders from.
  Change the wording and this follows; delete the key and this fails, which
  is the correct outcome for a test about whether a customer is told
  something.
*/
import ar from '../../shared/i18n/locales/ar.json';

const BANNER_TITLE = ar.connect.costsMoreTitle;

jest.mock('../../shared/data', () => ({
  useNetworkSession: jest.fn(),
  useActivePlan: jest.fn(),
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
}));

const mockSession = useNetworkSession as jest.MockedFunction<typeof useNetworkSession>;
const mockPlan = useActivePlan as jest.MockedFunction<typeof useActivePlan>;

/** A live session, at an operator charging the standard rate. */
const ordinary: NetworkSession = {
  networkName: 'شبكة الوادي',
  bytesUsed: 256_000_000,
  seconds: 5040,
  costsMore: false,
  costMultiplier: 1,
  dataLeftHereMb: null,
};

/**
 * شبكة المرتفعات, whose real rate is 340 against a standard of 150.
 *
 * 22666 basis points, so a gigabyte of balance is worth 441 MB there. Both
 * numbers are his actual position on the fleet, not figures chosen to make
 * a test read well.
 */
const dearer: NetworkSession = {
  ...ordinary,
  networkName: 'شبكة المرتفعات',
  costsMore: true,
  costMultiplier: 2.2666,
  dataLeftHereMb: 441,
};

function connectedAt(session: NetworkSession | null) {
  mockSession.mockReturnValue({ session } as never);
  mockPlan.mockReturnValue({ accessCode: { code: 'NLAHMED7X9K2MNPQ' } } as never);
}

beforeEach(() => jest.clearAllMocks());

describe('being told that data costs more here', () => {
  it('warns the customer, and says which network and by how much', () => {
    connectedAt(dearer);
    render(<ConnectScreen />);

    // The three things the customer needs, and nothing is useful alone:
    // that something is different, where, and by how much.
    expect(screen.getByText(BANNER_TITLE)).toBeTruthy();

    // getAllByText, not getByText: the operator is named twice on this
    // screen — once in the banner's sentence and once as the network the
    // session card says you are on. Both are correct, and insisting on one
    // would make this test fail for a reason that has nothing to do with
    // the customer being warned.
    expect(screen.getAllByText(/المرتفعات/).length).toBeGreaterThan(0);

    // Rounded to one decimal where it is shown, so 2.2666 reads as 2.3.
    expect(screen.getByText(/2\.3/)).toBeTruthy();
  });

  it('says what the balance is actually worth where he is standing', () => {
    connectedAt(dearer);
    render(<ConnectScreen />);

    // 441 MB, not the 1,000 his balance says. This is the number he can act
    // on — the multiplier alone is arithmetic he should not have to do while
    // deciding whether to keep watching a video.
    expect(screen.getByText(/441/)).toBeTruthy();
  });

  it('says nothing at an operator charging the standard rate', () => {
    connectedAt(ordinary);
    render(<ConnectScreen />);

    // Most customers are in this case most of the time. A warning here would
    // be a permanent banner that means nothing, which is a banner nobody
    // reads by the time it does mean something.
    expect(screen.queryByText(BANNER_TITLE)).toBeNull();
  });

  it('says nothing when there is no session to be standing in', () => {
    connectedAt(null);
    render(<ConnectScreen />);

    // The condition is `isConnected && costsMore`, and isConnected is derived
    // from the session existing. Disconnected, there is no operator to warn
    // about and the card below it is not rendered either.
    expect(screen.queryByText(BANNER_TITLE)).toBeNull();
  });

  it('does not interrupt anybody where coverage is cheaper than standard', () => {
    // A weight below 1.0 means the balance lasts LONGER. True, welcome, and
    // not worth a warning card — there is nothing for the customer to do
    // about good news.
    connectedAt({
      ...ordinary,
      networkName: 'شبكة الوادي',
      costsMore: false,
      costMultiplier: 0.75,
      dataLeftHereMb: 1333,
    });
    render(<ConnectScreen />);

    expect(screen.queryByText(BANNER_TITLE)).toBeNull();
  });
});
