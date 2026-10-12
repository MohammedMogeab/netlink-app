import { toOrderRequest } from './topUpChoice';

/**
 * The flag that was never sent.
 *
 * ─── What this is about ──────────────────────────────────────────────────
 *
 * The server has read `topUp` on POST /v1/orders since the order handler was
 * written, and the whole top-up path behind it is built and tested: the
 * balance carries over, the expiry extends, the vanity part of the code
 * survives, the old card is retired.
 *
 * CreateOrderRequest did not declare the field. So no screen could send it,
 * `topUp` defaulted to false on every order ever placed, and every purchase
 * produced a brand new card with a brand new code.
 *
 * The damage is measurable rather than theoretical. One account on staging:
 *
 *     9 cards · 0 top-ups · 6.5 GB stranded across 7 unused codes
 *
 * all of it bought by pressing a button labelled "شحن رصيد".
 *
 * These tests pin the request body, because that is the only place the bug
 * ever existed. Everything either side of it already worked.
 */
describe('what the app asks the server for', () => {
  const base = { packageId: 'pkg-1', paymentMethod: 'manual' };

  it('asks for a top-up when the customer chose to add to their balance', () => {
    const got = toOrderRequest({ ...base, addingToBalance: true, forSomeoneElse: false, cardId: 'card-9' });

    expect(got.topUp).toBe(true);
    expect(got.topUpCardId).toBe('card-9');
  });

  it('does not ask for one when the customer wants a separate code', () => {
    const got = toOrderRequest({ ...base, addingToBalance: false, forSomeoneElse: true, cardId: 'card-9' });

    // Absent, not false. The server defaults it, and sending `topUp: false`
    // would state an intention where the customer only declined one.
    expect(got.topUp).toBeUndefined();
    expect(got.topUpCardId).toBeUndefined();
  });

  it('names the card, so the total shown is the card topped up', () => {
    // Without the id the server picks the active card, or the newest unused
    // one. That is usually the same card — but a voucher claimed between the
    // preview and the tap would make it a different one, and the customer
    // would have been shown "700 MB + 1 GB" for a card that was not touched.
    const got = toOrderRequest({ ...base, addingToBalance: true, forSomeoneElse: false, cardId: 'card-9' });

    expect(got.topUpCardId).toBe('card-9');
  });

  it('cannot ask for a top-up with no card to top up', () => {
    // A first purchase. There is no card, so there is no choice to make, and
    // an order naming a card that does not exist is refused by the server
    // with an error the customer cannot act on.
    const got = toOrderRequest({ ...base, addingToBalance: true, forSomeoneElse: false, cardId: null });

    expect(got.topUp).toBeUndefined();
    expect(got.topUpCardId).toBeUndefined();
  });

  // ─── Buying for somebody else ──────────────────────────────────────────
  //
  // The second half of the same screen. Picking "a separate code, for someone
  // else" has two consequences on the server that the buyer cannot undo, and
  // both of them hang off this one field.

  it('says the code is a gift when the customer chose a separate one', () => {
    const got = toOrderRequest({ ...base, addingToBalance: false, forSomeoneElse: true, cardId: 'card-9' });

    expect(got.forSomeoneElse).toBe(true);
    expect(got.topUp).toBeUndefined();
  });

  it('does not call a first purchase a gift', () => {
    // The regression that matters most here. A customer with no card is also
    // "not adding to a balance", and deriving the gift flag from that would
    // mark every first card in the system as claimable by anybody who read
    // the code over the customer's shoulder.
    const got = toOrderRequest({ ...base, addingToBalance: false, forSomeoneElse: false, cardId: null });

    expect(got.forSomeoneElse).toBeUndefined();
  });

  it('never sends a top-up and a gift together', () => {
    // Contradictory on its face: a top-up adds to the buyer's own balance, so
    // there is nothing to give away. The server drops the gift in this case,
    // but a request that says two opposite things is one bad merge away from
    // being resolved the other way.
    const got = toOrderRequest({ ...base, addingToBalance: true, forSomeoneElse: true, cardId: 'card-9' });

    expect(got.topUp).toBe(true);
    expect(got.forSomeoneElse).toBeUndefined();
  });

  it('still sends the package and the payment method', () => {
    // The regression that would hide all of the above: a request shaped
    // correctly around topUp and missing the two fields that were always
    // required.
    const got = toOrderRequest({ ...base, addingToBalance: true, forSomeoneElse: false, cardId: 'card-9' });

    expect(got.packageId).toBe('pkg-1');
    expect(got.paymentMethod).toBe('manual');
  });
});
