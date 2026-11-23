/**
 * The NetLink wire contract.
 *
 * This file is the single source of truth for what crosses the network. It is
 * mirrored by `docs/API.md` (written for the backend team) and implemented by
 * `mock-server/` so the app can run end to end before the real backend exists.
 * If you change a shape here, change all three.
 *
 * Naming follows the database in docs/Netlink_MikroTik_Architecture_Report.md
 * §14–§25 deliberately: a `card` is a card, `expireReason` is `expire_reason`,
 * and the three limits stay separate. The app's older, flatter view of the
 * world (`Plan`, `AccessCode` in src/types) is a *presentation* of these, not a
 * replacement — see `src/shared/api/adapters.ts`.
 *
 * Conventions:
 *  - JSON is camelCase. The database is snake_case; the API layer maps.
 *  - Money is `{ amount, currency }` where amount is an integer in minor units.
 *  - Timestamps are RFC 3339 UTC strings ("2026-09-21T08:14:00Z").
 *  - Byte counts are integers. Never send megabytes; the client formats.
 *  - Absent optional values are omitted, not sent as null, unless the null
 *    itself carries meaning (`expireReason: null` means "has not expired").
 */

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

export type CurrencyCode = 'YER';

export interface Money {
  /** Integer minor units. YER has no subunit in practice, so 1 = 1 rial. */
  amount: number;
  currency: CurrencyCode;
}

/** Sana'a and Aden run materially different exchange rates. See PRD §6. */
export type PricingRegion = 'sanaa' | 'aden';

export interface Page<T> {
  items: T[];
  /** Opaque. Pass back as `?cursor=` to fetch the next page. Absent = end. */
  nextCursor?: string;
}

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */

/**
 * Every non-2xx response carries this body. `code` is the contract — clients
 * branch on it and must never parse `message`, which is human-facing and
 * localised by `Accept-Language`.
 */
export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    /** Field-level validation failures, keyed by request field path. */
    details?: Record<string, string>;
    /** Echoed request id, for support tickets and log correlation. */
    requestId?: string;
    /** Seconds to wait, on RATE_LIMITED and OTP_THROTTLED. */
    retryAfter?: number;
  };
}

export type ApiErrorCode =
  // transport / generic
  | 'BAD_REQUEST'
  | 'VALIDATION_FAILED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'INTERNAL'
  | 'SERVICE_UNAVAILABLE'
  | 'UPGRADE_REQUIRED'
  // auth
  | 'INVALID_CREDENTIALS'
  | 'PHONE_ALREADY_REGISTERED'
  | 'PHONE_NOT_REGISTERED'
  | 'OTP_INVALID'
  | 'OTP_EXPIRED'
  | 'OTP_THROTTLED'
  | 'CHALLENGE_NOT_FOUND'
  | 'TOKEN_EXPIRED'
  | 'ACCOUNT_SUSPENDED'
  // The password was right, but this account does not belong in the app —
  // a NetLink team or operator login. It signs in on the web instead.
  | 'WRONG_CLIENT'
  // catalogue / ordering
  | 'PACKAGE_UNAVAILABLE'
  | 'QUOTE_EXPIRED'
  | 'CODE_TAKEN'
  | 'CODE_INVALID'
  | 'PAYMENT_METHOD_UNAVAILABLE'
  | 'PAYMENT_DECLINED'
  | 'PAYMENT_TIMEOUT'
  | 'INSUFFICIENT_BALANCE'
  | 'ORDER_NOT_FULFILLABLE'
  // cards
  | 'CARD_NOT_FOUND'
  | 'CARD_EXPIRED'
  | 'CARD_DISABLED'
  // supplier
  | 'INSUFFICIENT_WALLET_BALANCE'
  | 'INSUFFICIENT_INVENTORY'
  | 'DISTRIBUTION_FAILED'
  | 'RECIPIENT_UNREACHABLE';

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export type Role = 'customer' | 'supplier';

