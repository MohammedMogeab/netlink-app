# NetLink API

**Version 1 · Status: specification · Last updated 21 September 2026**

This is the contract between the NetLink mobile app and the NetLink backend. It is written for the team building the backend against MariaDB and FreeRADIUS, and it is normative: the app is already built against it, and a runnable reference implementation ships in [`mock-server/`](../mock-server/README.md).

Three files must agree. If you change one, change all three:

| File | Role |
|---|---|
| `docs/API.md` | This document — the human contract |
| `src/shared/api/contract.ts` | The same contract as TypeScript types |
| `mock-server/` | A runnable implementation you can diff against |

Background reading: [`Netlink_MikroTik_Architecture_Report.md`](./Netlink_MikroTik_Architecture_Report.md) for the RADIUS/MikroTik layer this API sits on top of, [`PRD.md`](./PRD.md) for why the product works this way, and [`SRS.md`](./SRS.md) for numbered functional requirements.

---

## 1. Conventions

### 1.1 Transport

- HTTPS only. TLS 1.2 minimum. Plain HTTP must be refused, not redirected.
- Base URL: `https://api-staging.netlinks.dev/v1`. Not `api.netlinks.dev` — that
  name resolves to the same host but has no server block and no certificate, so
  it fails the TLS handshake. See ARCHITECTURE.md section 5.
- The major version is in the path. Breaking changes mean `/v2`; additive fields do not.
- All requests and responses are JSON, UTF-8.

### 1.2 Naming and types

JSON is **camelCase**. The database is snake_case, so the API layer maps: `data_limit_bytes` → `dataLimitBytes`, `expire_reason` → `expireReason`. Do not leak column names onto the wire.

| Concept | Representation | Note |
|---|---|---|
| Money | `{ "amount": 150000, "currency": "YER" }` | `amount` is an **integer in minor units** — YER × 100. Never a float, never a formatted string. |
| Timestamps | `"2026-09-21T08:14:00Z"` | RFC 3339, always UTC, always `Z`. |
| Data volume | Integer **bytes** | Never megabytes. The client formats for display. |
| Durations | Integer **seconds** | Never days. |
| Phone numbers | E.164, `"+967771234567"` | The client normalises before sending; the server validates. |
| IDs | Opaque strings | The client never parses them. |

Omit optional fields rather than sending `null` — **except** where `null` itself is meaningful, which this document calls out explicitly (`expireReason`, `activatedAt`, `expiresAt`, `dataRemainingBytes`, `session`).

### 1.3 Standard headers

| Header | Direction | Purpose |
|---|---|---|
| `Authorization: Bearer <accessToken>` | → | Omitted on the endpoints marked *public*. |
| `Accept-Language: ar-YE` or `en` | → | The server returns localised `name`, `title`, `body`, `message` and payment instructions. |
| `X-Request-Id` | → | Client-generated. Log it; echo it back in error bodies. |
| `X-App-Version` | → | Used to decide `UPGRADE_REQUIRED`. |
| `Idempotency-Key` | → | Required on every write that moves money. See §1.6. |
| `Retry-After` | ← | Seconds, on `429` and `503`. |

### 1.4 Errors

Every non-2xx response has this body, and only this body:

```json
{
  "error": {
    "code": "INSUFFICIENT_WALLET_BALANCE",
    "message": "Top up your wallet to send these vouchers",
    "details": { "required": "400000", "available": "120000" },
    "requestId": "k3f2a-9d1c",
    "retryAfter": 5
  }
}
```

- `code` is the contract. The client branches on it and **never parses `message`**.
- `message` is human-facing and localised per `Accept-Language`. The app usually replaces it with its own translated string, but support staff read it in logs, so make it useful.
- `details` carries field-level validation failures keyed by request field, or extra context as above.

**Codes.** Adding a code is a breaking change for error handling; agree new ones before shipping.

| Code | HTTP | Meaning |
|---|---|---|
| `BAD_REQUEST` | 400 | Malformed request |
| `VALIDATION_FAILED` | 422 | Field-level failure; see `details` |
| `UNAUTHORIZED` | 401 | Missing or invalid access token |
| `TOKEN_EXPIRED` | 401 | Access token expired — the client will refresh and retry once |
| `FORBIDDEN` | 403 | Authenticated but not permitted (e.g. customer hitting a supplier route) |
| `NOT_FOUND` | 404 | No such resource |
| `CONFLICT` | 409 | State conflict |
| `RATE_LIMITED` | 429 | Too many requests; send `Retry-After` |
| `INTERNAL` | 500 | Unhandled server fault |
| `SERVICE_UNAVAILABLE` | 503 | Maintenance or dependency down |
| `UPGRADE_REQUIRED` | 426 | App build below `minSupportedAppVersion` |
| `INVALID_CREDENTIALS` | 401 | Wrong phone or password |
| `PHONE_ALREADY_REGISTERED` | 409 | Registration on an existing number |
| `PHONE_NOT_REGISTERED` | 404 | Reserved — see the enumeration note in §3.6 |
| `OTP_INVALID` | 401 | Wrong code; `details.attemptsRemaining` |
| `OTP_EXPIRED` | 410 | Challenge past `expiresAt` |
| `OTP_THROTTLED` | 429 | Too many sends; `retryAfter` |
| `CHALLENGE_NOT_FOUND` | 404 | Unknown or consumed `challengeId` |
| `ACCOUNT_SUSPENDED` | 403 | Administratively disabled |
| `PACKAGE_UNAVAILABLE` | 404 | Withdrawn or `is_active = 0` |
| `QUOTE_EXPIRED` | 410 | Quote past `expiresAt` — the client re-quotes |
| `CODE_TAKEN` | 409 | Vanity code already used as a `cards.username` |
| `CODE_INVALID` | 422 | Vanity code fails the format rule |
| `PAYMENT_METHOD_UNAVAILABLE` | 422 | Provider disabled or unknown |
| `PAYMENT_DECLINED` | 402 | Provider refused |
| `PAYMENT_TIMEOUT` | 408 | Customer never approved |
| `INSUFFICIENT_BALANCE` | 402 | Customer NetLink balance too low |
| `ORDER_NOT_FULFILLABLE` | 409 | Paid but cards cannot be issued — must trigger a refund |
| `CARD_NOT_FOUND` | 404 | No such card, or not owned by the caller |
| `CARD_EXPIRED` | 409 | `cards.status = 'expired'` |
| `CARD_DISABLED` | 409 | `cards.status = 'disabled'` |
| `INSUFFICIENT_WALLET_BALANCE` | 402 | Supplier wallet too low; `details.required` / `details.available` |
| `INSUFFICIENT_INVENTORY` | 409 | Stock short and buy-on-demand is off |
| `DISTRIBUTION_FAILED` | 502 | Messaging gateway rejected the batch |
| `RECIPIENT_UNREACHABLE` | 422 | Recipient number invalid |

