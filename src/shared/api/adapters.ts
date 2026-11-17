/**
 * Wire shapes → the view models the screens already speak.
 *
 * The contract deliberately mirrors the database: three independent limits, a
 * card with a username and a realm, validity that does not start until first
 * authentication. Most screens do not want that much truth — the balance card
 * wants "4.2 GB of 5 GB left", not a choice between three countdowns.
 *
 * So the mapping lives here, in one place, and it is where the product
 * decisions about *which* limit to show are written down.
 */

import type {
  AccessCode,
  AppNotification,
  DeviceSession,
  Distribution,
  InventoryGroup,
  NetworkSession,
  Package,
  PackageIconType,
  PaymentMethod,
  Plan,
  Transaction,
  User,
} from '../../types';
import type {
  ApiCard,
  ApiCardUsage,
  ApiDevice,
  ApiDistribution,
  ApiInventoryGroup,
  ApiNetworkSession,
  ApiNotification,
  ApiPackage,
  ApiPaymentMethod,
  ApiTransaction,
  ApiUser,
} from './contract';

/**
 * A megabyte is 10⁶ bytes, not 2²⁰.
 *
 * This was 1024 * 1024, and it is the unit the server, the operator dashboard
 * and the packages themselves are priced in. A package the catalogue sends as
 * 1_000_000_000 bytes — one gigabyte, the thing the customer is buying — came
 * out of here as 954, and the checkout screen offered "954 MB" for 200 YER.
 *
 * Every data figure in the app was 4.6% below what the operator was shown for
 * the same card, which is the kind of disagreement that gets settled in
 * somebody's favour in an argument rather than by arithmetic.
 */
const BYTES_PER_MB = 1_000_000;
const SECONDS_PER_DAY = 86_400;

export const bytesToMb = (bytes: number): number => Math.round(bytes / BYTES_PER_MB);
export const mbToBytes = (mb: number): number => Math.round(mb * BYTES_PER_MB);
export const secondsToDays = (seconds: number): number => Math.round(seconds / SECONDS_PER_DAY);

export function toUser(dto: ApiUser): User {
  return {
    id: dto.id,
    fullName: dto.fullName,
    phone: dto.phone,
    email: dto.email,
    avatarUrl: dto.avatarUrl,
    role: dto.role,
    businessName: dto.businessName,
    city: dto.city,
    alerts: dto.alerts,
  };
}

/**
 * Every icon the screens know how to draw.
 *
 * Listed as data rather than inferred from the type, because the check below
 * happens at runtime and the type does not exist then. If a fifth icon is ever
 * added to PackageIconType and not added here, it degrades to `basic` — which
 * is the right failure: a wifi symbol instead of the intended one, not a hole
 * in the row.
 */
const ICON_TYPES: readonly PackageIconType[] = ['basic', 'fast', 'power', 'mega'];

/**
 * An icon the screens can always draw.
 *
 * The server omits iconType when the package has none, and every package on
 * staging has none. PackagesScreen looked it up in a Record, got undefined,
 * and rendered a chip with no glyph — an empty orange circle on every row,
 * with no error anywhere.
 *
 * Defaulting here rather than at each use site means the app's own Package
 * type can keep promising an icon, and a screen added next year cannot
 * reintroduce the blank.
 */
function iconTypeOf(raw: string | undefined): PackageIconType {
  return ICON_TYPES.includes(raw as PackageIconType)
    ? (raw as PackageIconType)
    : 'basic';
}

export function toPackage(dto: ApiPackage): Package {
  return {
    id: dto.id,
    name: dto.name,
    dataMb: bytesToMb(dto.dataLimitBytes),
    validityDays: secondsToDays(dto.validitySeconds),
    price: dto.price,
    wholesalePrice: dto.wholesalePrice,
    badge: dto.badge,
    iconType: iconTypeOf(dto.iconType),
  };
}

/**
 * Card + usage → the Plan the Home balance card renders.
 *
 * Two judgement calls, both deliberate:
 *
 * 1. A card that is still `unused` has no `expiresAt` — validity has not
 *    started (architecture §18). We project what it *would* be if redeemed
 *    now, because "Valid until —" reads as broken. This was raised in review
 *    and left as-is by product decision; see PRD open decisions.
 * 2. Only the data limit is surfaced. Time and validity are enforced too, so a
 *    time-limited package will appear to have data left when it has already
 *    expired. Also flagged and accepted for v1.
 */