export interface AuthTokens {
  accessToken: string;
  /** Seconds until `accessToken` expires. The client refreshes early. */
  expiresIn: number;
  refreshToken: string;
  tokenType: 'Bearer';
}

export interface AuthSession extends AuthTokens {
  user: ApiUser;
}

/**
 * Returned whenever the server needs a one-time code before it will issue
 * tokens — registration, first login on a new device, password reset.
 */
export interface OtpChallenge {
  challengeId: string;
  /** Masked for display: "+9677••••567". Never the full number. */
  maskedPhone: string;
  expiresAt: string;
  /** Wrong attempts allowed before the challenge is burned. */
  attemptsRemaining: number;
  /** Seconds before `resend` is permitted. */
  resendAfter: number;
}

export interface RegisterRequest {
  fullName: string;
  /** E.164, always. The client normalises before sending. */
  phone: string;
  password: string;
  role: Role;
  /** Supplier registration only. */
  businessName?: string;
  city?: string;
  locale?: 'ar' | 'en';
}

export interface LoginRequest {
  phone: string;
  password: string;
  device: DeviceInfo;
}

/**
 * Sent with login so the server can name the entry in Profile → My Devices and
 * enforce the device limit. `installationId` is stable per app install.
 */
export interface DeviceInfo {
  installationId: string;
  name: string;
  platform: 'android' | 'ios' | 'web';
  osVersion: string;
  appVersion: string;
  pushToken?: string;
}

export interface VerifyOtpRequest {
  challengeId: string;
  code: string;
  device: DeviceInfo;
}

export interface ResetPasswordRequest {
  challengeId: string;
  code: string;
  newPassword: string;
}

/* ------------------------------------------------------------------ */
/* User                                                                */
/* ------------------------------------------------------------------ */

export interface ApiUser {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  avatarUrl?: string;
  role: Role;
  locale: 'ar' | 'en';
  region: PricingRegion;
  /** Supplier only. */
  businessName?: string;
  city?: string;
  createdAt: string;
  /**
   * What the customer asked to be told about.
   *
   * On the user because the app reads the profile on every cold start anyway.
   * A separate settings call would be a second round trip that can fail on a
   * bad connection, in an app whose customers are frequently on none at all.
   *
   * Not optional: false is the meaningful value, and an absent field would be
   * indistinguishable from "off" and render as on.
   */
  alerts: AlertPreferences;
}

export interface AlertPreferences {
  /** Warn when data is nearly gone. */
  lowBalance: boolean;
  /** Warn a few days before the plan ends. */
  expiry: boolean;
  /** Allow marketing in the bell. */
  promotions: boolean;
}

export interface UpdateProfileRequest {
  fullName?: string;
  email?: string;
  locale?: 'ar' | 'en';
  businessName?: string;
  city?: string;
  /**
   * Partial, like the rest of this request. Omitting it leaves all three
   * alone — a screen that edits a name must not turn off somebody's warnings.
   */
  alerts?: Partial<AlertPreferences>;
}

export interface ApiDevice {
  id: string;
  name: string;
  platform: 'android' | 'ios' | 'web';
  lastActiveAt: string;
  /** True for the device making the request. The UI must not offer to sign it out. */
  isCurrent: boolean;
}

export type NotificationType =
  | 'purchase'
  | 'lowBalance'
  | 'expiry'
  | 'promo'
  | 'system'
  | 'voucherReceived';

export interface ApiNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  /** Optional in-app destination, e.g. `netlink://cards/c_1`. */
  deepLink?: string;
}

/* ------------------------------------------------------------------ */
/* Catalogue                                                           */
/* ------------------------------------------------------------------ */

export type PackageIconType = 'basic' | 'fast' | 'power' | 'mega';
export type PackageBadge = 'popular' | 'bestValue' | 'new';

