# NetLink mock API

A runnable implementation of [`docs/API.md`](../docs/API.md). Zero dependencies — Node and nothing else.

```bash
npm run api                      # http://localhost:4000/v1
npm run api -- --port 5000
```

`npm run dev` starts it automatically alongside Metro and sets up `adb reverse tcp:4000` so the Android emulator can reach it. Pass `--no-api` to skip it when pointing at a real backend.

## Why it exists

Two reasons, in order of importance.

**The app needs to run before the backend does.** Every screen is wired to the real API layer, not to fixtures, so the app is exercising the same code paths it will use in production — error handling, token refresh, retries, cache invalidation.

**The backend team needs something to diff against.** Prose specifications are ambiguous; a running server is not. If your implementation and this one disagree about a response shape, one of you is wrong, and it is cheap to find out which.

## Seeded accounts

| Phone | Role | Notes |
|---|---|---|
| `+967771234567` | customer | Has an active 5 GB code (`NLAHMED····@free` — the suffix is random per run), a live session, and transaction history |
| `+967712345678` | supplier | 65,000 YER wallet, stock in three packages, four prior sales |

Any password is accepted at **sign-in** and the OTP is always `123456` — both fixture conveniences the real backend must not copy. Note that the *hotspot* code has no password at all; that part is the real design, not a shortcut.

## What it actually simulates

This is not a fixture dump. The parts of the contract that are hard to get right are the ones that involve time, so those are simulated rather than faked:

- **Latency.** Every response is delayed 120–420 ms (`MOCK_LATENCY_MIN` / `MOCK_LATENCY_MAX`). Skeletons that only ever render against an instant response are never really tested.
- **Order settlement.** A wallet order sits in `awaitingPayment` for ~5 s, moves to `paid`, then `fulfilled` ~1.4 s later with cards attached. The payment screen has something genuine to poll.
- **RADIUS accounting.** Every 5 s, a live session consumes data and session time, and the owning card is re-checked against all three limits. The default rate (~3 MB/min) is gentle enough that the seeded card survives a full day, so the fixture state does not quietly change under you. Run with `MOCK_DRAIN=fast` to burn roughly a gigabyte a minute — that is how you watch the balance card move, and how you get a card to expire with a real `expireReason` without waiting.
- **First-use activation.** Cards are issued `unused` with `activatedAt` and `expiresAt` both `null`; validity only starts at activation, exactly as the `activate_card_after_accept` trigger does (architecture §18).
- **Idempotency.** `Idempotency-Key` is honoured. Replay a `POST /orders` with the same key and you get the same order back, not a second charge.
- **Top-up.** Buying while you already hold a code carries the remaining balance onto a new one and retires the old, so a customer always has exactly one code. Watch `isTopUp` and `replacedLoginId` on the fulfilled order.
- **Buy-on-demand.** A supplier distribution that exceeds stock buys the shortfall from the wallet in the same call, and fails the entire batch if the wallet cannot cover it.

State is in memory and resets on restart. That is deliberate: a reproducible starting point beats persistence for a development fixture. `POST /v1/_reset` clears orders and quotes without a restart.

## Fault injection

Send `X-Mock-Scenario: <name>`, or append `?_scenario=<name>`. `GET /v1/_scenarios` lists them at runtime.

| Scenario | Effect |
|---|---|
| `network-error` | Connection dropped mid-response |
| `slow` | Six extra seconds — exercises timeouts |
| `server-error` | `500 INTERNAL` |
| `unauthorized` | `401` — exercises the token refresh path |
| `rate-limited` | `429` with `Retry-After` |
| `maintenance` | `503 SERVICE_UNAVAILABLE` |
| `upgrade-required` | `426 UPGRADE_REQUIRED` |
| `payment-declined` | Orders fail at the payment step |
| `payment-pending` | Orders never leave `awaitingPayment` |
| `insufficient-balance` | Every supplier wallet debit is rejected |
| `delivery-failed` | Every distribution recipient fails |
| `otp-invalid` | Every OTP code is rejected |

To point the whole app at a scenario during development, add the header in `src/shared/api/http.ts` — but prefer targeting one call, so the rest of the app keeps working while you test the failure.

## Layout

| File | Contents |
|---|---|
| `index.mjs` | HTTP server, router, latency, transport-level fault injection |
| `routes.mjs` | Every handler, grouped exactly as `docs/API.md` is |
| `db.mjs` | Seed data, card issuing, the three limit calculations, the accounting tick |
| `http-error.mjs` | The thrown error type that becomes a contract error body |

Route matching is literal-segment-and-`:param`, tried in declaration order — so `/cards/active` is declared before `/cards/:id`. Keep that ordering if you add routes.

## Worked example

```bash
TOK=$(curl -s -X POST localhost:4000/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"phone":"+967771234567","password":"x"}' | jq -r .accessToken)

# A custom 7 GB package with a vanity code
QID=$(curl -s -X POST localhost:4000/v1/packages/quote \
  -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json' \
  -d '{"dataMb":7168,"desiredCode":"NLAHMED"}' | jq -r .quoteId)

# Pay for it — note the idempotency key
curl -s -X POST localhost:4000/v1/orders \
  -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: demo-1' \
  -d "{\"quoteId\":\"$QID\",\"paymentMethodId\":\"jawali\"}" | jq

# ~7 seconds later the code exists. There is no password — the code is the credential.
curl -s localhost:4000/v1/orders/<id> -H "Authorization: Bearer $TOK" | jq .cards
```