### 1.5 Pagination

List endpoints return:

```json
{ "items": [ … ], "nextCursor": "20" }
```

`nextCursor` is **opaque** — the client passes it back as `?cursor=` and never interprets it. Its absence means the end of the collection. Requests accept `?limit=` (default 20, maximum 100).

### 1.6 Idempotency

Any request that creates a charge, debits a wallet, or issues a card **must** honour `Idempotency-Key`:

- First time a key is seen: process normally and store the response against the key.
- Key seen again: return the **stored response** verbatim, with the original status code. Do not act a second time.
- Keys are scoped per user and retained for at least 24 hours.

This is not optional. Yemeni mobile data drops constantly, the client retries on timeout, and without this a customer gets charged twice for one tap. Endpoints that require it are marked **Idempotent** below.

### 1.7 Rate limits

Suggested starting points, per user where authenticated and per IP otherwise:

| Group | Limit |
|---|---|
| `POST /auth/*` | 10 / 10 min |
| OTP send (`register`, `otp/resend`, `password/forgot`) | 3 / 10 min per phone |
| `POST /orders`, wallet and inventory writes | 30 / min |
| `GET` endpoints | 120 / min |
| `POST /supplier/distributions` | 20 / min, 500 recipients / hour |

---

## 2. Domain model

The API deliberately mirrors the database described in the architecture report rather than flattening it. The app does the flattening, in `src/shared/api/adapters.ts`.

### 2.1 Packages — three independent limits

From `packages` (architecture §14):

| Field | Column | Meaning |
|---|---|---|
| `dataLimitBytes` | `data_limit_bytes` | Total traffic, input + output |
| `timeLimitSeconds` | `time_limit_seconds` | **Cumulative connected time** |
| `validitySeconds` | `validity_seconds` | **Wall-clock life from first activation** |
| `uploadBps` / `downloadBps` | `upload_bps` / `download_bps` | Rate limit sent to MikroTik |

`timeLimitSeconds` is not `validitySeconds`. A package can allow 10 hours of connection spread over 30 days; those are two different counters and either can run out first.

`0` means **no limit of that kind**. Note the open item in architecture §15: `data_limit_bytes = 0` is not yet treated as unlimited by the enforcement logic, which currently reads zero as "no data left". This must be fixed before the monthly package ships.

### 2.2 Cards — the customer's code

From `cards` (architecture §16). A card is the thing FreeRADIUS authenticates.

```
status:        unused → active → expired      (or → disabled, administratively)
                     ↘ replaced               (superseded by a top-up)
expireReason:  data | time | validity         (null unless expired)
```

**`replaced` is NetLink's own state**, not one of the four in the architecture report. A card enters it when the customer tops up and receives a new code in its place. It must be rejected at authentication just like `expired`, but it is not an expiry — its balance was carried onto its successor, and `replacedByCardId` points there.

Four rules the API must preserve:

1. **There is no password.** The code alone authenticates. See §2.4 — this is a deliberate product decision and it constrains how codes are generated.
2. **A customer holds exactly one usable code at a time.** Buying when they already have one is a *top-up*, not a second voucher. See §2.3.
3. **Validity starts at first successful `Access-Accept`, not at purchase** (architecture §18). A code sitting unused loses no days, so `activatedAt` and `expiresAt` are `null` while `status = 'unused'`.
4. **One session per card at a time** (architecture §31). `GET /network/session` returns a single object, not a list.

The login the customer types at the MikroTik portal is `username@realm` — the realm suffix is what routes the request to the central FreeRADIUS server (architecture §4). The API returns this precomposed as `loginId`.

### 2.3 Top-up — how a purchase adds to a balance

A customer buying a package when they already hold a usable code does **not** receive a second voucher. Instead:

1. A new card is issued.
2. Its entitlement is **the new package plus whatever the old card had left** — data, cumulative time, and remaining validity.
3. If the old card was `active`, the new one is created `active` too, so the customer is not made to wait for validity to restart.
4. The old card becomes `replaced`, with `replacedByCardId` pointing at the new one.
5. The order carries `isTopUp: true` and `replacedLoginId`, so the app can tell the customer plainly that their previous code has stopped working.

This is why `ApiCardUsage.dataLimitBytes` means **"everything this code is entitled to"**, not "the size of the last package bought". Remaining data is `entitlement − SUM(acctinputoctets + acctoutputoctets)` where the entitlement accumulates across top-ups.