/**
 * Mirrors the `packages` table (architecture §14). The three limits are
 * independent and a card dies when *any* of them runs out:
 *   dataLimitBytes    — total traffic, in + out
 *   timeLimitSeconds  — cumulative connected time
 *   validitySeconds   — wall-clock life, counted from first Access-Accept
 * Zero means "no limit of this kind".
 */
export interface ApiPackage {
  id: string;
  /** Already localised per `Accept-Language`. */
  name: string;
  description?: string;
  price: Money;
  /** Suppliers only; omitted entirely for customers. */
  wholesalePrice?: Money;
  dataLimitBytes: number;
  timeLimitSeconds: number;
  validitySeconds: number;
  uploadBps: number;
  downloadBps: number;
  isActive: boolean;
  badge?: PackageBadge;

  /**
   * Optional, because the server sends it `omitempty` and a package created
   * without one simply has no icon_type column value — which is every package
   * on staging today.
   *
   * It was declared required here, and it is not. The screen read
   * ICON[pkg.iconType], got undefined, and drew an icon chip with no glyph
   * inside it: a plain orange circle, on every row. Nothing threw, because
   * indexing a Record with undefined is not an error in TypeScript when the
   * type says it cannot happen.
   *
   * toPackage() is what turns this back into a value the screens can rely on.
   */
  iconType?: PackageIconType;
  sortOrder: number;
}

/**
 * The custom-package builder. The client sends what the user dialled in on the
 * slider; the server prices it. Pricing is never computed on the device — the
 * returned `quoteId` is what checkout consumes, so the price the user agreed to
 * is the price that is charged.
 */
export interface QuoteRequest {
  dataMb: number;
  validityDays?: number;

  /**
   * Price it, promise nothing.
   *
   * The response carries no `quoteId`, because there is nothing to spend —
   * a preview writes no row. Used while the sliders move; `buy` asks for a
   * real quote once the customer commits.
   */
  preview?: boolean;
  /** Vanity code the user picked. Must match /^NL[A-Z0-9]{4,10}$/. */
  desiredCode?: string;
  /** Supplier bulk quoting. Defaults to 1. */
  quantity?: number;
}

export interface ApiQuote {
  /** Empty on a preview. There is no promise to carry into an order. */
  quoteId: string;
  dataLimitBytes: number;
  timeLimitSeconds: number;
  validitySeconds: number;
  uploadBps: number;
  downloadBps: number;
  quantity: number;
  unitPrice: Money;
  total: Money;
  wholesaleTotal?: Money;
  /** For the "x YER per GB" line under the slider. */
  pricePerGb: Money;
  desiredCode?: string;
  /** Short-lived on purpose; the rate moves. Re-quote on expiry. */
  expiresAt: string;
}

export interface CodeAvailability {
  code: string;
  available: boolean;
  /** Present when `available` is false. */
  reason?: 'taken' | 'reserved' | 'invalidFormat' | 'profanity';
  /** Free alternatives near what they asked for. */
  suggestions: string[];
}

/* ------------------------------------------------------------------ */
/* Payment                                                             */
/* ------------------------------------------------------------------ */

export type PaymentProviderKind = 'wallet' | 'card' | 'balance' | 'bank' | 'cash';

export interface ApiPaymentMethod {
  id: string;
  displayName: string;
  kind: PaymentProviderKind;
  logoUrl?: string;
  /** The user must approve in the provider's own app or via USSD. */
  requiresExternalStep: boolean;
  enabled: boolean;
  /** Shown greyed-out with this reason when `enabled` is false. */
  disabledReason?: string;
  minAmount?: Money;
  maxAmount?: Money;
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export type OrderStatus =
  | 'pending'
  /** Waiting on the customer to approve in their wallet app. */
  | 'awaitingPayment'
  | 'paid'
  /** Terminal success: cards exist and are attached. */
  | 'fulfilled'
  | 'failed'
  | 'cancelled'
  | 'refunded';

export interface CreateOrderRequest {
  /** Exactly one of `packageId` or `quoteId`. */
  packageId?: string;
  quoteId?: string;
  quantity?: number;
  /**
   * The id from `GET /payment-methods`.
   *
   * `paymentMethod`, not `paymentMethodId` — the server decodes this field
   * name. Sending the other one was not an error anywhere: Go left the string
   * empty and stored the order with no payment method at all.
   */
  paymentMethod: string;

