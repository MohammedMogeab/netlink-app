/**
 * Handlers for the NetLink mock API.
 *
 * Each one is `({ params, query, body, headers, scenario, locale }) => json`.
 * Throw `HttpError` to return a contract error; return `undefined` for 204.
 */

import { HttpError } from './http-error.mjs';
import {
  MB,
  agoHours,
  computeUsage,
  currentCard,
  db,
  enforceLimits,
  id,
  inSeconds,
  issueCard,
  makeUsername,
  now,
  randomCode,
  usernameTaken,
  yer,
} from './db.mjs';

const OTP_CODE = '123456';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Fixture strings are `{ en, ar }`; the wire carries one, per Accept-Language. */
const tr = (value, locale) =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value[locale] ?? value.en) : value;

function requireAuth(headers) {
  const raw = headers.authorization ?? '';
  const token = raw.startsWith('Bearer ') ? raw.slice(7) : null;
  const userId = token ? db.sessions.get(token) : null;
  if (!userId) throw new HttpError(401, 'UNAUTHORIZED', 'Sign in to continue');
  return userId;
}

function userById(userId) {
  for (const user of db.users.values()) if (user.id === userId) return user;
  throw new HttpError(401, 'UNAUTHORIZED', 'Account no longer exists');
}

function requireSupplier(headers) {
  const userId = requireAuth(headers);
  const user = userById(userId);
  if (user.role !== 'supplier') {
    throw new HttpError(403, 'FORBIDDEN', 'This is only available to suppliers');
  }
  return user;
}

function issueTokens(user) {
  const accessToken = `mock.access.${user.id}.${randomCode(12)}`;
  const refreshToken = `mock.refresh.${user.id}.${randomCode(12)}`;
  db.sessions.set(accessToken, user.id);
  db.sessions.set(refreshToken, user.id);
  return { accessToken, refreshToken, expiresIn: 900, tokenType: 'Bearer' };
}

function serialiseUser(user) {
  const { ...rest } = user;
  return rest;
}

/**
 * There is no password: the code alone authenticates. That is why the code has
 * a server-generated random suffix and is safe to return on every fetch — it
 * is the credential, and the customer needs to be able to read it back.
 */
function serialiseCard(card, locale) {
  return {
    id: card.id,
    username: card.username,
    realm: card.realm,
    loginId: `${card.username}@${card.realm}`,
    replacesLoginId: card.replacesLoginId,
    replacedByCardId: card.replacedByCardId,
    packageId: card.packageId,
    packageName: tr(card.packageName, locale),
    status: card.status,
    expireReason: card.expireReason,
    activatedAt: card.activatedAt,
    expiresAt: card.expiresAt,
    createdAt: card.createdAt,
  };
}

function serialisePackage(pkg, locale, includeWholesale) {
  return {
    id: pkg.id,
    name: tr(pkg.name, locale),
    description: tr(pkg.description, locale),
    price: pkg.price,
    ...(includeWholesale ? { wholesalePrice: pkg.wholesalePrice } : {}),
    dataLimitBytes: pkg.dataLimitBytes,
    timeLimitSeconds: pkg.timeLimitSeconds,
    validitySeconds: pkg.validitySeconds,
    uploadBps: pkg.uploadBps,
    downloadBps: pkg.downloadBps,
    isActive: pkg.isActive,
    badge: pkg.badge,
    iconType: pkg.iconType,
    sortOrder: pkg.sortOrder,
  };
}

