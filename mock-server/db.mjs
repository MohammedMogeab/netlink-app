/**
 * In-memory state for the NetLink mock API.
 *
 * This is not a fixture dump. It is a small simulation: orders move through
 * their payment states on a timer, an active card burns data and session time
 * every tick, and validity starts on first "authentication" exactly as the real
 * trigger does (architecture §18). That matters, because most of the bugs this
 * server is meant to catch are timing bugs — a screen that only ever sees a
 * settled order will not reveal that it renders nothing while one is pending.
 *
 * State resets on restart. That is deliberate: a reproducible starting point is
 * worth more than persistence for a development fixture.
 */

const MB = 1024 * 1024;
const GB = 1024 * MB;
const DAY = 86_400;

/** Minor units: prices are stored as YER × 100, matching Money in the contract. */
const yer = (minor) => ({ amount: minor, currency: 'YER' });

let seq = 0;
const id = (prefix) => `${prefix}_${(++seq).toString(36)}${Date.now().toString(36).slice(-4)}`;

const now = () => new Date().toISOString();
const inSeconds = (s) => new Date(Date.now() + s * 1000).toISOString();
const agoHours = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

/* ------------------------------------------------------------------ */
/* Seed                                                                */
/* ------------------------------------------------------------------ */

export const db = {
  users: new Map(),
  challenges: new Map(),
  sessions: new Map(),
  packages: [],
  paymentMethods: [],
  orders: new Map(),
  cards: new Map(),
  transactions: [],
  notifications: [],
  devices: new Map(),
  wallets: new Map(),
  inventory: new Map(),
  distributions: new Map(),
  quotes: new Map(),
  tickets: [],
  idempotency: new Map(),
  /** The one live RADIUS session, keyed by userId. Architecture §31. */
  liveSessions: new Map(),
};

const CUSTOMER_ID = 'u_customer';
const SUPPLIER_ID = 'u_supplier';

/**
 * Two accounts, so both roles can be exercised without a registration flow.
 * Any password is accepted — see routes.mjs. This is a fixture, not a gate.
 */
db.users.set('+967771234567', {
  id: CUSTOMER_ID,
  fullName: 'Ahmed Al-Kareem',
  phone: '+967771234567',
  email: 'ahmed@example.com',
  role: 'customer',
  locale: 'ar',
  region: 'sanaa',
  createdAt: agoHours(2000),
});

db.users.set('+967712345678', {
  id: SUPPLIER_ID,
  fullName: 'Saleh Mohammed',
  phone: '+967712345678',
  role: 'supplier',
  locale: 'ar',
  region: 'sanaa',
  businessName: 'Al-Noor Communications',
  city: "Sana'a",
  createdAt: agoHours(5000),
});

export const DEMO = { CUSTOMER_ID, SUPPLIER_ID };

db.packages = [
  {
    id: 'pkg_1gb',
    name: { en: '1 GB Package', ar: 'باقة 1 جيجابايت' },
    price: yer(40_000),
    wholesalePrice: yer(32_000),
    dataLimitBytes: 1 * GB,
    timeLimitSeconds: 0,
    validitySeconds: 1 * DAY,
    uploadBps: 1_000_000,
    downloadBps: 2_000_000,
    isActive: true,
    iconType: 'basic',
    sortOrder: 1,
  },
  {
    id: 'pkg_5gb',
    name: { en: '5 GB Package', ar: 'باقة 5 جيجابايت' },
    price: yer(150_000),
    wholesalePrice: yer(120_000),
    dataLimitBytes: 5 * GB,
    timeLimitSeconds: 0,
    validitySeconds: 7 * DAY,
    uploadBps: 2_000_000,
    downloadBps: 4_000_000,
    isActive: true,
    badge: 'popular',
    iconType: 'fast',
    sortOrder: 2,
  },
  {
    id: 'pkg_10gb',
    name: { en: '10 GB Package', ar: 'باقة 10 جيجابايت' },
    price: yer(250_000),
    wholesalePrice: yer(200_000),
    dataLimitBytes: 10 * GB,
    timeLimitSeconds: 0,
    validitySeconds: 30 * DAY,
    uploadBps: 2_000_000,
    downloadBps: 5_000_000,
    isActive: true,
    iconType: 'power',
    sortOrder: 3,
  },
  {
    id: 'pkg_30gb',
    name: { en: '30 GB Package', ar: 'باقة 30 جيجابايت' },
    price: yer(600_000),
    wholesalePrice: yer(480_000),
    dataLimitBytes: 30 * GB,
    timeLimitSeconds: 0,
    validitySeconds: 30 * DAY,
    uploadBps: 3_000_000,
    downloadBps: 8_000_000,
    isActive: true,
    badge: 'bestValue',
    iconType: 'mega',
    sortOrder: 4,
  },
  {
    // Architecture §15: exists in the real database, and exercises the
    // time-limited path that data-only packages never touch.
    id: 'pkg_monthly',
    name: { en: 'Monthly Unlimited 3M', ar: 'الباقة الشهرية غير المحدودة' },
    price: yer(1_000_000),
    wholesalePrice: yer(850_000),
    dataLimitBytes: 0,
    timeLimitSeconds: 30 * DAY,
    validitySeconds: 30 * DAY,
    uploadBps: 2_000_000,
    downloadBps: 3_000_000,
    isActive: true,
    badge: 'new',
    iconType: 'mega',
    sortOrder: 5,
  },
];