  /**
   * Add this purchase to a card the customer already holds, instead of
   * issuing a separate one.
   *
   * These two were missing, and the server has read them since the order
   * handler was written. Absent from this interface, no screen could send
   * them even by accident, so `topUp` defaulted to false on every order ever
   * placed — and every purchase produced a new card with a new code.
   *
   * It is not theoretical. One test account has nine cards and 6.5 GB
   * stranded across seven unused codes, because the Home screen's "شحن رصيد"
   * button went through this request and the request could not say so.
   */
  topUp?: boolean;

  /**
   * Which card to add to. Optional: the server picks the active card, or the
   * newest unused one, by exactly the rule GET /v1/cards/active uses.
   *
   * Sent anyway, and deliberately. The customer is shown "700 MB + 1 GB =
   * 1.7 GB" for one specific card; naming it means they cannot be shown one
   * card's total and have a different card topped up, which is possible
   * otherwise if a card is issued between the preview and the order.
   */
  topUpCardId?: string;

  /**
   * This purchase is a gift: a code for somebody else, not for the buyer.
   *
   * Deliberately NOT the inverse of `topUp`. "Do not add this to my balance"
   * and "this is for my brother" are different statements, and a customer
   * buying a second code for a second handset of his own means the first
   * without meaning the second.
   *
   * Two things on the server depend on it, and neither is reversible by the
   * app afterwards:
   *
   *  - the card is sorted last by GET /v1/cards/active, so it can never show
   *    up on the buyer's Home screen as his own code. Without the flag it
   *    did: his own card sits at `unused` until he first connects, the gift
   *    is newer, and the newest unused card won.
   *  - whoever holds the code can claim it into their own account, the same
   *    way a supplier's paper voucher works. An ordinary card cannot be
   *    claimed off its owner, which is why this must not be sent by default.
   */
  forSomeoneElse?: boolean;
  /** Gifting / diaspora: deliver to someone else. */
  recipient?: OrderRecipient;
  /**
   * Vanity part of the new code, without the `NL` prefix and without the random
   * suffix the server appends. Optional — omit it and the code is wholly
   * generated. Ignored when `recipient` is set, since the code is not the
   * buyer's to name.
   */
  desiredCode?: string;
}

export interface OrderRecipient {
  phone: string;
  name?: string;
  channel: 'sms' | 'whatsapp';
  message?: string;
}

/** What the customer must go and do before the order can settle. */
export interface PaymentInstruction {
  kind: 'ussd' | 'appApproval' | 'redirect' | 'none';
  /** e.g. "*888*1*5000#". Shown with a copy button. */
  ussdCode?: string;
  redirectUrl?: string;
  /** Provider's own reference, shown so support can trace it. */
  providerRef?: string;
  /** Human instructions, already localised. */
  text?: string;
  expiresAt?: string;
}

export interface ApiOrder {
  id: string;
  status: OrderStatus;
  packageId: string;
  packageName: string;
  quantity: number;
  unitPrice: Money;
  total: Money;
  paymentMethodId: string;
  payment?: PaymentInstruction;
  recipient?: OrderRecipient;
  /**
   * Populated only once `status === 'fulfilled'`.
   *
   * The backend does not send this yet — it sends `cardId` below. Optional, so
   * that reading it is a decision rather than an accident: it was typed as
   * required, `order.cards[0]` compiled, and threw at runtime on the screen
   * shown straight after payment.
   */
  cards?: ApiCard[];

