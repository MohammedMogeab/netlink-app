# NetLink — system architecture

**Last updated 21 September 2026**

How the pieces fit together, and why. The backend AAA layer is documented separately and authoritatively in [`Netlink_MikroTik_Architecture_Report.md`](./Netlink_MikroTik_Architecture_Report.md); this document covers the whole system at a level above that, and the mobile client in detail.

---

## 1. The whole system

```
┌──────────────┐   HTTPS/JSON    ┌──────────────┐
│  NetLink app │ ──────────────► │ Backend API  │
│ (iOS/Android)│                 │              │
└──────────────┘                 └──────┬───────┘
       ▲                                │
       │ code: NLAHMED7K4M@free          ▼
       │                          ┌──────────────┐
       │                          │   MariaDB    │
       │                          │ packages     │
       │                          │ cards        │
       │                          │ radacct      │
       │                          │ radpostauth  │
       │                          └──────┬───────┘
       │                                 │ SQL
       │                          ┌──────▼───────┐
       │                          │  FreeRADIUS  │  10.77.0.1
       │                          └──────┬───────┘
       │                                 │ RADIUS 1812/1813
       │                          ┌──────▼───────┐
       │   Wi-Fi + hotspot login  │  WireGuard   │
       └───────────────────────── │   tunnel     │
                                  └──────┬───────┘
                                         │
                       ┌─────────────────┼─────────────────┐
                       ▼                 ▼                 ▼
                ┌───────────┐     ┌───────────┐     ┌───────────┐
                │ MikroTik  │     │ MikroTik  │     │ MikroTik  │
                │  (shop A) │     │  (shop B) │     │  (café C) │
                └───────────┘     └───────────┘     └───────────┘
```

The load-bearing idea: **the routers are not ours, the authentication is.** Independent operators keep their own hardware and their own customers, and join a WireGuard tunnel to a central FreeRADIUS. A voucher issued by NetLink therefore works at any participating site, which is the whole product.

The app never talks to MikroTik or MariaDB directly (architecture §42). It talks to the backend API and nothing else.

Two independent paths reach the user:

1. **Commerce** — app → API → MariaDB. Buying, paying, issuing cards, reporting.
2. **Access** — device → MikroTik hotspot → WireGuard → FreeRADIUS → MariaDB. Authentication and accounting.

They meet only in the database. That is why the app cannot tell you whether a code works until someone tries it, and why `validity` starts at first authentication rather than at purchase: the commerce path does not know when access begins.

---

## 2. Four facts that shape everything

**Validity starts at first successful authentication, not at purchase** (architecture §18). An unused voucher loses no days. Every UI that shows an expiry date has to cope with a card that does not have one yet.

**Three independent limits, any of which ends the card** (architecture §14, §17): total data, cumulative connected time, and wall-clock validity. `timeLimit` is not `validity`. The app currently surfaces only the data limit on the balance card — a known, accepted simplification recorded in `src/shared/api/adapters.ts`.

**One session per card** (architecture §31). Not a licensing choice — a lock in the authentication decision engine. The app can therefore show *the* session rather than a list, and must tell users plainly that a code is one device at a time.

**One code per customer, and no password.** Topping up carries the balance onto a new code and retires the old one, so there is never a pile of vouchers to manage — and never a password to type. See §3.4.

---

## 3. Mobile client

Expo SDK 57 · React Native 0.86 · New Architecture (Fabric + TurboModules) · Hermes · TypeScript strict.

### 3.1 Layers

```
  screens (src/features/**)
        │  hooks only — never fetch, never import mock data
        ▼
  src/shared/data/          TanStack Query: caching, polling, invalidation
        │
        ▼
  src/shared/api/           contract · client · http · tokens · adapters
        │
        ▼
  fetch → backend (or mock-server/)
```

Each layer may only reach the one directly beneath it. The rule that matters in practice: **a screen imports from `src/shared/data` and nothing lower.** When a screen reaches into `api/` it starts owning caching decisions, and those decisions then differ between screens showing the same data.

There is no fixture layer inside the app. Every screen talks to the real API client; what changes between development and production is only the base URL. That means loading, failure and retry paths are exercised constantly rather than discovered after launch.