db.paymentMethods = [
  { id: 'jawali', displayName: { en: 'Jawali', ar: 'جوالي' }, kind: 'wallet', requiresExternalStep: true, enabled: true },
  { id: 'jaib', displayName: { en: 'Jaib', ar: 'جيب' }, kind: 'wallet', requiresExternalStep: true, enabled: true },
  { id: 'floosak', displayName: { en: 'Floosak', ar: 'فلوسك' }, kind: 'wallet', requiresExternalStep: true, enabled: true },
  { id: 'onecash', displayName: { en: 'ONE Cash', ar: 'ون كاش' }, kind: 'wallet', requiresExternalStep: true, enabled: true },
  { id: 'balance', displayName: { en: 'NetLink Balance', ar: 'رصيد نت لينك' }, kind: 'balance', requiresExternalStep: false, enabled: true },
  {
    id: 'card',
    displayName: { en: 'Debit / Credit Card', ar: 'بطاقة بنكية' },
    kind: 'card',
    requiresExternalStep: false,
    enabled: false,
    disabledReason: { en: 'Coming soon', ar: 'قريبًا' },
  },
];

db.wallets.set(SUPPLIER_ID, { balance: yer(6_500_000), updatedAt: now() });

db.inventory.set(SUPPLIER_ID, {
  pkg_1gb: 42,
  pkg_5gb: 18,
  pkg_10gb: 4,
});

/* ------------------------------------------------------------------ */
/* Card issuing                                                        */
/* ------------------------------------------------------------------ */

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no O/0, I/1 — read aloud

function randomCode(length = 6) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return out;
}

export function usernameTaken(username) {
  for (const card of db.cards.values()) {
    if (card.username.toUpperCase() === username.toUpperCase()) return true;
  }
  return false;
}

/** Random characters the customer cannot choose. This is the whole secret. */
const SUFFIX_LENGTH = 4;

/**
 * Builds a code.
 *
 * There is no password, so the code alone authenticates and it has to carry its
 * own entropy. The customer may pick the vanity middle — `AHMED` — but never
 * the suffix, which is always server-generated. Without that, anyone could
 * guess `NLAHMED` and spend someone else's balance. See API §12.1.
 */
export function makeUsername(vanity) {
  const clean = String(vanity ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^NL/, '')
    .slice(0, 6);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = `NL${clean}${randomCode(SUFFIX_LENGTH)}`;
    if (!usernameTaken(candidate)) return candidate;
  }
  return `NL${clean}${randomCode(SUFFIX_LENGTH + 2)}`;
}

/**
 * Issues one card, optionally carrying a previous card's unused balance onto
 * it. `carryFrom` is what makes a purchase a *top-up* rather than a fresh
 * start: the old card's remainder is added to the new package's allowance and
 * the old card is retired.
 */
