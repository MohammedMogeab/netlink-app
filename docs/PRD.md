# NetLink — Product Requirements Document

**Version** 1.0 · **Date** 21 September 2026 · **Status** Draft
**Related:** `SRS.md` (functional and non-functional requirements) · `API.md` (endpoint contract) · `Netlink_MikroTik_Architecture_Report.md` (network design)

This document explains *what NetLink is and why it is built the way it is*. It does not restate requirements — those live in the SRS — and it does not define endpoints — those live in the API doc.

---

## 1. The problem

Internet access in Yemen is sold, hotspot by hotspot, by thousands of independent operators. Someone buys a Mikrotik router and a wholesale uplink, puts a Wi-Fi access point in a shop, a café, or their own building, prints vouchers, and sells them over the counter.

Each of these operators is an island. The consequences fall entirely on the customer:

| Symptom | What it costs the customer |
|---|---|
| A code works on exactly one router | A voucher bought in Sana'a is worthless in Aden, or on the next street |
| Vouchers are paper | Lost, torn, soaked, unreadable — and the money is gone with it |
| No balance visibility | You discover you have run out only when the page stops loading |
| Cash, in person, in shop hours | No way to buy at 2 a.m., and no way for family abroad to buy for you |
| A new relationship per hotspot | No history, no account, no continuity |

The operators suffer too: their reach ends at their Wi-Fi coverage, their voucher stock is a physical inventory problem, and their revenue is capped by footfall.

The gap is not hardware and not bandwidth. Both already exist, distributed across the country. What is missing is a **shared identity and billing layer** that makes those routers behave as one network.

---

## 2. The solution

NetLink is a central authentication, authorisation and accounting platform that federates independently-owned Mikrotik hotspots into a single national network, plus the mobile app through which customers and resellers use it.

Operators keep their own hardware, their own uplink, and their own site. They point their router's HotSpot at NetLink's central FreeRADIUS over a private WireGuard tunnel. From that moment their hotspot honours every NetLink code, and every NetLink code honours their hotspot.

**The promise, in one line: one code, one balance, every NetLink hotspot in the country.**

For the customer this means the voucher stops being a relationship with a shop and becomes a relationship with a network. Buy once, from anywhere, in any amount; connect in any city; see exactly what is left.

Technically: WireGuard private network → central FreeRADIUS + MariaDB → each partner router configured with `use-radius=yes` and interim accounting. Balance is enforced centrally, so a session served in Taiz decrements the same pool as one served in Sana'a. The app never speaks to a router; it speaks to the NetLink API, and the router only ever sees a code at its captive portal.

---

## 3. Who it is for

| User | Role | In the app in v1? |
|---|---|---|
| **Customer** | Buys and consumes internet. Broad demographic, mixed digital literacy, mostly mid/low-end Android, Arabic first. | Yes — primary |
| **Supplier** | Prepaid-wallet reseller. Shop owner or agent who buys packages at wholesale and resells at retail. | Yes |
| **Hotspot operator** | Owns the Mikrotik. Earns a revenue share on sessions served on their router. | No — onboarded manually, reporting out-of-band. Dashboard in a later phase |
| **Administrator** | NetLink staff. | No — separate web back-office, out of scope |

**Diaspora buyer** is a customer sub-case that matters commercially out of proportion to its size. A Yemeni working in Saudi or the Gulf has a card, reliable internet, and disposable income, and routinely funds family back home. They are the only segment that can pay with a card rather than a local wallet. This is the entire justification for the gifting feature: buy a package, send it to a number in Yemen.

The supplier's context deserves stating plainly: a customer is standing in front of them, waiting. Every supplier interaction must be completable in well under a minute.

---

## 4. Product decisions and why

These are the decisions that are easy to reverse by accident and expensive to reverse deliberately.

**No map, no hotspot directory.** Rejected outright. A screen listing nearby hotspots reframes NetLink as *a directory of shops you can go to* — which is precisely the fragmented mental model the product exists to destroy. If the code works everywhere, there is nothing to find. The Connect screen instead answers the two questions a connected user actually has: which network am I on, and how much have I used this session.