| Directory | Responsibility |
|---|---|
| `src/app/navigation` | Route table, tab bar, deep links |
| `src/features/<area>` | Screens and their local components |
| `src/shared/ui` | Design-system primitives. No business logic, no data access |
| `src/shared/data` | Query and mutation hooks — the only thing screens call |
| `src/shared/api` | The wire contract and the HTTP client |
| `src/shared/i18n` | Translations and RTL |
| `src/shared/store` | Session state (zustand). Deliberately tiny |
| `src/theme` | Colours, typography, spacing, radii |
| `src/types` | View-model types — what screens render, not what the wire carries |

### 3.2 `src/shared/api`

| File | Role |
|---|---|
| `contract.ts` | Every wire shape. The machine-readable twin of `docs/API.md` |
| `client.ts` | One thin function per endpoint. No logic |
| `http.ts` | Auth, single-flight token refresh, timeouts, backoff, error normalisation |
| `tokens.ts` | Tokens in Keychain / Android Keystore; what makes sessions survive a restart |
| `errors.ts` | `ApiError` — transport failures and API failures in one type |
| `adapters.ts` | Wire shapes → view models. Where display simplifications are written down |
| `device.ts` | Stable installation id for the device list |
| `config.ts` | Base URL; mock vs real |

Three decisions worth knowing:

**Everything throws `ApiError`.** A dropped connection and a `500` arrive at the screen in the same shape, with `isOffline`, `isTransient` and `isAuthFailure` to branch on. Screens never see a `Response`.

**Refresh is single-flight.** Home fires three queries at once; without collapsing them, three simultaneous `401`s burn three refresh tokens and two of them lose the race.

**Writes are not retried unless they carry an `Idempotency-Key`.** Retrying a payment without one charges the customer twice, and on Yemeni mobile data timeouts are routine rather than exceptional.

### 3.3 `src/shared/data`

TanStack Query. Defaults lean towards showing slightly stale data over showing a spinner — a metered, intermittent connection makes aggressive refetching actively hostile.

| Concern | Choice |
|---|---|
| `staleTime` | 60 s default; 10 min for the catalogue; 20 s for live usage |
| Refetch on focus | Off. Re-fetching a package list every time someone switches apps costs real money |
| Polling | Only where it earns its keep: an order settling (2 s), the live session (15 s), a delivery in flight (3 s) |
| Retry | The http layer already handled transient failures; the cache retries once and gives up |
| Mutation retry | Never automatic |

Cache keys live in one file, `keys.ts`, so invalidation is greppable. They are hierarchical: a completed purchase invalidates `keys.cards.all` and drops the list, the active card and every usage entry in one call.

### 3.4 One code, no password

A customer holds **one** access code, and there is **no password** — the code alone authenticates at the hotspot. Buying a package when you already hold a code is a *top-up*: the remaining balance carries onto a newly issued code and the old one is retired. See `docs/API.md` §2.3 and §2.4.

Two consequences the client has to honour:

**The code rotates on every purchase.** `useOrder` watches for `status === 'fulfilled'` and writes the new code to storage, because that is the moment the old one stopped working. The purchase-success screen shows `replacedLoginId` prominently — telling someone afterwards that their code changed is too late.

**The code is kept on the device.** Not as a cache but as a record: it is needed at exactly the moment there is no connectivity — standing at a captive portal with no data left. AsyncStorage rather than SecureStore, deliberately, because losing it to a keystore reset would lock someone out of internet they have already paid for, and it is a hotspot code rather than a credential to our own API.

Because the code is the entire credential, the server appends random characters the customer cannot choose. A customer may pick a vanity part (`AHMED`), which survives top-ups and rotations; only the suffix changes.

### 3.5 Internationalisation

Arabic is the primary language, not a translation target. i18next with `ar-YE` and `en`, full RTL via `I18nManager`, IBM Plex Sans Arabic alongside Inter.

Two things that have repeatedly caused bugs here:

- Row direction must flip with the language. `useIsRTL()` exists for this and is used throughout; new horizontal layouts must use it.
- Numerals stay Western (`-u-nu-latn`). Yemen reads `0–9` even in Arabic copy, and Eastern Arabic numerals in a price look wrong to users here.

**Known defect:** `initI18n` returns early when already initialised, so Fast Refresh swaps the JSON but i18next keeps the old resources and raw keys appear on screen. Restart the app rather than trusting a hot reload when changing translations. Unfixed.

### 3.6 Motion

Reanimated 4, on the UI thread. Two rules learned the hard way:

- **Never read or write a shared value during render.** Do it in an effect.
- **Never call a worklet helper closure from inside `useAnimatedProps`** — it silently breaks dependency tracking and the animation freezes while looking correctly configured.

`useReducedMotion()` gates every decorative animation.

---

## 4. Data model — wire vs view

The contract mirrors the database. The screens do not.

| Wire (`contract.ts`) | View (`src/types`) | Simplification |
|---|---|---|
| `ApiCard` + `ApiCardUsage` | `Plan` | Only the data limit is shown; time and validity are enforced but hidden |
| `ApiCard` | `AccessCode` | `username` shown as "the code"; `replaced` reads as `used` |
| `dataLimitBytes` | `dataMb` | Bytes on the wire, MB in the UI |
| `validitySeconds` | `validityDays` | |
| `ApiCard.expiresAt: null` while unused | `Plan.validUntil` always set | Projected forward for display |

All of it lives in `adapters.ts`, with the reasoning in comments. When a simplification stops being acceptable, that file is the only thing that changes.

---

## 5. Environments

| | Base URL | Notes |
|---|---|---|
| Local | `http://127.0.0.1:4000/v1` | `mock-server/`; `npm run dev` starts it and sets up `adb reverse` |
| Staging | `https://api-staging.netlinks.dev/v1` | From `app.json` → `extra.apiBaseUrl`. The real backend. |
| Production | — | Does not exist yet. `api.netlinks.dev` resolves to the staging host but has no nginx server block and no certificate, so it fails the TLS handshake. |

`USE_MOCK_API` comes from `extra.useMockApi` in `app.json` and nothing else. It
is `false`, so the app talks to the real backend. Set it to `true` to go back to
`mock-server/`.

It used to default to `__DEV__`, which meant a development build could never
reach the real backend: `npm run dev -- --no-api` stopped *starting* the mock
server but the app still pointed at it.

**The backend does not implement all of this document yet.** 17 of the 54 calls
in `src/shared/api/client.ts` exist; the rest answer 404. Measured against
staging, the ones that work are: all of `/auth/*` except `password/change`,
`/packages` and `/packages/{id}`, all four `/cards` reads, `POST /orders`,
`GET /orders/{id}`, and `/meta/*`. Everything under `/me`, `/supplier`,
`/support` and `/network` is missing, as are `/payment-methods`,
`/packages/quote`, `/packages/code-availability`, `GET /orders`,
`/orders/{id}/cancel`, `/orders/{id}/refresh-payment`, `/cards/claim` and
`/cards/{id}/rotate-code`.

Two of those fail in a misleading way, because Go's `ServeMux` matches a literal
segment against a `{id}` wildcard: `POST /packages/quote` and `POST /cards/claim`
answer **405**, and `GET /packages/code-availability` answers
**404 `PACKAGE_UNAVAILABLE`** — so the vanity-code field tells the customer "that
package is no longer available" while they are typing a code.

`GET /meta/config` is fetched at launch and carries feature kill switches, so anything depending on a payment provider or a partner agreement can be turned off server-side in minutes rather than through an app release.

---

## 6. Known gaps

Honest list, current as of this date.

| Gap | Impact |
|---|---|
| Stale-i18n on Fast Refresh | Development friction; raw keys appear until restart |
| Only the data limit shown on the balance card | Time-limited packages will appear to have credit left after expiry |
| `Valid until` projected for unused cards | Shows a date the backend has not committed to. Raised in review; product chose to keep it |
| `data_limit_bytes = 0` not handled as unlimited (architecture §15) | Blocks the monthly unlimited package |
| No test framework | No regression safety net |
| Region pricing modelled but unused | Sana'a/Aden rate divergence not yet reflected in prices |
| Walled-garden allowlist not yet applied on partner routers | Customers without data cannot buy data. Launch blocker — `docs/API.md` §11 |

---

## 7. Where to look

| Question | Document |
|---|---|
| What is this product and why | [`PRD.md`](./PRD.md) |
| Numbered functional requirements | [`SRS.md`](./SRS.md) |
| Endpoint contract | [`API.md`](./API.md) |
| RADIUS, MikroTik, WireGuard, database | [`Netlink_MikroTik_Architecture_Report.md`](./Netlink_MikroTik_Architecture_Report.md) |
| Running it | [`DEVELOPMENT.md`](./DEVELOPMENT.md) |
| Simulating the backend | [`../mock-server/README.md`](../mock-server/README.md) |