Zero still means unlimited, and unlimited plus anything is unlimited.

**Exceptions — these issue standalone codes, not top-ups:**

| Case | Why |
|---|---|
| `recipient` is set (a gift) | The code belongs to somebody else. |
| `quantity > 1` | Bulk purchase; each code is separate. |
| Supplier distributions | Sold on to customers who may not have an account at all. |

`POST /cards/claim` follows the same rule: a customer with no code takes the voucher over as-is; a customer who already has one gets the voucher's balance folded into their existing code, so they stay on one.

### 2.4 Codes are passwordless — what that forces

NetLink vouchers have **no password**. The customer types one code and connects. That is a deliberate choice: it halves what has to be read aloud, typed at a captive portal, or sent by SMS, and it removes an entire class of support call.

The consequence is not optional. **The code is the whole credential**, so:

- The code **must** carry a server-generated random suffix. A customer may choose a vanity middle part; they may never choose the whole code. `NLAHMED` alone would let anyone guess their way into someone's balance.
- Format: `NL` + optional vanity (up to 6 characters, customer-chosen) + **at least 4 random characters from a CSPRNG**. Use an unambiguous alphabet — no `O`/`0`, no `I`/`1`, since these get read aloud down a phone line.
- Because the code is not secret-in-storage the way a password hash is, it is returned on every fetch of the card. The customer needs to be able to read it back.
- Rate limiting at the RADIUS layer is therefore load-bearing, not optional. See §12.1.
- A leaked code is recoverable only by rotation: `POST /cards/{id}/rotate-code` (§7.5).

### 2.3 Usage — the three remaining calculations

`GET /cards/{id}/usage` implements architecture §23–25 exactly:

```
dataRemainingBytes       = data_limit_bytes  − SUM(acctinputoctets + acctoutputoctets)
timeRemainingSeconds     = time_limit_seconds − SUM(acctsessiontime)
validityRemainingSeconds = expires_at − NOW()            (null while unused)
```

Each is clamped at zero, and returns `null` when the corresponding limit is `0` (unlimited). When any reaches zero the card becomes `expired` with the matching `expireReason`.

---

## 3. Authentication

Bearer tokens. Access tokens are short-lived (**900 seconds** recommended); refresh tokens are long-lived and rotated on every use.

The client refreshes 60 seconds before expiry, and on a `401` refreshes once and retries the original request. If that retry also fails it clears the session and returns the user to Sign In. Concurrent 401s collapse into a single refresh call.

### 3.1 `POST /auth/register` · *public*

Creates a pending account and sends an OTP. **The account does not exist until `/auth/otp/verify` succeeds.**

```json
{
  "fullName": "Ahmed Al-Kareem",
  "phone": "+967771234567",
  "password": "…",
  "role": "customer",
  "businessName": "Al-Noor Communications",
  "city": "Sana'a",
  "locale": "ar"
}
```