**No QR anywhere.** Code-first. A QR scanner assumes a printed code to point a camera at, which is the paper-voucher world. The code is issued digitally, stored in the account, and copied to the clipboard.

**Dark only.** Not a stylistic preference: OLED-dark saves battery on the low-end Android devices that dominate the market, in a country with unreliable mains power, and it lets the brand's gold-to-ember palette carry the identity without a second theme to maintain and test.

**Arabic-first with full RTL.** Arabic is the default, not a translation applied afterwards. English is secondary and exists chiefly for the diaspora. RTL correctness is a launch requirement, not a polish item.

**Suppliers send via the backend, never from their own phone.** Handing off to the device's SMS or WhatsApp app would mean the send is unverifiable, uses the supplier's own credit, cannot be retried, produces no audit trail, and silently fails when they have no signal. The backend owns delivery, so every distribution is recorded, retryable, and reconcilable against the wallet.

**Buy-on-demand for suppliers.** A supplier can sell a package they do not hold in stock: the sale purchases it from the wallet in the same action. Without this, a supplier facing a customer who wants something unusual has to say no, or pre-buy inventory they may never sell.

**Custom package builder.** Customers choose any data amount rather than picking from a fixed grid. Yemeni buying behaviour is amount-led and budget-led — people buy what they can afford today, not what a product manager tiered. Speed selection is deliberately excluded; the platform does not sell tiered speed in v1.

**NL-prefixed vanity codes.** Customers may choose their own code, constrained to the `NL` prefix. A self-chosen code is memorable, which matters when it must be typed into a captive portal on a phone with a cracked screen; the prefix keeps codes unmistakably NetLink at the point of sale and in support conversations.

---

## 5. Business model

Three parties, one transaction chain:

| Party | Pays | Earns |
|---|---|---|
| **Customer** | Retail price per package | — |
| **Supplier** | Wholesale price, drawn from a prepaid wallet | The retail–wholesale margin |
| **Hotspot operator** | Their own hardware and uplink | Revenue share on data served through their router |
| **NetLink** | Platform, RADIUS, payments, support | The residual |

The supplier wallet is prepaid with no credit line in v1 — NetLink never carries reseller debt. Operator revenue share is computed from RADIUS accounting, which is why central interim accounting is not optional.

---

## 6. Market constraints that shape the product

These are not background colour; each one has already changed the design.

- **Mobile wallets, not cards.** Card penetration domestically is negligible. Local wallet rails are the primary payment method and cards exist for the diaspora only. No launch without wallet agreements.
- **Dual exchange rate.** Sana'a and Aden run materially different rates for the same currency. A single YER price list is wrong in one of the two regions; money is therefore modelled as minor units plus an explicit currency code throughout, so a regional pricing decision remains available.
- **Intermittent power and connectivity.** Routers go down, the grid goes down, sessions drop. The app must degrade gracefully and never present a stale number as if it were live.
- **Low-end Android.** The performance budget is set by a mid-range device several years old, not by a flagship.
- **The walled-garden problem.** *A customer opens this app precisely because they have no internet.* Purchase must complete from inside a partner router's pre-authentication walled garden, which requires the NetLink API and every payment provider domain to be allowlisted on every partner Mikrotik. And when fully offline, the customer must still be able to read the code they already paid for. This is the single hardest constraint in the product and it touches everything.

---

## 7. Scope

**v1**

Account sign-up and sign-in · package catalogue and custom builder · purchase via local wallets · access code issue, storage and retrieval · live balance and expiry · Connect screen with current network and session usage · activity and transaction history · notifications · support · supplier wallet, inventory, contact sync, backend distribution, and sales reporting · Arabic and English with full RTL.

**Later**

Gifting to another number (diaspora) · operator dashboard with revenue-share reporting · multi-tier distribution · family and shared plans · loyalty · advanced analytics.

**Explicitly not doing**

Hotspot map or directory · QR scanning or generation · light theme · landscape layouts · in-app operator onboarding · supplier credit lines · tiered speed products.

---

## 8. Success metrics

Proposed targets for the first two quarters after launch.