function serialiseOrder(order, locale) {
  return {
    id: order.id,
    status: order.status,
    packageId: order.packageId,
    packageName: tr(order.packageName, locale),
    quantity: order.quantity,
    unitPrice: order.unitPrice,
    total: order.total,
    paymentMethodId: order.paymentMethodId,
    payment: order.payment
      ? { ...order.payment, text: tr(order.payment.text, locale) }
      : undefined,
    recipient: order.recipient,
    cards: order.cards.map((cardId) => serialiseCard(db.cards.get(cardId), locale)),
    replacedLoginId: order.replacedLoginId,
    isTopUp: order.isTopUp,
    failureCode: order.failureCode,
    failureMessage: tr(order.failureMessage, locale),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

function serialiseDistribution(dist, locale) {
  const card = db.cards.get(dist.cardId);
  return {
    id: dist.id,
    recipientName: dist.recipientName,
    recipientPhone: dist.recipientPhone,
    packageId: dist.packageId,
    packageName: tr(dist.packageName, locale),
    channel: dist.channel,
    cost: dist.cost,
    retail: dist.retail,
    margin: dist.margin,
    cardId: dist.cardId,
    cardLoginId: card ? `${card.username}@${card.realm}` : '',
    status: dist.status,
    failureReason: dist.failureReason,
    sentAt: dist.sentAt,
    redeemedAt: dist.redeemedAt,
  };
}

/** Cursor is just an offset here. The contract only promises opacity. */
function paginate(items, query) {
  const limit = Math.min(Number(query.limit ?? 20), 100);
  const offset = Number(query.cursor ?? 0);
  const page = items.slice(offset, offset + limit);
  const next = offset + limit;
  return { items: page, ...(next < items.length ? { nextCursor: String(next) } : {}) };
}

/**
 * Replaying an `Idempotency-Key` returns the first result instead of acting
 * twice. This is the single most important behaviour for the backend team to
 * copy: without it, a retry on a flaky connection charges the customer twice.
 */
function idempotent(headers, produce) {
  const key = headers['idempotency-key'];
  if (!key) return produce();
  if (db.idempotency.has(key)) return db.idempotency.get(key);
  const result = produce();
  db.idempotency.set(key, result);
  return result;
}

function findPackage(packageId) {
  const pkg = db.packages.find((p) => p.id === packageId);
  if (!pkg) throw new HttpError(404, 'PACKAGE_UNAVAILABLE', 'That package is no longer offered');
  return pkg;
}

function recordTransaction(userId, entry) {
  const txn = { id: id('txn'), userId, status: 'completed', createdAt: now(), ...entry };
  db.transactions.unshift(txn);
  return txn;
}

function notify(userId, type, title, body, deepLink) {
  db.notifications.unshift({
    id: id('ntf'),
    userId,
    type,
    title,
    body,
    read: false,
    deepLink,
    createdAt: now(),
  });
}

/* ------------------------------------------------------------------ */
/* Order lifecycle simulation                                          */
/* ------------------------------------------------------------------ */

/**
 * Walks an order through its states on a timer, so the payment screen has
 * something real to poll. Wallet payments take longer than balance ones
 * because in the real world someone has to approve them on a handset.
 */
function scheduleOrderProgress(order, scenario) {
  if (scenario === 'payment-pending') return; // stuck on purpose

  const method = db.paymentMethods.find((m) => m.id === order.paymentMethodId);
  const settleAfter = method?.requiresExternalStep ? 5000 : 1200;

  setTimeout(() => {
    if (order.status === 'cancelled') return;

    if (scenario === 'payment-declined') {
      order.status = 'failed';
      order.failureCode = 'PAYMENT_DECLINED';
      order.failureMessage = {
        en: 'Your wallet declined the payment.',
        ar: 'رفضت محفظتك عملية الدفع.',
      };
      order.updatedAt = now();
      return;
    }

    order.status = 'paid';
    order.updatedAt = now();

    setTimeout(() => {
      const pkg = findPackage(order.packageId);

      /**
       * A customer holds one code at a time. Buying when they already have one
       * is a *top-up*: the remaining balance is carried onto a freshly issued
       * code and the old one is retired. Buying for someone else, or as a
       * supplier, issues standalone codes instead.
       */
      const existing =
        order.recipient || order.quantity > 1 ? undefined : currentCard(order.userId);

      for (let i = 0; i < order.quantity; i += 1) {
        const card = issueCard(
          order.userId,
          pkg,
          i === 0 ? order.desiredCode : undefined,
          i === 0 ? existing : undefined,
        );
        order.cards.push(card.id);
      }

      order.isTopUp = Boolean(existing);
      if (existing) order.replacedLoginId = `${existing.username}@${existing.realm}`;

      order.status = 'fulfilled';
      order.updatedAt = now();

      recordTransaction(order.userId, {
        type: 'purchase',
        title: pkg.name,
        amount: order.total,
        orderId: order.id,
        cardId: order.cards[0],
      });
      notify(
        order.userId,
        'purchase',
        order.isTopUp
          ? { en: 'Balance topped up — new code', ar: 'تم شحن الرصيد — رمز جديد' }
          : { en: `${tr(pkg.name, 'en')} activated`, ar: `تم تفعيل ${tr(pkg.name, 'ar')}` },
        order.isTopUp
          ? {
              en: 'Your balance has been added and your code has changed. Tap to see it.',
              ar: 'تمت إضافة رصيدك وتغيّر رمزك. اضغط لعرضه.',
            }
          : {
              en: 'Your package is ready. Tap to see your access code.',
              ar: 'باقتك جاهزة. اضغط لعرض رمز الدخول.',
            },
        `netlink://cards/${order.cards[0]}`,
      );
    }, 1400);
  }, settleAfter);
}

/* ------------------------------------------------------------------ */
/* Accounting tick                                                     */
/* ------------------------------------------------------------------ */

/**
 * Stands in for RADIUS interim accounting (architecture §3, every minute).
 *
 * Two speeds, because the two things you want from it conflict. The default is
 * gentle enough that the seeded card survives a full day's work, so the fixture
 * state is the same in the afternoon as it was in the morning. `MOCK_DRAIN=fast`
 * burns roughly a gigabyte a minute, for when you actually want to watch the
 * balance card move and see a card expire with a real `expireReason` — which is
 * otherwise very hard to test.
 */
const TICK_MS = 5000;
const FAST_DRAIN = process.env.MOCK_DRAIN === 'fast';
const DRAIN_SCALE = FAST_DRAIN ? 24 : 1;

setInterval(() => {
  for (const [userId, session] of db.liveSessions) {
    const card = db.cards.get(session.cardId);
    if (!card || card.status === 'expired' || card.status === 'disabled') {
      db.liveSessions.delete(userId);
      continue;
    }

    // ~0.25 MB/tick at the default scale — about 3 MB a minute, which a 5 GB
    // card takes well over a day to exhaust.
    const input = Math.round((0.1 * MB + Math.random() * 0.25 * MB) * DRAIN_SCALE);
    const output = Math.round((0.02 * MB + Math.random() * 0.08 * MB) * DRAIN_SCALE);

    session.inputOctets += input;
    session.outputOctets += output;
    session.sessionSeconds += TICK_MS / 1000;

    card.usage.dataUsedBytes += input + output;
    card.usage.timeUsedSeconds += TICK_MS / 1000;

    const before = card.status;
    enforceLimits(card);
    if (card.status !== before) {
      db.liveSessions.delete(userId);
      notify(
        userId,
        'expiry',
        { en: 'Package finished', ar: 'انتهت الباقة' },
        {
          en: `Your package ran out of ${card.expireReason}.`,
          ar: 'انتهت باقتك.',
        },
      );
    }
  }
}, TICK_MS).unref?.();

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

export const routes = [
  /* -------------------------------- meta -------------------------------- */
  {
    method: 'GET',
    path: '/v1/meta/health',
    handler: () => ({ status: 'ok', time: now() }),
  },
  {
    method: 'GET',
    path: '/v1/meta/config',
    handler: ({ locale }) => ({
      minSupportedAppVersion: '1.0.0',
      recommendedAppVersion: '1.0.0',
      currency: 'YER',
      region: 'sanaa',
      defaultRealm: 'free',
      supportChannels: [
        { kind: 'whatsapp', value: '+967730000000', hours: locale === 'ar' ? 'يوميًا 8ص–10م' : 'Daily 8am–10pm' },
        { kind: 'phone', value: '+967710000000' },
        { kind: 'email', value: 'support@netlink.cc' },
      ],
      features: {
        customPackages: true,
        vanityCodes: true,
        gifting: true,
        supplierBuyOnDemand: true,
        walletTopUp: true,
      },
    }),
  },
  {
    method: 'GET',
    path: '/v1/network/probe',
    handler: () => ({ reachable: true, realm: 'free' }),
  },

  /* -------------------------------- auth -------------------------------- */
  {
    method: 'POST',
    path: '/v1/auth/register',
    handler: ({ body }) => {
      if (!body?.phone) throw new HttpError(422, 'VALIDATION_FAILED', 'Phone is required', { details: { phone: 'required' } });
      if (db.users.has(body.phone)) {
        throw new HttpError(409, 'PHONE_ALREADY_REGISTERED', 'That number already has an account');
      }
      const challengeId = id('chg');
      db.challenges.set(challengeId, {
        purpose: 'register',
        phone: body.phone,
        pending: {
          id: id('u'),
          fullName: body.fullName,
          phone: body.phone,
          role: body.role ?? 'customer',
          locale: body.locale ?? 'ar',
          region: 'sanaa',
          businessName: body.businessName,
          city: body.city,
          createdAt: now(),
        },
        attemptsRemaining: 5,
        expiresAt: inSeconds(300),
      });
      return {
        challengeId,
        maskedPhone: body.phone.replace(/(\+\d{4})\d+(\d{3})/, '$1••••$2'),
        expiresAt: inSeconds(300),
        attemptsRemaining: 5,
        resendAfter: 30,
      };
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/login',
    handler: ({ body }) => {
      const user = db.users.get(body?.phone);
      // Any password works: this is a fixture, and gating it only slows people
      // down. The real backend obviously must not do this.
      if (!user) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Wrong number or password');

      const device = body?.device;
      if (device?.installationId) {
        db.devices.set(`${user.id}:${device.installationId}`, {
          id: device.installationId,
          userId: user.id,
          name: device.name ?? 'Unknown device',
          platform: device.platform ?? 'android',
          lastActiveAt: now(),
        });
      }
      return { ...issueTokens(user), user: serialiseUser(user) };
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/otp/verify',
    handler: ({ body, scenario }) => {
      const challenge = db.challenges.get(body?.challengeId);
      if (!challenge) throw new HttpError(404, 'CHALLENGE_NOT_FOUND', 'Start again, please');
      if (new Date(challenge.expiresAt) < new Date()) {
        throw new HttpError(410, 'OTP_EXPIRED', 'That code has expired');
      }
      if (scenario === 'otp-invalid' || body?.code !== OTP_CODE) {
        challenge.attemptsRemaining -= 1;
        if (challenge.attemptsRemaining <= 0) db.challenges.delete(body.challengeId);
        throw new HttpError(401, 'OTP_INVALID', 'That code is not right', {
          details: { attemptsRemaining: String(Math.max(0, challenge.attemptsRemaining)) },
        });
      }

      db.challenges.delete(body.challengeId);

      if (challenge.purpose === 'register') {
        db.users.set(challenge.phone, challenge.pending);
        if (challenge.pending.role === 'supplier') {
          db.wallets.set(challenge.pending.id, { balance: yer(0), updatedAt: now() });
          db.inventory.set(challenge.pending.id, {});
        }
      }
      const user = db.users.get(challenge.phone);
      return { ...issueTokens(user), user: serialiseUser(user) };
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/otp/resend',
    handler: ({ body }) => {
      const challenge = db.challenges.get(body?.challengeId);
      if (!challenge) throw new HttpError(404, 'CHALLENGE_NOT_FOUND', 'Start again, please');
      challenge.expiresAt = inSeconds(300);
      challenge.attemptsRemaining = 5;
      return {
        challengeId: body.challengeId,
        maskedPhone: challenge.phone.replace(/(\+\d{4})\d+(\d{3})/, '$1••••$2'),
        expiresAt: challenge.expiresAt,
        attemptsRemaining: 5,
        resendAfter: 30,
      };
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/password/forgot',
    handler: ({ body }) => {
      // Always answered the same way, registered or not: telling a caller which
      // numbers exist is an account-enumeration hole.
      const challengeId = id('chg');
      db.challenges.set(challengeId, {
        purpose: 'reset',
        phone: body?.phone,
        attemptsRemaining: 5,
        expiresAt: inSeconds(300),
      });
      return {
        challengeId,
        maskedPhone: String(body?.phone ?? '').replace(/(\+\d{4})\d+(\d{3})/, '$1••••$2'),
        expiresAt: inSeconds(300),
        attemptsRemaining: 5,
        resendAfter: 30,
      };
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/password/reset',
    handler: ({ body }) => {
      const challenge = db.challenges.get(body?.challengeId);
      if (!challenge) throw new HttpError(404, 'CHALLENGE_NOT_FOUND', 'Start again, please');
      if (body?.code !== OTP_CODE) throw new HttpError(401, 'OTP_INVALID', 'That code is not right');
      db.challenges.delete(body.challengeId);
      return undefined;
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/password/change',
    handler: ({ headers }) => {
      requireAuth(headers);
      return undefined;
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/refresh',
    handler: ({ body }) => {
      const userId = db.sessions.get(body?.refreshToken);
      if (!userId) throw new HttpError(401, 'TOKEN_EXPIRED', 'Please sign in again');
      return issueTokens(userById(userId));
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/logout',
    handler: ({ headers }) => {
      const raw = headers.authorization ?? '';
      db.sessions.delete(raw.replace('Bearer ', ''));
      return undefined;
    },
  },

  /* --------------------------------- me --------------------------------- */
  {
    method: 'GET',
    path: '/v1/me',
    handler: ({ headers }) => serialiseUser(userById(requireAuth(headers))),
  },
  {
    method: 'PATCH',
    path: '/v1/me',
    handler: ({ headers, body }) => {
      const user = userById(requireAuth(headers));
      Object.assign(user, {
        fullName: body?.fullName ?? user.fullName,
        email: body?.email ?? user.email,
        locale: body?.locale ?? user.locale,
        businessName: body?.businessName ?? user.businessName,
        city: body?.city ?? user.city,
      });
      return serialiseUser(user);
    },
  },
  {
    method: 'POST',
    path: '/v1/me/deletion-request',
    handler: ({ headers }) => {
      requireAuth(headers);
      return { scheduledFor: inSeconds(30 * 86_400) };
    },
  },
  {
    method: 'GET',
    path: '/v1/me/devices',
    handler: ({ headers }) => {
      const userId = requireAuth(headers);
      const mine = [...db.devices.values()].filter((d) => d.userId === userId);
      if (mine.length === 0) {
        // Always show at least the device asking, or the screen looks broken.
        mine.push({ id: 'this-device', userId, name: 'This device', platform: 'android', lastActiveAt: now() });
      }
      return mine.map((d, index) => ({
        id: d.id,
        name: d.name,
        platform: d.platform,
        lastActiveAt: d.lastActiveAt,
        isCurrent: index === 0,
      }));
    },
  },
  {
    method: 'DELETE',
    path: '/v1/me/devices/:id',
    handler: ({ headers, params }) => {
      const userId = requireAuth(headers);
      db.devices.delete(`${userId}:${params.id}`);
      return undefined;
    },
  },
  {
    method: 'GET',
    path: '/v1/me/notifications',
    handler: ({ headers, query, locale }) => {
      const userId = requireAuth(headers);
      const mine = db.notifications
        .filter((n) => n.userId === userId)
        .map((n) => ({ ...n, title: tr(n.title, locale), body: tr(n.body, locale), userId: undefined }));
      return paginate(mine, query);
    },
  },
  {
    method: 'GET',
    path: '/v1/me/notifications/unread-count',
    handler: ({ headers }) => {
      const userId = requireAuth(headers);
      return { count: db.notifications.filter((n) => n.userId === userId && !n.read).length };
    },
  },
  {
    method: 'POST',
    path: '/v1/me/notifications/:id/read',
    handler: ({ headers, params }) => {
      requireAuth(headers);
      const notification = db.notifications.find((n) => n.id === params.id);
      if (notification) notification.read = true;
      return undefined;
    },
  },
  {
    method: 'POST',
    path: '/v1/me/notifications/read-all',
    handler: ({ headers }) => {
      const userId = requireAuth(headers);
      db.notifications.forEach((n) => {
        if (n.userId === userId) n.read = true;
      });
      return undefined;
    },
  },
  {
    method: 'GET',
    path: '/v1/me/transactions',
    handler: ({ headers, query, locale }) => {
      const userId = requireAuth(headers);
      const mine = db.transactions
        .filter((t) => t.userId === userId && (!query.type || t.type === query.type))
        .map((t) => ({ ...t, title: tr(t.title, locale), subtitle: tr(t.subtitle, locale), userId: undefined }));
      return paginate(mine, query);
    },
  },
  {
    method: 'GET',
    path: '/v1/me/transactions/:id',
    handler: ({ headers, params, locale }) => {
      const userId = requireAuth(headers);
      const txn = db.transactions.find((t) => t.id === params.id && t.userId === userId);
      if (!txn) throw new HttpError(404, 'NOT_FOUND', 'No such transaction');
      return { ...txn, title: tr(txn.title, locale), subtitle: tr(txn.subtitle, locale), userId: undefined };
    },
  },

  /* ------------------------------ catalogue ----------------------------- */
  {
    method: 'GET',
    path: '/v1/packages',
    handler: ({ headers, query, locale }) => {
      // Readable without auth so the walled-garden purchase path can work.
      const userId = db.sessions.get((headers.authorization ?? '').replace('Bearer ', ''));
      const role = query.role ?? (userId ? userById(userId).role : 'customer');
      return db.packages
        .filter((p) => p.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((p) => serialisePackage(p, locale, role === 'supplier'));
    },
  },
  {
    method: 'GET',
    path: '/v1/packages/code-availability',
    handler: ({ query }) => {
      const code = String(query.code ?? '').toUpperCase();
      const suggestions = () =>
        Array.from({ length: 3 }, () => `NL${randomCode(4)}`).filter((c) => !usernameTaken(c));

      if (!/^NL[A-Z0-9]{4,10}$/.test(code)) {
        return { code, available: false, reason: 'invalidFormat', suggestions: suggestions() };
      }
      if (usernameTaken(code)) {
        return { code, available: false, reason: 'taken', suggestions: suggestions() };
      }
      return { code, available: true, suggestions: [] };
    },
  },
  {
    method: 'GET',
    path: '/v1/packages/:id',
    handler: ({ headers, params, locale }) => {
      const userId = db.sessions.get((headers.authorization ?? '').replace('Bearer ', ''));
      const role = userId ? userById(userId).role : 'customer';
      return serialisePackage(findPackage(params.id), locale, role === 'supplier');
    },
  },
  {
    method: 'POST',
    path: '/v1/packages/quote',
    handler: ({ headers, body }) => {
      const userId = requireAuth(headers);
      const role = userById(userId).role;

      const dataMb = Number(body?.dataMb ?? 0);
      if (!Number.isFinite(dataMb) || dataMb < 100 || dataMb > 200 * 1024) {
        throw new HttpError(422, 'VALIDATION_FAILED', 'Choose between 100 MB and 200 GB', {
          details: { dataMb: 'out_of_range' },
        });
      }

      // Pricing lives on the server precisely so it can be a curve. Bigger
      // bundles get cheaper per GB; the client must never try to reproduce this.
      const gb = dataMb / 1024;
      const basePerGb = 40_000;
      const discount = Math.min(0.3, Math.log10(Math.max(gb, 1)) * 0.18);
      const perGb = Math.round(basePerGb * (1 - discount));
      const validityDays = Number(body?.validityDays ?? (gb >= 10 ? 30 : gb >= 5 ? 7 : 1));
      const quantity = Math.max(1, Number(body?.quantity ?? 1));

      const unit = Math.round(perGb * gb);
      const wholesaleUnit = Math.round(unit * 0.8);

      if (body?.desiredCode) {
        const code = String(body.desiredCode).toUpperCase();
        if (!/^NL[A-Z0-9]{4,10}$/.test(code)) {
          throw new HttpError(422, 'CODE_INVALID', 'Codes start with NL and are 6–12 characters');
        }
        if (usernameTaken(code)) throw new HttpError(409, 'CODE_TAKEN', 'That code is already in use');
      }

      const quote = {
        quoteId: id('qt'),
        userId,
        dataLimitBytes: Math.round(dataMb * MB),
        timeLimitSeconds: 0,
        validitySeconds: validityDays * 86_400,
        uploadBps: 2_000_000,
        downloadBps: 4_000_000,
        quantity,
        unitPrice: yer(unit),
        total: yer(unit * quantity),
        ...(role === 'supplier' ? { wholesaleTotal: yer(wholesaleUnit * quantity) } : {}),
        pricePerGb: yer(perGb),
        desiredCode: body?.desiredCode?.toUpperCase(),
        expiresAt: inSeconds(600),
      };
      db.quotes.set(quote.quoteId, quote);
      return { ...quote, userId: undefined };
    },
  },
  {
    method: 'GET',
    path: '/v1/payment-methods',
    handler: ({ locale }) =>
      db.paymentMethods.map((m) => ({
        ...m,
        displayName: tr(m.displayName, locale),
        disabledReason: tr(m.disabledReason, locale),
      })),
  },

  /* -------------------------------- orders ------------------------------ */
  {
    method: 'POST',
    path: '/v1/orders',
    handler: ({ headers, body, scenario, locale }) => {
      const userId = requireAuth(headers);

      return idempotent(headers, () => {
        const method = db.paymentMethods.find((m) => m.id === body?.paymentMethodId);
        if (!method || !method.enabled) {
          throw new HttpError(422, 'PAYMENT_METHOD_UNAVAILABLE', 'Choose a different payment method');
        }

        let pkg;
        let quantity = Math.max(1, Number(body?.quantity ?? 1));
        let unitPrice;
        let desiredCode;

        if (body?.quoteId) {
          const quote = db.quotes.get(body.quoteId);
          if (!quote) throw new HttpError(404, 'QUOTE_EXPIRED', 'That price is no longer valid');
          if (new Date(quote.expiresAt) < new Date()) {
            throw new HttpError(410, 'QUOTE_EXPIRED', 'That price has expired — please re-check');
          }
          // A quote becomes a one-off package so the rest of the flow, and the
          // cards it issues, are identical to a catalogue purchase.
          pkg = {
            id: `pkg_custom_${quote.quoteId}`,
            name: { en: 'Custom Package', ar: 'باقة مخصصة' },
            price: quote.unitPrice,
            wholesalePrice: quote.wholesaleTotal ?? quote.unitPrice,
            dataLimitBytes: quote.dataLimitBytes,
            timeLimitSeconds: quote.timeLimitSeconds,
            validitySeconds: quote.validitySeconds,
            uploadBps: quote.uploadBps,
            downloadBps: quote.downloadBps,
            isActive: true,
            iconType: 'fast',
            sortOrder: 99,
          };
          db.packages.push(pkg);
          quantity = quote.quantity;
          unitPrice = quote.unitPrice;
          desiredCode = quote.desiredCode;
        } else {
          pkg = findPackage(body?.packageId);
          unitPrice = pkg.price;
        }

        const total = yer(unitPrice.amount * quantity);

        const order = {
          id: id('ord'),
          userId,
          status: method.requiresExternalStep ? 'awaitingPayment' : 'pending',
          packageId: pkg.id,
          packageName: pkg.name,
          quantity,
          unitPrice,
          total,
          paymentMethodId: method.id,
          desiredCode,
          recipient: body?.recipient,
          cards: [],
          payment: method.requiresExternalStep
            ? {
                kind: 'ussd',
                ussdCode: `*888*1*${Math.round(total.amount / 100)}#`,
                providerRef: randomCode(10),
                text: {
                  en: `Dial the code to approve ${Math.round(total.amount / 100).toLocaleString('en-US')} YER in ${tr(method.displayName, 'en')}.`,
                  ar: `اتصل بالرمز للموافقة على ${Math.round(total.amount / 100).toLocaleString('en-US')} ريال في ${tr(method.displayName, 'ar')}.`,
                },
                expiresAt: inSeconds(600),
              }
            : { kind: 'none' },
          createdAt: now(),
          updatedAt: now(),
        };

        db.orders.set(order.id, order);
        scheduleOrderProgress(order, scenario);
        return serialiseOrder(order, locale);
      });
    },
  },
  {
    method: 'GET',
    path: '/v1/orders',
    handler: ({ headers, query, locale }) => {
      const userId = requireAuth(headers);
      const mine = [...db.orders.values()]
        .filter((o) => o.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((o) => serialiseOrder(o, locale));
      return paginate(mine, query);
    },
  },
  {
    method: 'GET',
    path: '/v1/orders/:id',
    handler: ({ headers, params, locale }) => {
      const userId = requireAuth(headers);
      const order = db.orders.get(params.id);
      if (!order || order.userId !== userId) throw new HttpError(404, 'NOT_FOUND', 'No such order');
      return serialiseOrder(order, locale);
    },
  },
  {
    method: 'POST',
    path: '/v1/orders/:id/refresh-payment',
    handler: ({ headers, params, locale }) => {
      const userId = requireAuth(headers);
      const order = db.orders.get(params.id);
      if (!order || order.userId !== userId) throw new HttpError(404, 'NOT_FOUND', 'No such order');
      return serialiseOrder(order, locale);
    },
  },
  {
    method: 'POST',
    path: '/v1/orders/:id/cancel',
    handler: ({ headers, params, locale }) => {
      const userId = requireAuth(headers);
      const order = db.orders.get(params.id);
      if (!order || order.userId !== userId) throw new HttpError(404, 'NOT_FOUND', 'No such order');
      if (order.status === 'fulfilled') {
        throw new HttpError(409, 'CONFLICT', 'That order has already been delivered');
      }
      order.status = 'cancelled';
      order.updatedAt = now();
      return serialiseOrder(order, locale);
    },
  },

  /* -------------------------------- cards ------------------------------- */
  {
    method: 'GET',
    path: '/v1/cards',
    handler: ({ headers, query, locale }) => {
      const userId = requireAuth(headers);
      const mine = [...db.cards.values()]
        .filter((c) => c.ownerId === userId && (!query.status || c.status === query.status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((c) => serialiseCard(c, locale));
      return paginate(mine, query);
    },
  },
  {
    method: 'GET',
    path: '/v1/cards/active',
    handler: ({ headers, locale }) => {
      const userId = requireAuth(headers);
      // One usable code per customer, so this is *the* card, not a pick.
      const card = currentCard(userId);
      if (!card) return { card: null, usage: null };
      return { card: serialiseCard(card, locale), usage: computeUsage(card) };
    },
  },
  {
    method: 'POST',
    path: '/v1/cards/claim',
    handler: ({ headers, body, locale }) => {
      const userId = requireAuth(headers);
      const username = String(body?.loginId ?? '').split('@')[0].toUpperCase();
      const voucher = [...db.cards.values()].find((c) => c.username === username);

      if (!voucher) throw new HttpError(404, 'CARD_NOT_FOUND', 'We could not find that voucher');
      if (voucher.status === 'expired') {
        throw new HttpError(409, 'CARD_EXPIRED', 'That voucher has expired');
      }
      if (voucher.status === 'replaced') {
        throw new HttpError(409, 'CONFLICT', 'That voucher has already been used');
      }

      const existing = currentCard(userId);

      // With no code of their own, the voucher simply becomes theirs — no new
      // code to learn, which is the point of buying one for somebody.
      if (!existing) {
        voucher.ownerId = userId;
        return serialiseCard(voucher, locale);
      }

      // Otherwise it behaves like a top-up: the voucher's balance moves onto
      // the customer's existing code, which keeps them on one code throughout.
      const carried = computeUsage(voucher);
      existing.entitlement.dataBytes =
        existing.entitlement.dataBytes === 0 || voucher.entitlement.dataBytes === 0
          ? 0
          : existing.entitlement.dataBytes + (carried.dataRemainingBytes ?? 0);
      existing.entitlement.timeSeconds =
        existing.entitlement.timeSeconds === 0 || voucher.entitlement.timeSeconds === 0
          ? 0
          : existing.entitlement.timeSeconds + (carried.timeRemainingSeconds ?? 0);

      voucher.status = 'replaced';
      voucher.replacedByCardId = existing.id;
      voucher.ownerId = userId;

      return serialiseCard(existing, locale);
    },
  },
  {
    method: 'POST',
    path: '/v1/cards/:id/rotate-code',
    handler: ({ headers, params, locale }) => {
      const userId = requireAuth(headers);
      const card = db.cards.get(params.id);
      if (!card || card.ownerId !== userId) throw new HttpError(404, 'CARD_NOT_FOUND', 'No such code');
      if (card.status === 'expired') throw new HttpError(409, 'CARD_EXPIRED', 'That code has expired');

      // The code is the whole credential, so rotation is the only recovery from
      // a leak. Balance, usage and validity all stay on the same card.
      const old = `${card.username}@${card.realm}`;
      card.username = makeUsername(card.vanity);
      card.replacesLoginId = old;

      // Evicts whoever leaked into it — the point of rotating in the first
      // place, and necessary because only one session per card is allowed.
      for (const [owner, session] of db.liveSessions) {
        if (session.cardId === card.id) db.liveSessions.delete(owner);
      }
      return serialiseCard(card, locale);
    },
  },
  {
    method: 'GET',
    path: '/v1/cards/:id',
    handler: ({ headers, params, locale }) => {
      const userId = requireAuth(headers);
      const card = db.cards.get(params.id);
      if (!card || card.ownerId !== userId) throw new HttpError(404, 'CARD_NOT_FOUND', 'No such voucher');
      return serialiseCard(card, locale);
    },
  },
  {
    method: 'GET',
    path: '/v1/cards/:id/usage',
    handler: ({ headers, params }) => {
      const userId = requireAuth(headers);
      const card = db.cards.get(params.id);
      if (!card || card.ownerId !== userId) throw new HttpError(404, 'CARD_NOT_FOUND', 'No such voucher');
      return computeUsage(card);
    },
  },

  /* ------------------------------- network ------------------------------ */
  {
    method: 'GET',
    path: '/v1/network/session',
    handler: ({ headers }) => {
      const userId = requireAuth(headers);
      const session = db.liveSessions.get(userId);
      if (!session) return { session: null };

      /*
        dataLeftHere is computed here, not stored on the fixture.

        It is what the balance is worth in REAL bytes at this operator, and
        the real server derives it the same way for the same reason: the
        division has to match the one the login does when it tells the
        router how much to serve. A fixture holding a stale figure beside a
        changing balance would let this mock disagree with the server it
        stands in for, which is the one thing a mock must never do.

        Rounded DOWN, as internal/aaa rounds it. A phone promising more than
        the router allows is a customer cut off mid-page with data still on
        screen.
      */
      const card = db.cards.get(session.cardId);
      const remaining = card ? computeUsage(card).dataRemainingBytes : null;
      const weight = session.costWeightBps ?? 10000;

      const dataLeftHere =
        remaining === null || remaining === undefined
          ? null
          : weight > 0 && weight !== 10000
            ? Math.floor((remaining * 10000) / weight)
            : remaining;

      return {
        session: {
          ...session,
          inputOctets: Math.round(session.inputOctets),
          outputOctets: Math.round(session.outputOctets),
          sessionSeconds: Math.round(session.sessionSeconds),
          costWeightBps: weight,
          dataLeftHere,
        },
      };
    },
  },

  /* ------------------------------ supplier ------------------------------ */
  {
    method: 'GET',
    path: '/v1/supplier/summary',
    handler: ({ headers }) => {
      const user = requireSupplier(headers);
      const wallet = db.wallets.get(user.id) ?? { balance: yer(0) };
      const stock = db.inventory.get(user.id) ?? {};
      const mine = [...db.distributions.values()].filter((d) => d.supplierId === user.id);

      const dayAgo = Date.now() - 86_400_000;
      const monthAgo = Date.now() - 30 * 86_400_000;
      const sum = (rows, key) => rows.reduce((total, row) => total + row[key].amount, 0);

      const today = mine.filter((d) => new Date(d.sentAt).getTime() > dayAgo);
      const month = mine.filter((d) => new Date(d.sentAt).getTime() > monthAgo);

      return {
        walletBalance: wallet.balance,
        inventoryCount: Object.values(stock).reduce((a, b) => a + b, 0),
        salesToday: yer(sum(today, 'retail')),
        salesThisMonth: yer(sum(month, 'retail')),
        marginThisMonth: yer(sum(month, 'margin')),
        customerCount: new Set(mine.map((d) => d.recipientPhone)).size,
        lowStockPackageIds: Object.entries(stock)
          .filter(([, count]) => count < 10)
          .map(([packageId]) => packageId),
      };
    },
  },
  {
    method: 'GET',
    path: '/v1/supplier/wallet',
    handler: ({ headers }) => {
      const user = requireSupplier(headers);
      return db.wallets.get(user.id) ?? { balance: yer(0), updatedAt: now() };
    },
  },
  {
    method: 'POST',
    path: '/v1/supplier/wallet/top-ups',
    handler: ({ headers, body, scenario, locale }) => {
      const user = requireSupplier(headers);
      return idempotent(headers, () => {
        const method = db.paymentMethods.find((m) => m.id === body?.paymentMethodId);
        if (!method?.enabled) {
          throw new HttpError(422, 'PAYMENT_METHOD_UNAVAILABLE', 'Choose a different payment method');
        }
        const amount = body?.amount ?? yer(0);
        const order = {
          id: id('ord'),
          userId: user.id,
          status: 'awaitingPayment',
          packageId: 'wallet_topup',
          packageName: { en: 'Wallet top-up', ar: 'شحن المحفظة' },
          quantity: 1,
          unitPrice: amount,
          total: amount,
          paymentMethodId: method.id,
          cards: [],
          payment: {
            kind: 'ussd',
            ussdCode: `*888*1*${Math.round(amount.amount / 100)}#`,
            providerRef: randomCode(10),
            text: { en: 'Approve the transfer in your wallet app.', ar: 'وافق على التحويل في تطبيق محفظتك.' },
            expiresAt: inSeconds(600),
          },
          createdAt: now(),
          updatedAt: now(),
        };
        db.orders.set(order.id, order);

        setTimeout(() => {
          if (scenario === 'payment-declined') {
            order.status = 'failed';
            order.failureCode = 'PAYMENT_DECLINED';
            return;
          }
          const wallet = db.wallets.get(user.id);
          wallet.balance = yer(wallet.balance.amount + amount.amount);
          wallet.updatedAt = now();
          order.status = 'fulfilled';
          order.updatedAt = now();
          recordTransaction(user.id, { type: 'topup', title: order.packageName, amount });
        }, 5000);

        return serialiseOrder(order, locale);
      });
    },
  },
  {
    method: 'GET',
    path: '/v1/supplier/inventory',
    handler: ({ headers, locale }) => {
      const user = requireSupplier(headers);
      const stock = db.inventory.get(user.id) ?? {};
      return Object.entries(stock)
        .filter(([, count]) => count > 0)
        .map(([packageId, count]) => {
          const pkg = findPackage(packageId);
          return {
            packageId,
            packageName: tr(pkg.name, locale),
            dataLimitBytes: pkg.dataLimitBytes,
            validitySeconds: pkg.validitySeconds,
            count,
            wholesalePrice: pkg.wholesalePrice,
            retailPrice: pkg.price,
          };
        });
    },
  },
  {
    method: 'POST',
    path: '/v1/supplier/inventory/purchases',
    handler: ({ headers, body, scenario, locale }) => {
      const user = requireSupplier(headers);
      return idempotent(headers, () => {
        const pkg = findPackage(body?.packageId);
        const quantity = Math.max(1, Number(body?.quantity ?? 1));
        const cost = pkg.wholesalePrice.amount * quantity;
        const wallet = db.wallets.get(user.id);

        if (scenario === 'insufficient-balance' || wallet.balance.amount < cost) {
          throw new HttpError(
            402,
            'INSUFFICIENT_WALLET_BALANCE',
            'Top up your wallet to buy this stock',
            { details: { required: String(cost), available: String(wallet.balance.amount) } },
          );
        }

        wallet.balance = yer(wallet.balance.amount - cost);
        wallet.updatedAt = now();

        const stock = db.inventory.get(user.id) ?? {};
        stock[pkg.id] = (stock[pkg.id] ?? 0) + quantity;
        db.inventory.set(user.id, stock);

        const order = {
          id: id('ord'),
          userId: user.id,
          status: 'fulfilled',
          packageId: pkg.id,
          packageName: pkg.name,
          quantity,
          unitPrice: pkg.wholesalePrice,
          total: yer(cost),
          paymentMethodId: 'balance',
          cards: [],
          createdAt: now(),
          updatedAt: now(),
        };
        db.orders.set(order.id, order);
        recordTransaction(user.id, {
          type: 'inventoryPurchase',
          title: pkg.name,
          amount: yer(cost),
          orderId: order.id,
        });
        return serialiseOrder(order, locale);
      });
    },
  },
  {
    method: 'POST',
    path: '/v1/supplier/distributions',
    handler: ({ headers, body, scenario, locale }) => {
      const user = requireSupplier(headers);

      return idempotent(headers, () => {
        const recipients = body?.recipients ?? [];
        if (recipients.length === 0) {
          throw new HttpError(422, 'VALIDATION_FAILED', 'Choose at least one recipient', {
            details: { recipients: 'required' },
          });
        }

        let pkg;
        if (body?.quoteId) {
          const quote = db.quotes.get(body.quoteId);
          if (!quote) throw new HttpError(404, 'QUOTE_EXPIRED', 'That price is no longer valid');
          pkg = {
            id: `pkg_custom_${quote.quoteId}`,
            name: { en: 'Custom Package', ar: 'باقة مخصصة' },
            price: quote.unitPrice,
            wholesalePrice: quote.wholesaleTotal ?? quote.unitPrice,
            dataLimitBytes: quote.dataLimitBytes,
            timeLimitSeconds: quote.timeLimitSeconds,
            validitySeconds: quote.validitySeconds,
            uploadBps: quote.uploadBps,
            downloadBps: quote.downloadBps,
            isActive: true,
            iconType: 'fast',
            sortOrder: 99,
          };
          db.packages.push(pkg);
        } else {
          pkg = findPackage(body?.packageId);
        }

        const stock = db.inventory.get(user.id) ?? {};
        const held = stock[pkg.id] ?? 0;
        const shortfall = Math.max(0, recipients.length - held);

        // Buy-on-demand: the supplier should not have to pre-stock before a
        // sale. The shortfall is bought from the wallet in the same call.
        const wallet = db.wallets.get(user.id);
        const shortfallCost = pkg.wholesalePrice.amount * shortfall;
        if (shortfall > 0) {
          if (scenario === 'insufficient-balance' || wallet.balance.amount < shortfallCost) {
            throw new HttpError(
              402,
              'INSUFFICIENT_WALLET_BALANCE',
              'Top up your wallet to send these vouchers',
              { details: { required: String(shortfallCost), available: String(wallet.balance.amount) } },
            );
          }
          wallet.balance = yer(wallet.balance.amount - shortfallCost);
          wallet.updatedAt = now();
        }

        stock[pkg.id] = Math.max(0, held - (recipients.length - shortfall));
        db.inventory.set(user.id, stock);

        const batchId = id('batch');
        const distributions = recipients.map((recipient) => {
          const card = issueCard(user.id, pkg);
          const dist = {
            id: id('dist'),
            batchId,
            supplierId: user.id,
            recipientName: recipient.name,
            recipientPhone: recipient.phone,
            packageId: pkg.id,
            packageName: pkg.name,
            channel: body?.channel ?? 'sms',
            cost: pkg.wholesalePrice,
            retail: pkg.price,
            margin: yer(pkg.price.amount - pkg.wholesalePrice.amount),
            cardId: card.id,
            status: 'queued',
            sentAt: now(),
          };
          db.distributions.set(dist.id, dist);

          // The send is a server-side job. The supplier's phone is never asked
          // to open WhatsApp — that was the whole point of moving it here.
          setTimeout(() => {
            dist.status = scenario === 'delivery-failed' ? 'failed' : 'sent';
            if (dist.status === 'failed') dist.failureReason = 'Recipient number unreachable';
          }, 1500);
          setTimeout(() => {
            if (dist.status === 'sent') dist.status = 'delivered';
          }, 4000);

          return dist;
        });

        recordTransaction(user.id, {
          type: 'distribution',
          title: pkg.name,
          subtitle: { en: `${recipients.length} recipients`, ar: `${recipients.length} مستلمين` },
          amount: yer(pkg.price.amount * recipients.length),
        });

        return {
          batchId,
          totalCost: yer(pkg.wholesalePrice.amount * recipients.length),
          totalRetail: yer(pkg.price.amount * recipients.length),
          // Passwords are revealed here so the supplier can read the code out
          // over the phone if the SMS never lands.
          distributions: distributions.map((d) => serialiseDistribution(d, locale)),
        };
      });
    },
  },
  {
    method: 'GET',
    path: '/v1/supplier/distributions',
    handler: ({ headers, query, locale }) => {
      const user = requireSupplier(headers);
      const mine = [...db.distributions.values()]
        .filter((d) => d.supplierId === user.id && (!query.status || d.status === query.status))
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
        .map((d) => serialiseDistribution(d, locale));
      return paginate(mine, query);
    },
  },
  {
    method: 'GET',
    path: '/v1/supplier/distributions/:id',
    handler: ({ headers, params, locale }) => {
      const user = requireSupplier(headers);
      const dist = db.distributions.get(params.id);
      if (!dist || dist.supplierId !== user.id) throw new HttpError(404, 'NOT_FOUND', 'No such delivery');
      return serialiseDistribution(dist, locale);
    },
  },
  {
    method: 'POST',
    path: '/v1/supplier/distributions/:id/resend',
    handler: ({ headers, params, locale }) => {
      const user = requireSupplier(headers);
      const dist = db.distributions.get(params.id);
      if (!dist || dist.supplierId !== user.id) throw new HttpError(404, 'NOT_FOUND', 'No such delivery');
      // Free: the card already exists, so nothing is bought a second time.
      dist.status = 'queued';
      dist.failureReason = undefined;
      setTimeout(() => {
        dist.status = 'sent';
      }, 1500);
      return serialiseDistribution(dist, locale);
    },
  },
  {
    method: 'GET',
    path: '/v1/supplier/customers',
    handler: ({ headers, query }) => {
      const user = requireSupplier(headers);
      const byPhone = new Map();
      for (const dist of db.distributions.values()) {
        if (dist.supplierId !== user.id) continue;
        const existing = byPhone.get(dist.recipientPhone) ?? {
          id: `cus_${dist.recipientPhone.slice(-6)}`,
          name: dist.recipientName,
          phone: dist.recipientPhone,
          purchaseCount: 0,
          totalSpent: yer(0),
          lastPurchaseAt: dist.sentAt,
          isNetLinkUser: [...db.users.values()].some((u) => u.phone === dist.recipientPhone),
        };
        existing.purchaseCount += 1;
        existing.totalSpent = yer(existing.totalSpent.amount + dist.retail.amount);
        if (dist.sentAt > existing.lastPurchaseAt) existing.lastPurchaseAt = dist.sentAt;
        byPhone.set(dist.recipientPhone, existing);
      }
      const search = String(query.search ?? '').toLowerCase();
      const rows = [...byPhone.values()]
        .filter((c) => !search || c.phone.includes(search) || c.name?.toLowerCase().includes(search))
        .sort((a, b) => b.lastPurchaseAt.localeCompare(a.lastPurchaseAt));
      return paginate(rows, query);
    },
  },
  {
    method: 'POST',
    path: '/v1/supplier/contacts/match',
    handler: ({ headers, body }) => {
      requireSupplier(headers);
      const hashes = body?.phoneHashes ?? [];
      // Deterministic pseudo-match: the mock cannot reverse a hash, so it marks
      // roughly one in three as known. Enough to build and test the UI against.
      return {
        matches: hashes.map((phoneHash) => ({
          phoneHash,
          isNetLinkUser: [...phoneHash].reduce((a, c) => a + c.charCodeAt(0), 0) % 3 === 0,
        })),
      };
    },
  },
  {
    method: 'GET',
    path: '/v1/supplier/reports',
    handler: ({ headers, query, locale }) => {
      const user = requireSupplier(headers);
      const from = query.from ?? agoHours(24 * 30);
      const to = query.to ?? now();
      const rows = [...db.distributions.values()].filter(
        (d) => d.supplierId === user.id && d.sentAt >= from && d.sentAt <= to,
      );

      const sum = (list, key) => list.reduce((total, row) => total + row[key].amount, 0);
      const byDay = new Map();
      for (const row of rows) {
        const day = row.sentAt.slice(0, 10);
        const bucket = byDay.get(day) ?? { at: `${day}T00:00:00Z`, sales: 0, margin: 0, cardsSold: 0 };
        bucket.sales += row.retail.amount;
        bucket.margin += row.margin.amount;
        bucket.cardsSold += 1;
        byDay.set(day, bucket);
      }

      const byPackage = new Map();
      for (const row of rows) {
        const bucket = byPackage.get(row.packageId) ?? {
          packageId: row.packageId,
          packageName: tr(row.packageName, locale),
          cardsSold: 0,
          sales: 0,
        };
        bucket.cardsSold += 1;
        bucket.sales += row.retail.amount;
        byPackage.set(row.packageId, bucket);
      }

      return {
        from,
        to,
        granularity: query.granularity ?? 'day',
        totals: {
          sales: yer(sum(rows, 'retail')),
          cost: yer(sum(rows, 'cost')),
          margin: yer(sum(rows, 'margin')),
          cardsSold: rows.length,
          cardsRedeemed: rows.filter((r) => r.status === 'redeemed').length,
        },
        series: [...byDay.values()]
          .sort((a, b) => a.at.localeCompare(b.at))
          .map((b) => ({ at: b.at, sales: yer(b.sales), margin: yer(b.margin), cardsSold: b.cardsSold })),
        topPackages: [...byPackage.values()]
          .sort((a, b) => b.cardsSold - a.cardsSold)
          .map((b) => ({ ...b, sales: yer(b.sales) })),
      };
    },
  },

  /* ------------------------------- support ------------------------------ */
  {
    method: 'GET',
    path: '/v1/support/faqs',
    handler: ({ locale }) =>
      [
        {
          id: 'faq_connect',
          category: 'connecting',
          question: { en: 'How do I use my code?', ar: 'كيف أستخدم الرمز؟' },
          answer: {
            en: 'Connect to any NetLink Wi-Fi, open the login page, and enter your code. There is no password — the code is all you need.',
            ar: 'اتصل بأي شبكة نت لينك، وافتح صفحة الدخول، وأدخل الرمز. لا توجد كلمة مرور — الرمز وحده يكفي.',
          },
        },
        {
          id: 'faq_validity',
          category: 'buying',
          question: { en: 'When does my package start?', ar: 'متى تبدأ باقتي؟' },
          answer: {
            en: 'Validity begins the first time you connect successfully, not when you buy. An unused voucher does not lose days.',
            ar: 'تبدأ الصلاحية عند أول اتصال ناجح، وليس عند الشراء. القسيمة غير المستخدمة لا تفقد أيامها.',
          },
        },
        {
          id: 'faq_devices',
          category: 'connecting',
          question: { en: 'Can I use one code on two devices?', ar: 'هل أستخدم رمزًا واحدًا على جهازين؟' },
          answer: {
            en: 'No. One code allows one device online at a time. Disconnect the first device, then connect the second.',
            ar: 'لا. يسمح الرمز الواحد بجهاز واحد متصل في كل مرة. افصل الجهاز الأول ثم اتصل بالثاني.',
          },
        },
        {
          id: 'faq_payment',
          category: 'payment',
          question: { en: 'My wallet was charged but I got no code', ar: 'تم الخصم ولم أستلم الرمز' },
          answer: {
            en: 'Open the order from Activity and tap Refresh. If it is still pending after ten minutes, contact support with the order reference.',
            ar: 'افتح الطلب من النشاط واضغط تحديث. إذا بقي معلقًا بعد عشر دقائق، تواصل مع الدعم برقم الطلب.',
          },
        },
        {
          id: 'faq_supplier_send',
          category: 'supplier',
          question: { en: 'Does sending use my own SMS credit?', ar: 'هل يستخدم الإرسال رصيد رسائلي؟' },
          answer: {
            en: 'No. NetLink sends the voucher from our servers. Your phone is never used to deliver it.',
            ar: 'لا. ترسل نت لينك القسيمة من خوادمنا. لا يُستخدم هاتفك للإرسال.',
          },
        },
      ].map((faq) => ({
        ...faq,
        question: tr(faq.question, locale),
        answer: tr(faq.answer, locale),
      })),
  },
  {
    method: 'POST',
    path: '/v1/support/tickets',
    handler: ({ headers, body }) => {
      const userId = requireAuth(headers);
      const ticket = {
        id: id('tkt'),
        userId,
        reference: `NL-${randomCode(6)}`,
        subject: body?.subject,
        status: 'open',
        createdAt: now(),
      };
      db.tickets.unshift(ticket);
      return { id: ticket.id, reference: ticket.reference, status: ticket.status, createdAt: ticket.createdAt };
    },
  },
  {
    method: 'GET',
    path: '/v1/support/tickets',
    handler: ({ headers, query }) => {
      const userId = requireAuth(headers);
      return paginate(
        db.tickets
          .filter((t) => t.userId === userId)
          .map((t) => ({ id: t.id, reference: t.reference, status: t.status, createdAt: t.createdAt })),
        query,
      );
    },
  },
];
