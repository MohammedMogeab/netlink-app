/**
 * Every call the app can make, grouped by resource.
 *
 * These are thin: they name a path, name a type, and do nothing else. Caching,
 * retries-on-focus and loading state belong to the hooks in `src/shared/data`;
 * business rules belong to the server. Keeping this file dumb is what lets
 * `docs/API.md` be generated from it by eye and stay honest.
 */

import { http, idempotencyKey } from './http';
import { PAYMENT_TIMEOUT_MS } from './config';
import { clearTokens, saveTokens } from './tokens';
import { describeDevice } from './device';
import type {
  ApiAppConfig,
  ApiCard,
  ApiCardUsage,
  ApiDevice,
  ApiDistribution,
  ApiDistributionBatch,
  ApiFaq,
  ApiInventoryGroup,
  ApiNetworkSession,
  ApiNotification,
  ApiOrder,
  ApiPackage,
  ApiPaymentMethod,
  ApiQuote,
  ApiSupplierCustomer,
  ApiSupplierReport,
  ApiSupplierSummary,
  ApiTicket,
  ApiTransaction,
  ApiUser,
  ApiWallet,
  AuthSession,
  CodeAvailability,
  ContactMatch,
  ContactMatchRequest,
  CreateOrderRequest,
  CreateTicketRequest,
  DistributeRequest,
  OtpChallenge,
  Page,
  QuoteRequest,
  RegisterRequest,
  ResetPasswordRequest,
  Role,
  TopUpRequest,
  UpdateProfileRequest,
} from './contract';