| Metric | Definition | Target |
|---|---|---|
| Purchase completion | Sessions reaching the catalogue that end in a paid code | ≥ 60% |
| Time to first code | Sign-up → code in hand, median | < 3 min |
| Walled-garden purchase rate | Purchases completed from state A (unauthenticated, on a partner SSID) | ≥ 40% of all purchases |
| Cross-site usage | Active codes authenticating on ≥ 2 distinct routers in 30 days | ≥ 25% |
| Repeat purchase | Customers buying a second package within 30 days | ≥ 45% |
| Supplier throughput | Median wallet-funded sale, selection → delivered | < 45 s |
| Distribution delivery | Backend sends confirmed delivered on first attempt | ≥ 97% |
| Connected routers | Partner Mikrotiks live on central RADIUS | 25 by end of Q2 |
| Crash-free sessions | Android and iOS combined | ≥ 99.5% |
| Support contact rate | Tickets per 100 purchases | < 4 |

---

## 9. Key risks

| Risk | Impact | Mitigation |
|---|---|---|
| **Walled-garden allowlisting on partner routers** — if partners cannot or will not allowlist the API and payment domains, customers cannot buy while disconnected | Fatal to the core use case; hard launch blocker | Make allowlist configuration a mandatory clause in the operator agreement; ship a verified router config template and a pre-flight check; hold launch in any city where it is not verified |
| **Contact-sync permission rejected by the app stores** — a rejection blocks the entire release, not just the supplier feature | Whole release blocked | Justify the permission precisely in review notes; request it only at the point of use in the supplier flow, never at launch; keep manual number entry as a fully functional fallback so the feature can ship disabled if required |
| **Payment provider agreements not concluded** | No viable rail; no revenue | Sign at least two wallet providers before launch so neither is a single point of failure; abstract the payment layer so a provider can be added without a client release |
| **Validity starts at first authentication** — the trigger sets expiry on the first `Access-Accept`, so a code bought today and first used in a month expires a month later than the customer or the accountant may assume | Support load, disputes, deferred-revenue error | State the rule prominently at purchase and on the code itself; expose `activated_at` and `expires_at` in the app and API; agree the revenue-recognition treatment with finance before launch |
| **Operator churn or under-provisioned uplink** | Bad sessions attributed to NetLink, not the operator | Monitor per-router session quality centrally; make revenue share conditional on availability |
| **Code sharing** — one code, no device binding in v1 | Revenue leakage | Enforce one active session at a time; monitor concurrent-use patterns and revisit device binding on evidence |
| **Price volatility from the dual exchange rate** | Margin erosion in one region | Money modelled as minor units plus currency code; keep regional pricing as an available lever |

---

## 10. Open decisions

Carried from SRS §14.2; each blocks a specific build.

| # | Decision needed | Blocks |
|---|---|---|
| Q-1 | Which wallet providers are commercially confirmed, and what does each integration look like (REST, USSD handoff, provider SDK)? | Payment build |
| Q-2 | YER, USD, or both — and is the Sana'a/Aden split handled by region-based pricing? | Pricing model |
| Q-3 | Is a code bound to one device, or usable from any device the customer signs in from? | Code design |
| Q-4 | May one code run multiple simultaneous sessions, or strictly one at a time? | Code design |
| Q-5 | Volume-based packages only, or also time-based and unlimited? | Catalogue model |
| Q-6 | Supplier discount structure — flat, tiered by volume, or negotiated per account? | Supplier build |
| Q-7 | Does unused supplier inventory expire? | Inventory rules |
| Q-8 | Which SMS aggregator, and at what per-message cost? Determines whether server-side SMS is default or exception | Distribution |
| Q-10 | Is the balance strictly data-based, or can a plan also carry an independently-expiring time limit? | Balance card |
| Q-11 | **Are vouchers valid on every partner router, or scoped to a realm?** The app assumes one nationwide balance, but the architecture routes `@free`, `@main` and `@r2` suffixes to different policies | Voucher endpoints, core promise |

Q-9 (dark-only theme, no QR) is considered settled: confirmed in this document.

---

*End of document — NetLink PRD v1.0 (Draft)*
