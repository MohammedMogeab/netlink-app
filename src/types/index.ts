/** Domain types. Mirrors docs/SRS.md §10. */

export type Role = 'customer' | 'supplier';

/**
 * Money is always minor units plus a currency — never a float. See SRS §12.1.
 *
 * YER only: NetLink prices, sells and settles in Yemeni Rial, and the wire
 * contract says the same, so allowing another currency here just created a
 * mismatch the compiler had to be talked out of.
 */
export interface Money {
  amount: number;
  currency: 'YER';
}

export interface User {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  avatarUrl?: string;
  role: Role;
  businessName?: string;
  city?: string;

  /**
   * What the customer asked to be told about.
   *
   * Optional only because a profile cached by an older build of the app will
   * not have it — see the session cache in useAuth. The Settings screen falls
   * back to the stored defaults when it is absent rather than rendering three
   * switches as off.
   */
  alerts?: AlertPreferences;
}

export interface AlertPreferences {
  lowBalance: boolean;
  expiry: boolean;
  promotions: boolean;
}

export type PackageIconType = 'basic' | 'fast' | 'power' | 'mega';

export interface Package {
  id: string;
  name: string;
  dataMb: number;
  validityDays: number;
  price: Money;
  wholesalePrice?: Money;
  badge?: 'popular' | 'bestValue' | 'new';
  iconType: PackageIconType;
}

export type PlanStatus = 'active' | 'expired' | 'suspended';

export interface Plan {
  id: string;
  packageId: string;
  packageName: string;
  dataTotalMb: number;
  dataRemainingMb: number;
  validUntil: string;
  status: PlanStatus;
  lastSyncedAt: string;
}

export interface AccessCode {
  id: string;
  code: string;
  planId: string;
  status: 'active' | 'used' | 'expired';
  expiresAt: string;
}

export type TransactionType = 'purchase' | 'usage' | 'topup' | 'refund';
export type TransactionStatus = 'completed' | 'pending' | 'failed';

export interface Transaction {
  id: string;
  type: TransactionType;
  title: string;
  subtitle?: string;
  amount: Money;
  /** Data delta in MB for usage rows. Negative means consumed. */
  dataMb?: number;
  status: TransactionStatus;
  createdAt: string;
}

export type PaymentProviderKind = 'wallet' | 'card' | 'balance' | 'bank' | 'cash';

export interface PaymentMethod {
  id: string;
  displayName: string;
  kind: PaymentProviderKind;
  /** Provider needs a USSD dial or confirmation in their own app. */
  requiresExternalStep: boolean;
  enabled: boolean;
}

export type ConnectionState =
  | 'connected'
  | 'netlink_unauthenticated'
  | 'other_network'
  | 'offline';

/**
 * The live connection. Session-scoped: both figures reset when the user
 * reconnects, since they come from RADIUS interim accounting.
 */
export interface NetworkSession {
  /** Name of the NetLink network currently serving the device. */
  networkName: string;
  bytesUsed: number;
  seconds: number;

  /**
   * True when this coverage spends the balance faster than standard.
   *
   * Operators charge NetLink different prices per gigabyte, and a card's
   * balance is measured at the standard one. Somewhere twice as expensive
   * spends twice as much of it — which is fair, and only fair if the
   * customer is told while they can still act on it.
   */
  costsMore: boolean;

  /** How much faster, as a plain multiple. 2.27 means 2.27x. */
  costMultiplier: number;

  /** Real data the remaining balance covers here. Null when unlimited. */
  dataLeftHereMb: number | null;
}

export interface Contact {
  localId: string;
  displayName: string;
  phoneE164: string;
  isNetLinkUser: boolean;
}

export type InventoryState = 'available' | 'sent' | 'redeemed' | 'expired';

export interface InventoryGroup {
  packageId: string;
  packageName: string;
  dataMb: number;
  count: number;
  wholesalePrice: Money;
  retailPrice: Money;
}

export interface Distribution {
  id: string;
  recipientName?: string;
  recipientPhone: string;
  packageName: string;
  channel: 'sms' | 'whatsapp';
  cost: Money;
  retail: Money;
  sentAt: string;
  redeemed: boolean;
}

/** A signed-in device. Maps to the Active Sessions API (architecture §42). */
export interface DeviceSession {
  id: string;
  deviceName: string;
  platform: 'android' | 'ios' | 'web';
  lastActiveAt: string;
  isCurrent: boolean;
}

export type NotificationType = 'purchase' | 'lowBalance' | 'expiry' | 'promo' | 'system';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}