  /**
   * What the backend actually sends: the id of the card this order produced,
   * once fulfilled. Fetch the card itself with `GET /cards/{id}`.
   */
  cardId?: string;
  /**
   * The code this purchase replaced, when it was a top-up of the buyer's own
   * balance. The app must show it: the customer's old code has just stopped
   * working, and telling them afterwards is not good enough.
   */
  replacedLoginId?: string;
  /** True when the balance carried over rather than starting fresh. */
  isTopUp?: boolean;
  /**
   * True when the buyer said this code is for somebody else.
   *
   * Read by the success screen, which otherwise tells a customer "this is
   * your new code" while showing him one that is deliberately not his.
   */
  forSomeoneElse?: boolean;
  /** Present on `failed`; one of the payment ApiErrorCodes. */
  failureCode?: ApiErrorCode;
  failureMessage?: string;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Cards (vouchers)                                                    */
/* ------------------------------------------------------------------ */

/**
 * Architecture §16, plus `replaced`.
 *
 * `replaced` is NetLink's own state, not one of the four in the report: a card
 * enters it when the customer tops up and receives a new code in its place. It
 * is distinct from `expired`, which means a limit ran out. A replaced card must
 * be rejected at authentication, and its balance has already been carried onto
 * its successor.
 */
export type CardStatus = 'unused' | 'active' | 'expired' | 'disabled' | 'replaced';
/** Architecture §16. Which of the three limits ran out. */
export type ExpireReason = 'data' | 'time' | 'validity';

/**
 * A customer's access code.
 *
 * **There is no password.** The code alone authenticates, which is why it must
 * be server-generated and carry its own entropy — see `username` and API §12.1.
 * A customer holds exactly one usable card at a time; topping up replaces it.
 */
export interface ApiCard {
  id: string;
  /**
   * The hotspot login name without the realm, e.g. `NLAHMED7K4M`.
   *
   * Since there is no password this is the whole credential, so the random
   * suffix is mandatory and generated server-side. A customer may choose the
   * vanity middle part; they may never choose the whole thing.
   */
  username: string;
  /** Architecture §4: routes the request to the right RADIUS server. */
  realm: string;
  /** `username@realm`, precomputed so the client never has to join them. */
  loginId: string;
  packageId: string;
  packageName: string;
  status: CardStatus;
  /** Null unless `status === 'expired'`. */
  expireReason: ExpireReason | null;
  /** Null while `unused`. Set on first successful Access-Accept (§18). */
  activatedAt: string | null;
  /** Null while `unused`. Computed as activatedAt + validitySeconds (§18). */
  expiresAt: string | null;
  /**
   * The code this one superseded, if any. The app shows it so the customer
   * understands why their old code stopped working.
   */
  replacesLoginId?: string;
  /** Set on a `replaced` card, pointing at its successor. */
  replacedByCardId?: string;
  /**
   * The owner bought this code for somebody else.
   *
   * Always sent, never omitted — the server has no `omitempty` on it for the
   * reason `iconType` taught us: a false that vanishes from the JSON reads as
   * `undefined`, and the list of codes would quietly stop labelling which one
   * is the customer's own.
   */
  forSomeoneElse?: boolean;
  createdAt: string;
}

/**
 * Live consumption for one card, assembled from `radacct` (architecture §23–25).
 * Separate from ApiCard because it is expensive and changes constantly, while
 * the card itself is near-static.
 *
 * The three limits are **cumulative across top-ups**, not a single package's
 * figures. When a customer tops up, the unused remainder of the old card is
 * carried onto the new one and the package's own allowance added on top, so
 * `dataLimitBytes` is "everything this code is entitled to", not "the size of
 * the last package bought".
 */
export interface ApiCardUsage {
  cardId: string;
  dataLimitBytes: number;
  dataUsedBytes: number;
  /** Clamped at zero. `dataLimitBytes === 0` means unlimited → returns null. */
  dataRemainingBytes: number | null;
  timeLimitSeconds: number;
  timeUsedSeconds: number;
  timeRemainingSeconds: number | null;
  validitySeconds: number;
  /** Null while the card is `unused` — validity has not started (§25). */
  validityRemainingSeconds: number | null;
  /** When accounting last updated. Interim updates land every minute (§3). */
  syncedAt: string;
}

/* ------------------------------------------------------------------ */
/* Network session                                                     */
/* ------------------------------------------------------------------ */

/**
 * One live RADIUS session. Architecture §31 guarantees at most one per card,
 * so `GET /network/session` returns a single object or null.
 *
 * All figures are session-scoped and reset on reconnect. This is what the
 * Connect tab shows — "which network am I on, what have I used on it".
 */
export interface ApiNetworkSession {
  /** `radacct.acctsessionid`. */
  sessionId: string;
  cardId: string;
  /** Display name of the site, e.g. "NetLink · Hadda". */
  networkName: string;
  routerId: string;
  startedAt: string;
  inputOctets: number;
  outputOctets: number;
  /** `radacct.acctsessiontime`. */
  sessionSeconds: number;
  framedIpAddress?: string;
  /** Mirrors the rate limit FreeRADIUS sent to MikroTik (§27). */
  uploadBps: number;
  downloadBps: number;