export function issueCard(ownerId, pkg, desiredCode, carryFrom) {
  // A customer who chose `AHMED` keeps it across top-ups: only the random
  // suffix changes, so the code still rotates but stays recognisably theirs.
  const vanity = desiredCode ?? carryFrom?.vanity;

  const card = {
    id: id('card'),
    ownerId,
    vanity,
    username: makeUsername(vanity),
    realm: 'free',
    packageId: pkg.id,
    packageName: pkg.name,
    status: 'unused',
    expireReason: null,
    activatedAt: null,
    expiresAt: null,
    createdAt: now(),
    // Simulation counters, not part of the wire contract. `entitlement` is what
    // the code is owed in total — the package plus anything carried over.
    usage: { dataUsedBytes: 0, timeUsedSeconds: 0 },
    entitlement: {
      dataBytes: pkg.dataLimitBytes,
      timeSeconds: pkg.timeLimitSeconds,
      validitySeconds: pkg.validitySeconds,
    },
  };

  if (carryFrom) {
    const remaining = computeUsage(carryFrom);
    // Zero means unlimited, and unlimited plus anything is still unlimited.
    card.entitlement.dataBytes =
      pkg.dataLimitBytes === 0 || carryFrom.entitlement.dataBytes === 0
        ? 0
        : pkg.dataLimitBytes + (remaining.dataRemainingBytes ?? 0);
    card.entitlement.timeSeconds =
      pkg.timeLimitSeconds === 0 || carryFrom.entitlement.timeSeconds === 0
        ? 0
        : pkg.timeLimitSeconds + (remaining.timeRemainingSeconds ?? 0);

    card.replacesLoginId = `${carryFrom.username}@${carryFrom.realm}`;

    // An already-running code keeps running: the new validity starts now, and
    // the customer does not lose the days they had left.
    if (carryFrom.status === 'active') {
      card.status = 'active';
      card.activatedAt = now();
      const carriedValidity = remaining.validityRemainingSeconds ?? 0;
      card.entitlement.validitySeconds = pkg.validitySeconds + carriedValidity;
      card.expiresAt = inSeconds(card.entitlement.validitySeconds);
    }

    carryFrom.status = 'replaced';
    carryFrom.expireReason = null;
    carryFrom.replacedByCardId = card.id;
  }

  db.cards.set(card.id, card);
  return card;
}

/** The one usable code a customer holds, if any. */
export function currentCard(ownerId) {
  const mine = [...db.cards.values()].filter(
    (c) => c.ownerId === ownerId && (c.status === 'active' || c.status === 'unused'),
  );
  return (
    mine.find((c) => c.status === 'active') ??
    mine.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  );
}

/**
 * The `activate_card_after_accept` trigger (architecture §18), in JavaScript.
 * Validity begins here — at first successful authentication — not at purchase.
 */
export function activateCard(card) {
  if (card.status !== 'unused') return card;
  card.status = 'active';
  card.activatedAt = now();
  card.expiresAt = inSeconds(card.entitlement.validitySeconds);
  return card;
}

export function expireCard(card, reason) {
  card.status = 'expired';
  card.expireReason = reason;
  return card;
}

/* ------------------------------------------------------------------ */
/* Usage                                                               */
/* ------------------------------------------------------------------ */

/**
 * Architecture §23–25, but against the card's **entitlement** rather than its
 * package. They are the same figure until the customer tops up, at which point
 * the entitlement is the new package plus whatever the old code had left.
 */
export function computeUsage(card) {
  const { dataUsedBytes, timeUsedSeconds } = card.usage;
  const ent = card.entitlement;

  const dataRemainingBytes =
    ent.dataBytes === 0 ? null : Math.max(0, ent.dataBytes - dataUsedBytes);
  const timeRemainingSeconds =
    ent.timeSeconds === 0 ? null : Math.max(0, ent.timeSeconds - timeUsedSeconds);

  const validityRemainingSeconds = card.expiresAt
    ? Math.max(0, Math.floor((new Date(card.expiresAt).getTime() - Date.now()) / 1000))
    : null;

  return {
    cardId: card.id,
    dataLimitBytes: ent.dataBytes,
    dataUsedBytes,
    dataRemainingBytes,
    timeLimitSeconds: ent.timeSeconds,
    timeUsedSeconds,
    timeRemainingSeconds,
    validitySeconds: ent.validitySeconds,
    validityRemainingSeconds,
    syncedAt: now(),
  };
}

/** Whichever limit runs out first kills the card. Architecture §17. */
export function enforceLimits(card) {
  if (card.status !== 'active') return card;
  const usage = computeUsage(card);
  if (usage.dataRemainingBytes === 0) return expireCard(card, 'data');
  if (usage.timeRemainingSeconds === 0) return expireCard(card, 'time');
  if (usage.validityRemainingSeconds === 0) return expireCard(card, 'validity');
  return card;
}

/* ------------------------------------------------------------------ */
/* Seeded history                                                      */
/* ------------------------------------------------------------------ */

/** One already-running card for the customer, so Home is not empty on first launch. */
const seedCard = issueCard(CUSTOMER_ID, db.packages[1], 'AHMED');
activateCard(seedCard);
seedCard.activatedAt = agoHours(60);
seedCard.expiresAt = new Date(Date.now() + 12 * 86_400_000).toISOString();
seedCard.usage.dataUsedBytes = Math.round(0.8 * GB);
seedCard.usage.timeUsedSeconds = 14_400;

