import type { CreateOrderRequest } from '../../shared/api/contract';

/**
 * Turning "add to my balance" into the request the server reads.
 *
 * ─── Why this is not inline in the screen ────────────────────────────────
 *
 * Because the bug it exists to prevent lived in exactly this expression, and
 * for months nothing could see it. The server has read `topUp` on
 * POST /v1/orders since the order handler was written; CreateOrderRequest
 * never declared the field, so no screen could send it, and every purchase
 * silently started a new card with a new code instead of adding to the one
 * the customer had.
 *
 * Nothing failed. There was no error to find — the request was valid, the
 * order succeeded, a card came back. The only trace was in the data: one
 * account with nine cards and 6.5 GB stranded across seven unused codes,
 * every one of them bought by pressing a button labelled "top up".
 *
 * A pure function can be asserted on. A spread inside JSX cannot.
 */
export interface Choice {
  packageId: string;
  paymentMethod: string;

  /** What the customer picked on the checkout screen. */
  addingToBalance: boolean;

  /**
   * The customer was offered the choice and picked "a separate code, for
   * someone else".
   *
   * Not derivable from `addingToBalance`. A first purchase is also not adding
   * to a balance — there is no balance — and it is not a gift. Sending one
   * for the other would mark every customer's first card as claimable by
   * anybody who learned the code.
   */
  forSomeoneElse: boolean;

  /**
   * The card they were shown a total for, or null if they hold none.
   *
   * Null is not an edge case to tidy away: it is every first purchase.
   */
  cardId: string | null;
}

export function toOrderRequest(choice: Choice): CreateOrderRequest {
  const req: CreateOrderRequest = {
    packageId: choice.packageId,
    paymentMethod: choice.paymentMethod,
  };

  // Both fields or neither.
  //
  // topUpCardId alone is ignored by the server. topUp alone lets it choose
  // the card itself — usually the same one, but a voucher claimed between
  // the preview and the tap makes it a different one, and the customer would
  // have been shown a total for a card that was never touched.
  if (choice.addingToBalance && choice.cardId) {
    req.topUp = true;
    req.topUpCardId = choice.cardId;
  } else if (choice.forSomeoneElse) {
    // Only on the else branch, so the two can never both be sent. The server
    // drops the gift flag when a top-up is present anyway — orders.Create
    // does `req.ForSomeoneElse && !req.TopUp` — but a request that states two
    // contradictory things and relies on the far end to pick is a request
    // that will eventually be read by something that picks differently.
    req.forSomeoneElse = true;
  }

  // Note what is NOT here: `topUp: false`. The server defaults it, and saying
  // it out loud would record an intention the customer never expressed — they
  // declined a top-up, which is not the same as asking for one to be off.
  return req;
}