`businessName` and `city` are supplier-only. → `200` [OtpChallenge](#otpchallenge) · `409 PHONE_ALREADY_REGISTERED` · `422 VALIDATION_FAILED`

### 3.2 `POST /auth/login` · *public*

```json
{
  "phone": "+967771234567",
  "password": "…",
  "device": { "installationId": "inst_…", "name": "Galaxy A14", "platform": "android", "osVersion": "13", "appVersion": "1.0.0", "pushToken": "…" }
}
```

Returns **either** an [AuthSession](#authsession) **or** an [OtpChallenge](#otpchallenge) when the server wants a code first — a new device, or a risk signal. The client checks for the presence of `accessToken` to tell them apart.

→ `200` · `401 INVALID_CREDENTIALS` · `403 ACCOUNT_SUSPENDED`

### 3.3 `POST /auth/otp/verify` · *public*

```json
{ "challengeId": "chg_…", "code": "123456", "device": { … } }
```

Completes registration, a new-device login, or a step-up. → `200` [AuthSession](#authsession) · `401 OTP_INVALID` (with `details.attemptsRemaining`) · `410 OTP_EXPIRED` · `404 CHALLENGE_NOT_FOUND`

Burn the challenge after five wrong attempts.

### 3.4 `POST /auth/otp/resend` · *public*

`{ "challengeId": "chg_…" }` → `200` [OtpChallenge](#otpchallenge) · `429 OTP_THROTTLED`

### 3.5 `POST /auth/refresh` · *public*

`{ "refreshToken": "…" }` → `200` [AuthTokens](#authtokens) · `401 TOKEN_EXPIRED`

Rotate the refresh token on every call and invalidate the old one. If a token that has already been rotated is presented again, treat it as theft: revoke the whole family and force a fresh sign-in.

### 3.6 `POST /auth/password/forgot` · *public*

`{ "phone": "+967771234567" }` → `200` [OtpChallenge](#otpchallenge)

**Always answer `200`, registered or not.** Returning `PHONE_NOT_REGISTERED` here would let anyone enumerate which Yemeni numbers hold NetLink accounts. The code is only actually sent if the account exists.

### 3.7 `POST /auth/password/reset` · *public*

`{ "challengeId": "chg_…", "code": "123456", "newPassword": "…" }` → `204` · `401 OTP_INVALID`

Revoke every refresh token for the account on success.

### 3.8 `POST /auth/password/change`

`{ "currentPassword": "…", "newPassword": "…" }` → `204` · `401 INVALID_CREDENTIALS`

### 3.9 `POST /auth/logout`

Revokes the presented tokens. → `204`. Always succeed from the client's point of view — it clears local tokens regardless.

---

## 4. Profile

### 4.1 `GET /me` → [User](#user)
### 4.2 `PATCH /me`

`{ "fullName": "…", "email": "…", "locale": "ar", "businessName": "…", "city": "…" }` → `200` [User](#user)

### 4.3 `POST /me/deletion-request`

`{ "reason": "…" }` → `200 { "scheduledFor": "2026-10-21T…Z" }`

Required by both app stores. Start a 30-day window, keep the account usable, and cancel it on next sign-in.

### 4.4 `GET /me/devices` → `Device[]`

```json
[{ "id": "inst_…", "name": "Galaxy A14", "platform": "android", "lastActiveAt": "…", "isCurrent": true }]
```

`isCurrent` must be true for exactly the device making the request; the UI refuses to offer signing it out.

### 4.5 `DELETE /me/devices/{id}` → `204`

Revokes that device's refresh tokens.

### 4.6 `GET /me/notifications` → `Page<Notification>`

```json
{ "id": "ntf_…", "type": "purchase", "title": "…", "body": "…", "read": false, "createdAt": "…", "deepLink": "netlink://cards/card_1" }
```

`type`: `purchase | lowBalance | expiry | promo | system | voucherReceived`

### 4.7 `GET /me/notifications/unread-count` → `{ "count": 3 }`
### 4.8 `POST /me/notifications/{id}/read` → `204`
### 4.9 `POST /me/notifications/read-all` → `204`

### 4.10 `GET /me/transactions` → `Page<Transaction>`

Query: `?type=`, `?cursor=`, `?limit=`

```json
{
  "id": "txn_…",
  "type": "purchase",
  "title": "5 GB Package",
  "subtitle": "Jawali",
  "amount": { "amount": 150000, "currency": "YER" },
  "deltaBytes": -536870912,
  "status": "completed",
  "orderId": "ord_…",
  "cardId": "card_…",
  "createdAt": "…"
}
```

`type`: `purchase | usage | topup | refund | inventoryPurchase | distribution`. `deltaBytes` appears only on `usage` rows and is negative.

### 4.11 `GET /me/transactions/{id}` → `Transaction`

---

## 5. Catalogue

### 5.1 `GET /packages` · *public*

Query: `?role=customer|supplier`

Readable **without authentication**. This is deliberate and load-bearing: a customer standing in a hotspot's walled garden has no internet, and must be able to see prices before they can pay. This path, `/meta/config` and `/network/probe` must be allowlisted on every partner router (see §11).

`wholesalePrice` is returned **only** for suppliers, and must be omitted entirely — not zeroed — for everyone else.

```json
[{
  "id": "pkg_5gb",
  "name": "5 GB Package",
  "price": { "amount": 150000, "currency": "YER" },
  "wholesalePrice": { "amount": 120000, "currency": "YER" },
  "dataLimitBytes": 5368709120,
  "timeLimitSeconds": 0,
  "validitySeconds": 604800,
  "uploadBps": 2000000,
  "downloadBps": 4000000,
  "isActive": true,
  "badge": "popular",
  "iconType": "fast",
  "sortOrder": 2
}]
```

`badge`: `popular | bestValue | new`. `iconType`: `basic | fast | power | mega` — presentation only.

### 5.2 `GET /packages/{id}` · *public* → `Package`

### 5.3 `POST /packages/quote` · **Idempotent optional**

The custom-package builder. The user drags a slider to any GB value; **the server prices it**. The client must never compute a price.

```json
{ "dataMb": 7168, "validityDays": 7, "desiredCode": "NLAHMED", "quantity": 1 }
```

→
```json
{
  "quoteId": "qt_…",
  "dataLimitBytes": 7516192768,
  "timeLimitSeconds": 0,
  "validitySeconds": 604800,
  "uploadBps": 2000000,
  "downloadBps": 4000000,
  "quantity": 1,
  "unitPrice": { "amount": 237405, "currency": "YER" },
  "total": { "amount": 237405, "currency": "YER" },
  "wholesaleTotal": { "amount": 189924, "currency": "YER" },
  "pricePerGb": { "amount": 33915, "currency": "YER" },
  "desiredCode": "NLAHMED",
  "expiresAt": "2026-09-21T20:30:19Z"
}
```

The `quoteId` is what checkout consumes, so **the price the user agreed to is the price charged**. Quotes are short-lived (10 minutes suggested) because the exchange rate moves; an expired quote returns `410 QUOTE_EXPIRED` and the client re-quotes silently.

Errors: `422 VALIDATION_FAILED` (`dataMb` outside 100 MB – 200 GB), `422 CODE_INVALID`, `409 CODE_TAKEN`.

### 5.4 `GET /packages/code-availability` · *public*

Query: `?code=NLAHMED`

Vanity codes must match `^NL[A-Z0-9]{4,10}$` and are compared case-insensitively against `cards.username`.

```json
{ "code": "NLAHMED", "available": false, "reason": "taken", "suggestions": ["NLSSN2", "NL4PBF", "NLX7CU"] }
```

`reason`: `taken | reserved | invalidFormat | profanity`. Always return `200` — unavailability is a normal answer, not an error. The client debounces and calls this as the user types.

### 5.5 `GET /payment-methods` · *public* → `PaymentMethod[]`

```json
[{
  "id": "jawali",
  "displayName": "Jawali",
  "kind": "wallet",
  "requiresExternalStep": true,
  "enabled": true,
  "disabledReason": "Coming soon",
  "minAmount": { "amount": 10000, "currency": "YER" },
  "maxAmount": { "amount": 50000000, "currency": "YER" }
}]
```

`kind`: `wallet | card | balance | bank | cash`. Server-driven so a provider can be switched off without an app release — the client renders a disabled row with `disabledReason` rather than hiding it, so people stop asking where Jawali went.

---

## 6. Orders

The single path for every purchase: catalogue package, custom quote, or a gift to someone else.

### 6.1 States

```
                  ┌──────────────────────┐
  pending ────────┤ balance / instant    ├──► paid ──► fulfilled
      │           └──────────────────────┘                 ▲
      │                                                    │
      └──► awaitingPayment ──► paid ───────────────────────┘
                 │                 │
                 └──► failed ◄─────┴──► cancelled     fulfilled ──► refunded
```

`fulfilled` is the only status where `cards[]` is populated, and the only response in the system carrying card passwords.

### 6.2 `POST /orders` · **Idempotent (required)**

```json
{
  "packageId": "pkg_5gb",
  "quoteId": null,
  "quantity": 1,
  "paymentMethodId": "jawali",
  "recipient": { "phone": "+967773334444", "name": "Fatima", "channel": "whatsapp", "message": "…" }
}
```

Exactly one of `packageId` or `quoteId`. `recipient` is the gifting / diaspora case: the buyer pays, the recipient receives the voucher by SMS or WhatsApp, sent **from the server**.

→ `201` [Order](#order)

```json
{
  "id": "ord_…",
  "status": "awaitingPayment",
  "packageId": "pkg_5gb",
  "packageName": "5 GB Package",
  "quantity": 1,
  "unitPrice": { "amount": 150000, "currency": "YER" },
  "total": { "amount": 150000, "currency": "YER" },
  "paymentMethodId": "jawali",
  "payment": {
    "kind": "ussd",
    "ussdCode": "*888*1*1500#",
    "providerRef": "QDBCPQH83N",
    "text": "Dial the code to approve 1,500 YER in Jawali.",
    "expiresAt": "…"
  },
  "cards": [],
  "createdAt": "…",
  "updatedAt": "…"
}
```

`payment.kind`: `ussd | appApproval | redirect | none`. The app shows `ussdCode` with a copy button and `text` as the instruction, both localised.

Errors: `422 PAYMENT_METHOD_UNAVAILABLE` · `402 PAYMENT_DECLINED` · `402 INSUFFICIENT_BALANCE` · `410 QUOTE_EXPIRED` · `404 PACKAGE_UNAVAILABLE`

**If payment succeeds and card issuance then fails, do not return a paid order with no cards.** Return `409 ORDER_NOT_FULFILLABLE` and refund automatically. The customer has no way to recover from a silent half-success.

### 6.3 `GET /orders/{id}` → `Order`

Polled by the payment screen every 2 seconds until the status is terminal (`fulfilled`, `failed`, `cancelled`, `refunded`).

### 6.4 `POST /orders/{id}/refresh-payment` → `Order`

Asks the server to re-poll the payment provider now rather than waiting for its own schedule. Must be cheap and safe to call repeatedly.

### 6.5 `POST /orders/{id}/cancel` → `Order` · `409 CONFLICT` if already fulfilled

### 6.6 `GET /orders` → `Page<Order>`

---

## 7. Cards

### 7.1 `GET /cards` → `Page<Card>`

Query: `?status=unused|active|expired|disabled`

### 7.2 `GET /cards/active`

The card the Home screen is about: the `active` one, else the most recently created `unused` one.

```json
{ "card": { … }, "usage": { … } }
```

Both are `null` when the user has never bought — an empty state, **not** a `404`.

### 7.3 `GET /cards/{id}` → `Card`

```json
{
  "id": "card_…",
  "username": "NLAHMED7K4M",
  "realm": "free",
  "loginId": "NLAHMED7K4M@free",
  "replacesLoginId": "NLAHMED2P9Q@free",
  "packageId": "pkg_5gb",
  "packageName": "5 GB Package",
  "status": "active",
  "expireReason": null,
  "activatedAt": "2026-09-19T08:19:45Z",
  "expiresAt": "2026-09-26T08:19:45Z",
  "createdAt": "2026-09-19T07:00:00Z"
}
```

There is no `password` field. The code is the credential — see §2.4. `replacesLoginId` is present when this code superseded an earlier one, so the app can explain why the old one stopped working.

### 7.4 `GET /cards/{id}/usage` → `CardUsage`

```json
{
  "cardId": "card_…",
  "dataLimitBytes": 5368709120,
  "dataUsedBytes": 884089919,
  "dataRemainingBytes": 4484619201,
  "timeLimitSeconds": 0,
  "timeUsedSeconds": 14430,
  "timeRemainingSeconds": null,
  "validitySeconds": 604800,
  "validityRemainingSeconds": 1036766,
  "syncedAt": "2026-09-21T20:20:18Z"
}
```

`null` means that limit does not apply. `validityRemainingSeconds` is `null` while the card is `unused`, because validity has not begun.

### 7.5 `POST /cards/claim`

`{ "loginId": "NLGIFT4T2M@free" }` → `200` `Card`

Attaches a voucher someone else bought — a supplier's SMS, or a gift from abroad. No password, because there is none: the code is the credential.

A customer with no code of their own takes the voucher over as-is. One who already has a code gets the voucher's balance folded into it and keeps the code they know (§2.3).

Errors: `404 CARD_NOT_FOUND` · `409 CARD_EXPIRED` · `409 CONFLICT` (already redeemed)

**Rate-limit this hard** — it is an oracle for guessing codes, and since codes are passwordless it is the single most attractive endpoint in the API. Five attempts per user per hour, plus a global per-IP cap.

### 7.6 `POST /cards/{id}/rotate-code`

Issues a new code for the same card. Balance, usage and validity are untouched; any live session on the card is dropped.

→ `200` `Card` (with the new `username`/`loginId`, and `replacesLoginId` set to the old one)

This is the **only** recovery from a leaked code, and it is why passwordless codes are safe to ship. Rate-limit to a handful per day so it cannot be used to harass a customer.

---

## 8. Network

### 8.1 `GET /network/session`

```json
{
  "session": {
    "sessionId": "8a2f…",
    "cardId": "card_…",
    "networkName": "NetLink · Hadda",
    "routerId": "r2",
    "startedAt": "…",
    "inputOctets": 208962672,
    "outputOctets": 84569244,
    "sessionSeconds": 5070,
    "framedIpAddress": "10.5.50.37",
    "uploadBps": 2000000,
    "downloadBps": 4000000
  }
}
```

Read from `radacct` for the caller's active card. `{"session": null}` when nothing is connected — again a state, not a `404`.

A single object, never a list: architecture §31 permits one simultaneous session per card. Figures are session-scoped and reset on reconnect; interim accounting lands every minute (`radius-interim-update=1m`), so `syncedAt` freshness of about a minute is expected and fine.

### 8.2 `GET /network/probe` · *public*

`{ "reachable": true, "realm": "free" }`

A cheap unauthenticated probe. The Connect tab uses it to tell "on a NetLink SSID but not logged in" apart from "no connectivity at all". **Must be reachable from inside the walled garden** — see §11.

---

## 9. Supplier

All endpoints require `role = supplier`; a customer token gets `403 FORBIDDEN`.

### 9.1 `GET /supplier/summary`

```json
{
  "walletBalance": { "amount": 6500000, "currency": "YER" },
  "inventoryCount": 64,
  "salesToday": { "amount": 230000, "currency": "YER" },
  "salesThisMonth": { "amount": 480000, "currency": "YER" },
  "marginThisMonth": { "amount": 96000, "currency": "YER" },
  "customerCount": 4,
  "lowStockPackageIds": ["pkg_10gb"]
}
```

### 9.2 `GET /supplier/wallet` → `{ "balance": Money, "pendingTopUp": Money, "updatedAt": "…" }`

### 9.3 `POST /supplier/wallet/top-ups` · **Idempotent (required)**

`{ "amount": { "amount": 5000000, "currency": "YER" }, "paymentMethodId": "jawali" }` → `201` [Order](#order)

Credited only when the provider confirms; until then the order sits in `awaitingPayment` and `pendingTopUp` reflects it.

### 9.4 `GET /supplier/inventory` → `InventoryGroup[]`

```json
[{
  "packageId": "pkg_5gb",
  "packageName": "5 GB Package",
  "dataLimitBytes": 5368709120,
  "validitySeconds": 604800,
  "count": 18,
  "wholesalePrice": { "amount": 120000, "currency": "YER" },
  "retailPrice": { "amount": 150000, "currency": "YER" }
}]
```

`count` is cards bought and **not yet sent**.

### 9.5 `POST /supplier/inventory/purchases` · **Idempotent (required)**

`{ "packageId": "pkg_5gb", "quantity": 20 }` → `201` [Order](#order)

Debits the wallet. → `402 INSUFFICIENT_WALLET_BALANCE` with `details.required` and `details.available`, which the app shows as "you need X more".

### 9.6 `POST /supplier/distributions` · **Idempotent (required)**

**The most important endpoint in this document.** Sending happens *on the server*. The supplier's handset never opens WhatsApp or the SMS composer; it only says who should receive what.

```json
{
  "packageId": "pkg_10gb",
  "quoteId": null,
  "channel": "whatsapp",
  "note": "Thanks for your custom",
  "recipients": [
    { "phone": "+967771111111", "name": "Huda" },
    { "phone": "+967772222222" }
  ]
}
```

**Buy-on-demand.** If stock is short, buy the shortfall from the wallet inside the same transaction. A supplier should not have to pre-stock before making a sale. If the wallet cannot cover the shortfall, fail the whole batch with `402 INSUFFICIENT_WALLET_BALANCE` and debit nothing — never a partial send.

Returns immediately, with every recipient `queued`; delivery proceeds asynchronously.

```json
{
  "batchId": "batch_…",
  "totalCost":   { "amount": 400000, "currency": "YER" },
  "totalRetail": { "amount": 500000, "currency": "YER" },
  "distributions": [{
    "id": "dist_…",
    "recipientName": "Huda",
    "recipientPhone": "+967771111111",
    "packageId": "pkg_10gb",
    "packageName": "10 GB Package",
    "channel": "whatsapp",
    "cost":   { "amount": 200000, "currency": "YER" },
    "retail": { "amount": 250000, "currency": "YER" },
    "margin": { "amount": 50000,  "currency": "YER" },
    "cardId": "card_…",
    "cardLoginId": "NLEEEF2B@free",
    "cardPassword": "ze83d4gb",
    "status": "queued",
    "sentAt": "…"
  }]
}
```

`status`: `queued → sent → delivered`, or `failed`, or `redeemed` once the customer authenticates.

`cardPassword` **is** returned here, and on `GET /supplier/distributions/{id}` — the supplier often has to read the code out over the phone when an SMS does not land. This is the one intentional exception to §2.2 rule 2, and it is scoped to the supplier who issued the card.

Errors: `422 VALIDATION_FAILED` (empty `recipients`) · `402 INSUFFICIENT_WALLET_BALANCE` · `409 INSUFFICIENT_INVENTORY` · `502 DISTRIBUTION_FAILED`

### 9.7 `GET /supplier/distributions` → `Page<Distribution>`

Query: `?status=`. `cardPassword` is omitted from the list; fetch the detail to reveal it.

### 9.8 `GET /supplier/distributions/{id}` → `Distribution` (with `cardPassword`)

### 9.9 `POST /supplier/distributions/{id}/resend` → `Distribution`

Retries a failed delivery. **Free** — the card already exists, so nothing is bought or charged again.

### 9.10 `GET /supplier/customers` → `Page<SupplierCustomer>`

Query: `?search=`

```json
{ "id": "cus_…", "name": "Huda", "phone": "+967771111111", "purchaseCount": 3, "totalSpent": { "amount": 450000, "currency": "YER" }, "lastPurchaseAt": "…", "isNetLinkUser": true }
```

### 9.11 `POST /supplier/contacts/match`

```json
{ "phoneHashes": ["9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"] }
```

→ `{ "matches": [{ "phoneHash": "9f86…", "isNetLinkUser": true, "displayName": "Huda" }] }`

**Raw phone numbers must never be uploaded.** The client sends SHA-256 of the E.164 string, lowercase hex, and the server compares against hashes of its own numbers. `displayName` is returned only where the matched user permits discovery.

This matters beyond privacy hygiene: bulk contact upload is a recurring cause of App Store rejection, and that risk is on the PRD register as a release blocker.

### 9.12 `GET /supplier/reports`

Query: `?from=&to=&granularity=day|week|month`

```json
{
  "from": "…", "to": "…", "granularity": "day",
  "totals": { "sales": Money, "cost": Money, "margin": Money, "cardsSold": 6, "cardsRedeemed": 2 },
  "series": [{ "at": "2026-09-21T00:00:00Z", "sales": Money, "margin": Money, "cardsSold": 5 }],
  "topPackages": [{ "packageId": "pkg_10gb", "packageName": "10 GB Package", "cardsSold": 3, "sales": Money }]
}
```

---

## 10. Support and meta

### 10.1 `GET /support/faqs` → `Faq[]`

`{ "id": "…", "question": "…", "answer": "…", "category": "account|buying|connecting|payment|supplier" }`

Server-driven so answers can be corrected without an app release.

### 10.2 `POST /support/tickets`

`{ "subject": "…", "body": "…", "category": "payment", "orderId": "ord_…", "cardId": "card_…" }`
→ `201 { "id": "tkt_…", "reference": "NL-8KD2QP", "status": "open", "createdAt": "…" }`

`orderId` / `cardId` are attached automatically by the app when the ticket is opened from a failed order, so support does not have to ask.

### 10.3 `GET /support/tickets` → `Page<Ticket>`

### 10.4 `GET /meta/config` · *public*

```json
{
  "minSupportedAppVersion": "1.0.0",
  "recommendedAppVersion": "1.2.0",
  "currency": "YER",
  "region": "sanaa",
  "defaultRealm": "free",
  "supportChannels": [{ "kind": "whatsapp", "value": "+967730000000", "hours": "Daily 8am–10pm" }],
  "features": {
    "customPackages": true,
    "vanityCodes": true,
    "gifting": true,
    "supplierBuyOnDemand": true,
    "walletTopUp": true
  }
}
```

Fetched at launch. `features` are kill switches: anything that depends on a payment provider or a partner agreement can be turned off server-side within minutes. A build older than `minSupportedAppVersion` is hard-blocked; older than `recommendedAppVersion` gets a dismissible banner.

### 10.5 `GET /meta/health` · *public* → `{ "status": "ok", "time": "…" }`

---

## 11. Walled-garden allowlist

A customer who has run out of data has no internet, and that is exactly when they need to buy more. Every partner MikroTik router **must** allow unauthenticated access to:

```
GET  /v1/meta/config
GET  /v1/meta/health
GET  /v1/network/probe
GET  /v1/packages
GET  /v1/packages/{id}
GET  /v1/packages/code-availability
GET  /v1/payment-methods
POST /v1/auth/login
POST /v1/auth/register
POST /v1/auth/otp/verify
POST /v1/auth/otp/resend
POST /v1/auth/refresh
POST /v1/orders
GET  /v1/orders/{id}
POST /v1/orders/{id}/refresh-payment
GET  /v1/cards/active
```

Plus the hosts of whichever payment providers are used, since the wallet approval happens out of band.

This is a hard launch dependency, not a nice-to-have: without it the purchase path only works for people who already have connectivity, which is the wrong half of the market. It is on the PRD risk register for that reason.

---

## 12. Security requirements

1. **Never return a card password** except in `POST /orders` at `fulfilled` and in the supplier distribution endpoints. Store hashes only (architecture §34).
2. **Rate-limit `POST /cards/claim`** — it is a credential-guessing oracle.
3. **No account enumeration** — `/auth/password/forgot` answers identically for known and unknown numbers.
4. **Rotate refresh tokens** on every use; reuse of a rotated token revokes the family.
5. **Authorise every object**, not just the route. `GET /cards/{id}` must confirm ownership; returning another user's card is a working voucher handed to a stranger.
6. **Hash contacts** — raw address books never reach the server.
7. **Idempotency on every money-moving write** (§1.6).
8. **Never log** passwords, OTP codes, tokens, or full phone numbers. Mask to `+9677••••567`.
9. **Validate `Idempotency-Key` ownership** — a key from user A must not return user B's stored response.

### 12.1 Code strength — the critical control

Codes are passwordless (§2.4). **The code is the entire credential**, so everything below is load-bearing rather than defence in depth.

| Requirement | Value |
|---|---|
| Random suffix | Server-side CSPRNG only, **at least 4 characters**. Never derived from the phone number, name or vanity part. |
| Vanity part | Customer-chosen, up to 6 characters, and **security-irrelevant** — treat it as public. |
| Alphabet | Unambiguous: no `O`/`0`, no `I`/`1`. These get read aloud down a phone line. |
| Auth failures per code | Lock out after **5 failures per hour**, with exponential backoff beyond that. |
| Auth failures per NAS | Throttle per router too — one hostile or compromised site must not be able to spray the space. |
| Global failure rate | Alert on a spike. Spraying many codes from one site is the realistic attack, not hammering one. |
| Logging | Log failures with the attempted code and NAS. There is no password to redact. |

A 4-character suffix over a 32-symbol alphabet is only ~10⁶ per vanity prefix, which is **not enough on its own** — it is the rate limiting that makes it safe. If you cannot guarantee per-code and per-NAS lockout at the RADIUS layer, raise the suffix to 6 characters before launch.

Note the shape of the risk: an attacker does not care *whose* code they find. Per-code lockout alone is insufficient; the per-NAS and global controls are what stop a spray.

### 12.2 Compromise recovery

Because architecture §31 permits only one simultaneous session per card, a leaked code does more than steal data — it **locks the paying customer out**, since the attacker's session occupies the single slot. That is a denial of service against someone who has paid, and it needs a first-class recovery path:

- **`POST /cards/{id}/rotate-code`** (§7.6) issues a new code for the same card and drops any live session on it. Balance, usage and validity are untouched.
- Rate-limit it to a handful per day so it cannot itself be used to harass a customer.
- Notify the owner when a session starts at a site far from their usual one, with a one-tap route into rotation.

Two properties of this model are worth stating plainly, because they are what make passwordless codes defensible:

1. **Every top-up rotates the code anyway** (§2.3). A leaked code stops working at the customer's next purchase, without anyone having to notice the leak.
2. **A code can always be revoked.** The per-purchase voucher model it replaced had no recovery at all — a leaked voucher stayed leaked until its data ran out.

---

## 13. Schemas

<a id="authtokens"></a>**AuthTokens**
```ts
{ accessToken: string; expiresIn: number; refreshToken: string; tokenType: "Bearer" }
```

<a id="authsession"></a>**AuthSession** — `AuthTokens & { user: User }`

<a id="otpchallenge"></a>**OtpChallenge**
```ts
{ challengeId: string; maskedPhone: string; expiresAt: string; attemptsRemaining: number; resendAfter: number }
```

<a id="user"></a>**User**
```ts
{
  id: string; fullName: string; phone: string; email?: string; avatarUrl?: string;
  role: "customer" | "supplier"; locale: "ar" | "en"; region: "sanaa" | "aden";
  businessName?: string; city?: string; createdAt: string;
}
```

<a id="order"></a>**Order**
```ts
{
  id: string;
  status: "pending" | "awaitingPayment" | "paid" | "fulfilled" | "failed" | "cancelled" | "refunded";
  packageId: string; packageName: string; quantity: number;
  unitPrice: Money; total: Money; paymentMethodId: string;
  payment?: { kind: "ussd" | "appApproval" | "redirect" | "none"; ussdCode?: string; redirectUrl?: string; providerRef?: string; text?: string; expiresAt?: string };
  recipient?: { phone: string; name?: string; channel: "sms" | "whatsapp"; message?: string };
  cards: Card[];
  failureCode?: string; failureMessage?: string;
  createdAt: string; updatedAt: string;
}
```

The complete set, with comments explaining every field, is `src/shared/api/contract.ts`. Treat that file as the machine-readable form of this document.

---

## 14. Open questions for the backend team

These block or shape implementation and need answers before the first integration:

1. **Unlimited data.** Architecture §15 notes `data_limit_bytes = 0` is not yet handled as unlimited. Which way will it be resolved — sentinel zero, or a nullable column? The API contract currently promises `null` in `dataRemainingBytes` for unlimited.
2. **Realm scope.** Is a card valid at every realm (`@free`, `@main`, `@r2`) or bound to the one it was issued against? The product's entire "one code, works nationwide" promise depends on the first answer.
3. **Region pricing.** Are Sana'a and Aden prices separate rows in `packages`, or one price with a regional multiplier? `User.region` and `AppConfig.region` exist in anticipation but are not yet used for pricing.
4. **Payment providers.** Which of Jawali, Jaib, Floosak, ONE Cash are commercially confirmed, and does each offer a server-to-server API or only USSD? `payment.kind` is modelled for both, but the real flow cannot be finalised until this is known.
5. **Refund policy.** Automatic on `ORDER_NOT_FULFILLABLE` — but what about a customer who never redeems a card? Is there a window?
6. **Operator revenue share.** Not in this API at all yet. Does settlement to hotspot owners need endpoints in v1, or is it handled out of band?
7. **Push delivery.** The contract assumes push for order fulfilment and voucher receipt. Which provider, and who owns the token lifecycle?

---

## 15. Reference implementation

```bash
npm run api          # http://localhost:4000/v1
```

Seeded accounts: `+967771234567` (customer), `+967712345678` (supplier). Any password; OTP is always `123456`.

It simulates latency, walks orders through their payment states on a timer, and drains a live card's data via a RADIUS-accounting stand-in — so the timing-dependent parts of this contract are observable rather than theoretical. Fault injection via `X-Mock-Scenario`; see [`mock-server/README.md`](../mock-server/README.md).