db.liveSessions.set(CUSTOMER_ID, {
  sessionId: id('sess'),
  cardId: seedCard.id,

  // A dearer operator on purpose, so the Connect tab exercises the case
  // that is hard to reach by hand: coverage that costs us more than the
  // standard rate, where a byte of traffic spends more than a byte of the
  // customer's balance.
  //
  // Against a standard of 150, an operator at 340 is 2.2666 — which is
  // المرتفعات's real position on the fleet, not a number invented for a demo.
  networkName: 'شبكة المرتفعات · الحدة',
  routerId: 'r2',
  startedAt: new Date(Date.now() - 5040 * 1000).toISOString(),
  inputOctets: 180 * MB,
  outputOctets: 76 * MB,
  sessionSeconds: 5040,
  framedIpAddress: '10.5.50.37',
  uploadBps: 2_000_000,
  downloadBps: 4_000_000,
  costWeightBps: 22666,
});

db.transactions = [
  {
    id: id('txn'),
    userId: CUSTOMER_ID,
    type: 'purchase',
    title: { en: '5 GB Package', ar: 'باقة 5 جيجابايت' },
    amount: yer(150_000),
    status: 'completed',
    cardId: seedCard.id,
    createdAt: agoHours(2),
  },
  {
    id: id('txn'),
    userId: CUSTOMER_ID,
    type: 'usage',
    title: { en: 'NetLink · Hadda', ar: 'نت لينك · حدة' },
    amount: yer(0),
    deltaBytes: -512 * MB,
    status: 'completed',
    createdAt: agoHours(6),
  },
  {
    id: id('txn'),
    userId: CUSTOMER_ID,
    type: 'purchase',
    title: { en: '1 GB Package', ar: 'باقة 1 جيجابايت' },
    amount: yer(40_000),
    status: 'completed',
    createdAt: agoHours(30),
  },
  {
    id: id('txn'),
    userId: CUSTOMER_ID,
    type: 'usage',
    title: { en: 'NetLink · Al-Zubairi', ar: 'نت لينك · الزبيري' },
    amount: yer(0),
    deltaBytes: -307 * MB,
    status: 'completed',
    createdAt: agoHours(52),
  },
];

db.notifications = [
  {
    id: id('ntf'),
    userId: CUSTOMER_ID,
    type: 'purchase',
    title: { en: '5 GB Package activated', ar: 'تم تفعيل باقة 5 جيجابايت' },
    body: { en: 'Your package is ready. Tap to see your access code.', ar: 'باقتك جاهزة. اضغط لعرض رمز الدخول.' },
    read: false,
    createdAt: agoHours(2),
  },
  {
    id: id('ntf'),
    userId: CUSTOMER_ID,
    type: 'lowBalance',
    title: { en: 'Running low on data', ar: 'البيانات على وشك النفاد' },
    body: { en: 'Less than 15% of your package remains.', ar: 'تبقى أقل من 15% من باقتك.' },
    read: false,
    createdAt: agoHours(9),
  },
  {
    id: id('ntf'),
    userId: CUSTOMER_ID,
    type: 'expiry',
    title: { en: 'Package expiring soon', ar: 'الباقة على وشك الانتهاء' },
    body: { en: 'Your package expires in 3 days.', ar: 'تنتهي باقتك خلال 3 أيام.' },
    read: false,
    createdAt: agoHours(26),
  },
];

/** Prior sales, so the supplier dashboard has a history on first open. */
for (const [hours, pkgIndex, name, phone, channel, status] of [
  [1, 1, 'Fatima Abdullah', '+967773334444', 'whatsapp', 'redeemed'],
  [3, 0, 'Omar Hassan', '+967775556666', 'sms', 'delivered'],
  [5, 0, undefined, '+967739998888', 'sms', 'redeemed'],
  [28, 2, 'Nabil Saeed', '+967737778888', 'whatsapp', 'failed'],
]) {
  const pkg = db.packages[pkgIndex];
  const card = issueCard(SUPPLIER_ID, pkg);
  const distribution = {
    id: id('dist'),
    supplierId: SUPPLIER_ID,
    recipientName: name,
    recipientPhone: phone,
    packageId: pkg.id,
    packageName: pkg.name,
    channel,
    cost: pkg.wholesalePrice,
    retail: pkg.price,
    margin: yer(pkg.price.amount - pkg.wholesalePrice.amount),
    cardId: card.id,
    status,
    failureReason: status === 'failed' ? 'Recipient number unreachable' : undefined,
    sentAt: agoHours(hours),
    redeemedAt: status === 'redeemed' ? agoHours(hours - 0.5) : undefined,
  };
  db.distributions.set(distribution.id, distribution);
}

export { yer, id, now, inSeconds, agoHours, randomCode, MB, GB, DAY };