  /**
   * How much of the card's balance one byte here spends, in basis points.
   *
   * 10000 is 1.0 and means nothing unusual: the balance counts down exactly
   * as fast as data is used, which is every operator until the company sets
   * a standard rate. Above 10000 means this coverage costs more, so the
   * balance drains faster — and the customer has to be told before they use
   * it, not after.
   */
  costWeightBps?: number;

  /**
   * What the remaining balance is worth in REAL bytes at THIS operator.
   *
   * Null for an unlimited card. Computed by the server so it matches the
   * allowance the router was given — the phone must never promise more than
   * the router will honour.
   */
  dataLeftHere?: number | null;
}

/* ------------------------------------------------------------------ */
/* Transactions                                                        */
/* ------------------------------------------------------------------ */

export type TransactionType =
  | 'purchase'
  | 'usage'
  | 'topup'
  | 'refund'
  | 'inventoryPurchase'
  | 'distribution';

export type TransactionStatus = 'completed' | 'pending' | 'failed';

export interface ApiTransaction {
  id: string;
  type: TransactionType;
  title: string;
  subtitle?: string;
  amount: Money;
  /** Traffic delta for `usage` rows, in bytes. Negative = consumed. */
  deltaBytes?: number;
  status: TransactionStatus;
  /** Set for rows that came from an order, so the UI can link through. */
  orderId?: string;
  cardId?: string;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Supplier                                                            */
/* ------------------------------------------------------------------ */

export interface ApiSupplierSummary {
  walletBalance: Money;
  /** Cards bought and not yet sent. */
  inventoryCount: number;
  salesToday: Money;
  salesThisMonth: Money;
  marginThisMonth: Money;
  customerCount: number;
  /** Packages whose stock has fallen below the reorder hint. */
  lowStockPackageIds: string[];
}

export interface ApiWallet {
  balance: Money;
  /** Top-ups the provider has not confirmed yet. */
  pendingTopUp?: Money;
  updatedAt: string;
}

export interface TopUpRequest {
  amount: Money;
  paymentMethodId: string;
}

export interface ApiInventoryGroup {
  packageId: string;
  packageName: string;
  dataLimitBytes: number;
  validitySeconds: number;
  /** Unsent cards in stock. */
  count: number;
  wholesalePrice: Money;
  retailPrice: Money;
}

export interface DistributeRequest {
  /** Buy-on-demand: if stock is short the server buys the shortfall. */
  packageId?: string;
  quoteId?: string;
  recipients: DistributeRecipient[];
  channel: 'sms' | 'whatsapp';
  /** Optional covering note prepended to the voucher message. */
  note?: string;
}

export interface DistributeRecipient {
  phone: string;
  name?: string;
}

export type DeliveryStatus = 'queued' | 'sent' | 'delivered' | 'failed' | 'redeemed';

/**
 * The result of one send. Note `cardPassword` is present here and nowhere else
 * — the supplier may need to re-read it to the customer over the phone.
 */
export interface ApiDistribution {
  id: string;
  recipientName?: string;
  recipientPhone: string;
  packageId: string;
  packageName: string;
  channel: 'sms' | 'whatsapp';
  cost: Money;
  retail: Money;
  margin: Money;
  cardId: string;
  cardLoginId: string;
  cardPassword?: string;
  status: DeliveryStatus;
  failureReason?: string;
  sentAt: string;
  redeemedAt?: string;
}

/**
 * Sending is a server-side job: the supplier's phone never sends the message.
 * The POST returns immediately with per-recipient rows in `queued`, and the
 * client polls or waits for a push.
 */
export interface ApiDistributionBatch {
  batchId: string;
  totalCost: Money;
  totalRetail: Money;
  distributions: ApiDistribution[];
}

export interface ApiSupplierCustomer {
  id: string;
  name?: string;
  phone: string;
  purchaseCount: number;
  totalSpent: Money;
  lastPurchaseAt: string;
  isNetLinkUser: boolean;
}

export interface ContactMatchRequest {
  /**
   * SHA-256 of the E.164 number, lowercase hex. Raw numbers are never uploaded
   * — see PRD risk register on contact-sync store review.
   */
  phoneHashes: string[];
}

export interface ContactMatch {
  phoneHash: string;
  isNetLinkUser: boolean;
  /** Present only if the matched user allows discovery. */
  displayName?: string;
}

export interface ApiSupplierReport {
  from: string;
  to: string;
  granularity: 'day' | 'week' | 'month';
  totals: {
    sales: Money;
    cost: Money;
    margin: Money;
    cardsSold: number;
    cardsRedeemed: number;
  };
  series: Array<{
    at: string;
    sales: Money;
    margin: Money;
    cardsSold: number;
  }>;
  topPackages: Array<{
    packageId: string;
    packageName: string;
    cardsSold: number;
    sales: Money;
  }>;
}

/* ------------------------------------------------------------------ */
/* Support & meta                                                      */
/* ------------------------------------------------------------------ */

export interface ApiFaq {
  id: string;
  question: string;
  answer: string;
  category: 'account' | 'buying' | 'connecting' | 'payment' | 'supplier';
}

export interface CreateTicketRequest {
  subject: string;
  body: string;
  category: ApiFaq['category'];
  /** Attach the failing order or card so support does not have to ask. */
  orderId?: string;
  cardId?: string;
  /**
   * Bare base64 of a JPEG, no data: prefix — what expo-image-manipulator
   * returns. The server re-encodes it and keeps only its own output.
   */
  screenshot?: string;
}

export interface ApiTicket {
  id: string;
  reference: string;
  status: 'open' | 'pending' | 'resolved';
  createdAt: string;
}

export interface ApiSupportChannel {
  kind: 'whatsapp' | 'phone' | 'email';
  value: string;
  hours?: string;
}

/**
 * Fetched once at launch. Lets us turn payment providers on and off, and force
 * an upgrade, without shipping a build.
 */
export interface ApiAppConfig {
  minSupportedAppVersion: string;
  /** Shown as a non-blocking banner when the build is older than this. */
  recommendedAppVersion: string;
  currency: CurrencyCode;
  region: PricingRegion;
  supportChannels: ApiSupportChannel[];
  /** Realm the vouchers of this deployment authenticate against (§4). */
  defaultRealm: string;
  features: {
    customPackages: boolean;
    vanityCodes: boolean;
    gifting: boolean;
    supplierBuyOnDemand: boolean;
    walletTopUp: boolean;
  };
}