interface PageQuery {
  cursor?: string;
  limit?: number;
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export const auth = {
  /** Always answered with an OTP challenge; the account is not live until verified. */
  register(body: Omit<RegisterRequest, 'phone'> & { phone: string }) {
    return http.post<OtpChallenge>('/auth/register', body, { anonymous: true });
  },

  /**
   * Resolves to a full session when the device is already trusted, or to a
   * challenge when the server wants an OTP first. Callers must check which.
   */
  async login(phone: string, password: string): Promise<AuthSession | OtpChallenge> {
    const device = await describeDevice();
    // audience: 'app' says which front door this is. A session minted here can
    // reach the customer and supplier routes and nothing else — so a staff or
    // operator account is refused at sign-in with WRONG_CLIENT, and a token
    // that ends up on a lost phone is worth nothing against the admin API.
    // The server defaults to 'app' when it is absent, so this is explicit
    // rather than load-bearing. Backend: internal/auth/audience.go.
    const result = await http.post<AuthSession | OtpChallenge>(
      '/auth/login',
      { phone, password, device, audience: 'app' },
      { anonymous: true },
    );
    if ('accessToken' in result) await saveTokens(result);
    return result;
  },

  async verifyOtp(challengeId: string, code: string): Promise<AuthSession> {
    const device = await describeDevice();
    const session = await http.post<AuthSession>(
      '/auth/otp/verify',
      { challengeId, code, device, audience: 'app' },
      { anonymous: true },
    );
    await saveTokens(session);
    return session;
  },

  resendOtp(challengeId: string) {
    return http.post<OtpChallenge>('/auth/otp/resend', { challengeId }, { anonymous: true });
  },

  forgotPassword(phone: string) {
    return http.post<OtpChallenge>('/auth/password/forgot', { phone }, { anonymous: true });
  },

  resetPassword(body: ResetPasswordRequest) {
    return http.post<void>('/auth/password/reset', body, { anonymous: true });
  },

  changePassword(currentPassword: string, newPassword: string) {
    return http.post<void>('/auth/password/change', { currentPassword, newPassword });
  },

  /** Best-effort server-side revocation; local tokens are cleared regardless. */
  async logout(): Promise<void> {
    try {
      await http.post<void>('/auth/logout');
    } finally {
      await clearTokens();
    }
  },
};

/* ------------------------------------------------------------------ */
/* Me                                                                  */
/* ------------------------------------------------------------------ */

export const me = {
  profile: () => http.get<ApiUser>('/me'),
  update: (body: UpdateProfileRequest) => http.patch<ApiUser>('/me', body),

  /**
   * Replace the profile photo.
   *
   * Base64, not a file upload. The image is resized to 192x192 on the phone
   * before it gets here, so this is roughly eight kilobytes — on a Yemeni
   * mobile link that is the difference between an upload that finishes and a
   * four-megabyte one that times out twice and is given up on.
   *
   * Returns the whole profile rather than just the photo, so the screen
   * re-renders from one answer instead of patching its own cache.
   */
  setPhoto: (base64: string) => http.put<ApiUser>('/me/photo', { photo: base64 }),

  removePhoto: () => http.delete<ApiUser>('/me/photo'),

  /** Starts the account-deletion window required by both app stores. */
  requestDeletion: (reason?: string) =>
    http.post<{ scheduledFor: string }>('/me/deletion-request', { reason }),

  /**
   * Register this phone for push, AFTER sign-in.
   *
   * Not sent with the sign-in itself: getting a token means asking for
   * notification permission, and a system prompt before the customer knows
   * what the app is, is the prompt people refuse. On Android 13 and later a
   * refusal is close to permanent.
   *
   * An empty token turns push off for this device, which is how a customer
   * revoking permission in their phone settings is reported.
   */
  setPushToken: (installationId: string, token: string) =>
    http.put<{ ok: boolean }>('/me/push-token', { installationId, token }),

  devices: () => http.get<ApiDevice[]>('/me/devices'),
  signOutDevice: (deviceId: string) => http.delete<void>(`/me/devices/${deviceId}`),

  notifications: (query?: PageQuery) =>
    http.get<Page<ApiNotification>>('/me/notifications', { query: { ...query } }),
  unreadCount: () => http.get<{ count: number }>('/me/notifications/unread-count'),
  markNotificationRead: (id: string) => http.post<void>(`/me/notifications/${id}/read`),
  markAllNotificationsRead: () => http.post<void>('/me/notifications/read-all'),

  transactions: (query?: PageQuery & { type?: string }) =>
    http.get<Page<ApiTransaction>>('/me/transactions', { query: { ...query } }),
  transaction: (id: string) => http.get<ApiTransaction>(`/me/transactions/${id}`),
};

/* ------------------------------------------------------------------ */
/* Catalogue                                                           */
/* ------------------------------------------------------------------ */

export const catalogue = {
  /** `role` decides whether wholesale prices come back at all. */
  packages: (role?: Role) => http.get<ApiPackage[]>('/packages', { query: { role } }),
  package: (id: string) => http.get<ApiPackage>(`/packages/${id}`),

  /** Prices a slider position. The server owns pricing; the client never guesses. */
  quote: (body: QuoteRequest) => http.post<ApiQuote>('/packages/quote', body),

  /** Debounced from the vanity-code field as the user types. */
  checkCode: (code: string) =>
    http.get<CodeAvailability>('/packages/code-availability', { query: { code } }),

  paymentMethods: () => http.get<ApiPaymentMethod[]>('/payment-methods'),
};

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export const orders = {
  /**
   * Idempotent by contract: replaying the same key returns the original order
   * rather than charging again. The key is minted when the user taps Pay, and
   * reused across every retry of that one intent.
   */
  create: (body: CreateOrderRequest, key = idempotencyKey()) =>
    http.post<ApiOrder>('/orders', body, { idempotencyKey: key, timeoutMs: PAYMENT_TIMEOUT_MS }),

  get: (id: string) => http.get<ApiOrder>(`/orders/${id}`),

  list: (query?: PageQuery) => http.get<Page<ApiOrder>>('/orders', { query: { ...query } }),

  /**
   * Nudges the server to re-poll the payment provider. The payment screen calls
   * this on an interval; it is safe and cheap.
   */
  refreshPayment: (id: string) => http.post<ApiOrder>(`/orders/${id}/refresh-payment`),

  cancel: (id: string) => http.post<ApiOrder>(`/orders/${id}/cancel`),
};

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

export const cards = {
  list: (query?: PageQuery & { status?: string }) =>
    http.get<Page<ApiCard>>('/cards', { query: { ...query } }),

  get: (id: string) => http.get<ApiCard>(`/cards/${id}`),

  /** Live counters from RADIUS accounting. Refetched whenever Home is focused. */
  usage: (id: string) => http.get<ApiCardUsage>(`/cards/${id}/usage`),

  /**
   * The card the Home balance card is about: the active one, else the most
   * recently issued unused one. Returns null when the user has never bought.
   */
  active: () => http.get<{ card: ApiCard | null; usage: ApiCardUsage | null }>('/cards/active'),

  /**
   * Adds a code somebody else bought — the supplier-SMS case, and a code
   * bought as a gift.
   *
   * ─── The response is an envelope, and was typed as a card ────────────
   *
   * The server answers `{ card, alsoHeld? }`, never a bare card. Typed as
   * ApiCard this compiled, and `useClaimCard` then read `.loginId` off the
   * envelope and got undefined — which it handed to AsyncStorage.setItem,
   * where undefined is not a string. A successful claim would have thrown
   * on its way out.
   *
   * ─── And the balances are NOT merged ─────────────────────────────────
   *
   * This comment used to promise they were: "the voucher's balance is added
   * to it rather than leaving them juggling two." The server deliberately
   * does the opposite, and store.Cards.Claim gives the reason — merging has
   * to kill one of the two codes, and the one it kills may be written on a
   * piece of paper somebody is holding. `alsoHeld` is how it tells us how
   * many codes the account now has, so the app can say so.
   */
  claim: (loginId: string) =>
    http.post<{ card: ApiCard; alsoHeld?: number }>('/cards/claim', { loginId }),

  /**
   * Issues a new code for the same card, keeping its balance, usage and
   * validity. The only recovery from a leaked code — and since one session per
   * card is allowed, whoever holds the code can otherwise lock the owner out.
   */
  rotateCode: (id: string) => http.post<ApiCard>(`/cards/${id}/rotate-code`),
};

/* ------------------------------------------------------------------ */
/* Network                                                             */
/* ------------------------------------------------------------------ */

export const network = {
  /**
   * The live session, or null when nothing is connected. Architecture §31
   * allows only one per card, so this is never a list.
   */
  session: () => http.get<{ session: ApiNetworkSession | null }>('/network/session'),

  /**
   * Cheap unauthenticated probe used by the Connect tab to tell "on a NetLink
   * SSID but not logged in" apart from "no internet at all". Must be reachable
   * from inside the walled garden.
   */
  probe: () => http.get<{ reachable: true; realm: string }>('/network/probe', { anonymous: true }),
};

/* ------------------------------------------------------------------ */
/* Supplier                                                            */
/* ------------------------------------------------------------------ */

export const supplier = {
  summary: () => http.get<ApiSupplierSummary>('/supplier/summary'),

  wallet: () => http.get<ApiWallet>('/supplier/wallet'),
  topUp: (body: TopUpRequest, key = idempotencyKey()) =>
    http.post<ApiOrder>('/supplier/wallet/top-ups', body, { idempotencyKey: key }),

  inventory: () => http.get<ApiInventoryGroup[]>('/supplier/inventory'),

  /** Buys stock against the wallet. Returns an order so the UI can follow it. */
  buyInventory: (packageId: string, quantity: number, key = idempotencyKey()) =>
    http.post<ApiOrder>(
      '/supplier/inventory/purchases',
      { packageId, quantity },
      { idempotencyKey: key },
    ),

  /**
   * Sending happens on the server. The supplier's handset never opens WhatsApp
   * or the SMS composer — it only says who should receive what.
   */
  distribute: (body: DistributeRequest, key = idempotencyKey()) =>
    http.post<ApiDistributionBatch>('/supplier/distributions', body, { idempotencyKey: key }),

  distributions: (query?: PageQuery & { status?: string }) =>
    http.get<Page<ApiDistribution>>('/supplier/distributions', { query: { ...query } }),

  distribution: (id: string) => http.get<ApiDistribution>(`/supplier/distributions/${id}`),

  /** Retries one failed delivery without re-charging the supplier. */
  resend: (id: string) => http.post<ApiDistribution>(`/supplier/distributions/${id}/resend`),

  customers: (query?: PageQuery & { search?: string }) =>
    http.get<Page<ApiSupplierCustomer>>('/supplier/customers', { query: { ...query } }),

  /** Hashed numbers only — raw contacts never leave the device. */
  matchContacts: (body: ContactMatchRequest) =>
    http.post<{ matches: ContactMatch[] }>('/supplier/contacts/match', body),

  report: (from: string, to: string, granularity: 'day' | 'week' | 'month' = 'day') =>
    http.get<ApiSupplierReport>('/supplier/reports', { query: { from, to, granularity } }),
};

/* ------------------------------------------------------------------ */
/* Support & meta                                                      */
/* ------------------------------------------------------------------ */

export const support = {
  faqs: () => http.get<ApiFaq[]>('/support/faqs'),
  createTicket: (body: CreateTicketRequest) => http.post<ApiTicket>('/support/tickets', body),
  tickets: () => http.get<Page<ApiTicket>>('/support/tickets'),
};

export const meta = {
  /** Fetched at launch; gates features and forces upgrades without a release. */
  config: () => http.get<ApiAppConfig>('/meta/config', { anonymous: true }),
  health: () => http.get<{ status: 'ok'; time: string }>('/meta/health', { anonymous: true }),
};

export const api = {
  auth,
  me,
  catalogue,
  orders,
  cards,
  network,
  supplier,
  support,
  meta,
};