export function toPlan(card: ApiCard, usage: ApiCardUsage): Plan {
  const projectedExpiry =
    card.expiresAt ?? new Date(Date.now() + usage.validitySeconds * 1000).toISOString();

  return {
    id: card.id,
    packageId: card.packageId,
    packageName: card.packageName,
    dataTotalMb: bytesToMb(usage.dataLimitBytes),
    dataRemainingMb: bytesToMb(usage.dataRemainingBytes ?? usage.dataLimitBytes),
    validUntil: projectedExpiry,
    status:
      card.status === 'active' || card.status === 'unused'
        ? 'active'
        : card.status === 'disabled'
          ? 'suspended'
          : 'expired',
    lastSyncedAt: usage.syncedAt,
  };
}

/**
 * The credential the user types at the hotspot portal.
 *
 * There is no password: the code alone authenticates, which is why the server
 * appends random characters the customer cannot choose. `status` collapses the
 * card states down to what the older screens understand — note that `replaced`
 * reads as `used`, since from the customer's point of view that code is spent.
 */
export function toAccessCode(card: ApiCard): AccessCode {
  return {
    id: card.id,
    code: card.username,
    planId: card.id,
    status:
      card.status === 'active' || card.status === 'unused'
        ? 'active'
        : card.status === 'expired'
          ? 'expired'
          : 'used',
    expiresAt: card.expiresAt ?? '',
  };
}

export function toNetworkSession(dto: ApiNetworkSession): NetworkSession {
  // Absent means 1.0. A server older than this build sends neither field,
  // and the honest reading of "no weight" is "nothing unusual here" — which
  // renders no warning at all, exactly as before weighting existed.
  const weight = dto.costWeightBps ?? WEIGHT_UNIT;

  return {
    networkName: dto.networkName,
    bytesUsed: dto.inputOctets + dto.outputOctets,
    seconds: dto.sessionSeconds,
    costsMore: weight > WEIGHT_UNIT,
    costMultiplier: weight / WEIGHT_UNIT,
    dataLeftHereMb:
      dto.dataLeftHere === undefined || dto.dataLeftHere === null
        ? null
        : bytesToMb(dto.dataLeftHere),
  };
}

/** 1.0 in basis points, matching store.WeightUnit on the server. */
const WEIGHT_UNIT = 10000;

export function toTransaction(dto: ApiTransaction): Transaction {
  return {
    id: dto.id,
    type:
      dto.type === 'inventoryPurchase'
        ? 'purchase'
        : dto.type === 'distribution'
          ? 'purchase'
          : dto.type,
    title: dto.title,
    subtitle: dto.subtitle,
    amount: dto.amount,
    dataMb: dto.deltaBytes === undefined ? undefined : bytesToMb(dto.deltaBytes),
    status: dto.status,
    createdAt: dto.createdAt,
  };
}

export function toPaymentMethod(dto: ApiPaymentMethod): PaymentMethod {
  return {
    id: dto.id,
    displayName: dto.displayName,
    kind: dto.kind,
    requiresExternalStep: dto.requiresExternalStep,
    enabled: dto.enabled,
  };
}

export function toInventoryGroup(dto: ApiInventoryGroup): InventoryGroup {
  return {
    packageId: dto.packageId,
    packageName: dto.packageName,
    dataMb: bytesToMb(dto.dataLimitBytes),
    count: dto.count,
    wholesalePrice: dto.wholesalePrice,
    retailPrice: dto.retailPrice,
  };
}

export function toDistribution(dto: ApiDistribution): Distribution {
  return {
    id: dto.id,
    recipientName: dto.recipientName,
    recipientPhone: dto.recipientPhone,
    packageName: dto.packageName,
    channel: dto.channel,
    cost: dto.cost,
    retail: dto.retail,
    sentAt: dto.sentAt,
    redeemed: dto.status === 'redeemed',
  };
}

export function toDeviceSession(dto: ApiDevice): DeviceSession {
  return {
    id: dto.id,
    deviceName: dto.name,
    platform: dto.platform,
    lastActiveAt: dto.lastActiveAt,
    isCurrent: dto.isCurrent,
  };
}

export function toNotification(dto: ApiNotification): AppNotification {
  return {
    id: dto.id,
    // The screens do not model `voucherReceived` yet; it reads as a purchase.
    type: dto.type === 'voucherReceived' ? 'purchase' : dto.type,
    title: dto.title,
    body: dto.body,
    read: dto.read,
    createdAt: dto.createdAt,
  };
}
