# NetLink — Software Requirements Specification (SRS)

**Product:** NetLink Mobile Application
**Tagline:** Connect People. Empower Communities.
**Document version:** 1.0 (Draft)
**Date:** 2026-09-19
**Scope of this document:** Mobile application (iOS + Android, React Native). Backend, RADIUS/AAA core, Mikrotik integration and web admin panel are described **only** where the app depends on them (see §12, API Expectations).
**Market:** Republic of Yemen

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Product Overview](#2-product-overview)
3. [User Classes](#3-user-classes)
4. [Operating Environment & Constraints](#4-operating-environment--constraints)
5. [Design System](#5-design-system)
6. [Screen Inventory & Navigation](#6-screen-inventory--navigation)
7. [Functional Requirements — Customer](#7-functional-requirements--customer)
8. [Functional Requirements — Supplier](#8-functional-requirements--supplier)
9. [Non-Functional Requirements](#9-non-functional-requirements)
10. [Client Data Model](#10-client-data-model)
11. [Technical Architecture](#11-technical-architecture)
12. [API Expectations](#12-api-expectations)
13. [Release Phases](#13-release-phases)
14. [Assumptions & Open Issues](#14-assumptions--open-issues)

---

## 1. Introduction

### 1.1 Purpose

This document specifies the complete requirements for the NetLink mobile application. It is the reference contract between the product owner, the mobile team, and the backend team. Every requirement carries a stable ID (`FR-*`, `NFR-*`) so it can be traced into tickets, test cases, and acceptance sign-off.

### 1.2 Problem Statement

Internet access in Yemen is fragmented. Hundreds of independent operators run their own Mikrotik-based Wi-Fi hotspots in cafés, shops, and residential buildings. Each one is an island: a customer who buys a code in Sana'a cannot use it in Aden, or even in the shop next door. Codes are sold on paper slips, balances are invisible, and there is no record of what a customer bought or how much time or data is left.

### 1.3 Solution

NetLink links those independent Mikrotik hotspots to a single central authentication and accounting platform. A customer buys one package in the app and receives one access code. That code authenticates them at **any** NetLink-connected hotspot, in any city, drawing down from **one shared balance**. To the customer, the whole country behaves like a single Wi-Fi network.

### 1.4 Definitions

| Term | Meaning |
|---|---|
| **Hotspot Operator / Partner** | Independent third party who owns and operates a Mikrotik router and sells internet access locally. Federated into NetLink; **not** an app user in v1. |
| **NAS** | Network Access Server — in this system, an individual Mikrotik router registered with the central platform. |
| **RADIUS / AAA** | Central Authentication, Authorization and Accounting service. Validates access codes and meters usage across all NAS devices. |
| **Access Code** | The credential a customer enters at a hotspot login page. Numeric, memorable, tied to the customer's account. |
| **Package** | A sellable unit of internet (e.g. 5 GB / 7 days). |
| **Balance** | Remaining quota (data and/or time) on the customer's account, shared across all hotspots. |
| **Walled Garden** | Set of domains a Mikrotik allows a device to reach **before** authentication. Must include NetLink API and payment provider endpoints. |
| **Supplier** | Wallet-funded reseller who buys packages in bulk at a discount and distributes them to walk-in customers. |
| **Distribution** | The act of a Supplier delivering a voucher to a customer via SMS or WhatsApp. |
| **CoA / DM** | RADIUS Change-of-Authorization / Disconnect-Message. Used to apply or revoke a session live. |

### 1.5 The Core Insight: Buying Internet Without Internet

The single most important constraint in this product:

> **A customer opens the app precisely because they have no internet connection.**

The app is therefore specified to work in three connectivity states, and every requirement below is written with these in mind:

| State | What works |
|---|---|
| **A — Walled garden** (connected to a NetLink SSID, not yet authenticated) | Full browse, purchase, payment, and code retrieval. Requires NetLink API + payment domains to be allowlisted on every partner Mikrotik. |
| **B — Mobile data / already online** | Everything. |
| **C — Fully offline** | View cached profile, cached balance (with "last updated" timestamp), and **the active access code**. Purchases queue and are not confirmed until connectivity returns. |

State C is non-negotiable: a customer who has already paid must never be unable to read their own code.

---

## 2. Product Overview

### 2.1 System Context

```
                        ┌──────────────────────────────┐
                        │   NetLink Central Platform   │
                        │  (backend — out of app scope)│
                        │                              │
   ┌────────────┐  REST │  ┌────────┐   ┌───────────┐ │
   │  NetLink   │◄──────┼─►│  API   │──►│  Central  │ │
   │ Mobile App │  HTTPS │  │        │   │  RADIUS   │ │
   └────────────┘       │  └────────┘   └─────┬─────┘ │
         │              │       │              │       │
         │              │  ┌────▼────┐         │       │
         │              │  │ Payment │         │       │
         │              │  │ Gateways│         │       │
         │              │  └─────────┘         │       │
         │              └──────────────────────┼───────┘
         │                                     │ RADIUS
         │                        ┌────────────┼────────────┐
         │                        │            │            │
         │                   ┌────▼───┐   ┌───▼────┐  ┌────▼───┐
         │  connects to      │Mikrotik│   │Mikrotik│  │Mikrotik│
         └──────Wi-Fi───────►│ Sana'a │   │  Aden  │  │ Taiz   │
                             └────────┘   └────────┘  └────────┘
                              Partner A    Partner B   Partner C
```

The app never talks to a Mikrotik directly over an API. It talks to the NetLink API. Its only relationship with the router is: (a) joining its Wi-Fi network, and (b) supplying the access code to its captive portal.

### 2.2 The Central Promise

| Before NetLink | With NetLink |
|---|---|
| Code works at one shop only | Code works at every NetLink hotspot nationwide |
| Paper voucher, easily lost | Code stored in your account, always retrievable |
| No idea how much is left | Live balance and expiry in the app |
| Cash only, in person | Local wallets, and buy remotely for family |
| Buy again from scratch each time | One account, top up any time |

### 2.3 Primary Value Flows

**Customer flow**
`Sign up → Browse packages → Pay with local wallet → Receive access code → Connect at any NetLink hotspot → Track balance → Buy more`

**Supplier flow**
`Sign up as business → Top up wallet → Buy packages in bulk at discount → Sync contacts → Select a customer → Send voucher by SMS or WhatsApp → Track sales and margin`

---

## 3. User Classes

### 3.1 UC-1 — Customer (Personal)

The end user who pays for and consumes internet.

- **Profile:** Broad. Students, workers, families. Mixed digital literacy — assume low as the default.
- **Device:** Predominantly mid/low-end Android. iPhone present but a minority.
- **Language:** Arabic first. English is secondary.
- **Key needs:** Buy quickly, know the balance, never lose the code, use it anywhere.
- **Sub-case — Diaspora buyer:** A Yemeni abroad (Saudi, Gulf, elsewhere) who buys a package for family back home. Has card access and reliable internet. Drives the **gifting** requirement (§7.6).

### 3.2 UC-2 — Supplier (Business / Reseller)

A shop owner, phone-credit seller, or agent who resells NetLink packages to walk-in customers.

- **Commercial model:** **Prepaid wallet.** Tops the wallet up with real money, buys packages from it at a discounted rate, and sells to customers at retail price. Margin is their profit. No credit line in v1.
- **Key needs:** Know the wallet balance, buy inventory fast, find a customer in their contacts, deliver the code in seconds, see daily takings and profit.
- **Context:** Serving a customer standing in front of them. Every interaction must be completable in under 30 seconds.

### 3.3 UC-3 — Hotspot Operator (Partner)

Owns the Mikrotik hardware. Earns a revenue share on sessions served on their router.

- **v1:** **Not an app user.** Onboarded manually; reporting delivered out-of-band.
- **Phase 3:** Operator dashboard in-app (see §13).

### 3.4 UC-4 — Administrator

NetLink staff. **Out of scope for this document** — served by a separate web back-office.

### 3.5 Role Model

One account holds one role: `customer` or `supplier`. The role is chosen at sign-up (mirroring the *Continue as Personal / Business* pattern in the reference designs) and changes only through a verification process.

A Supplier account has **full Customer capability in addition** to supplier features — a shop owner also buys internet for themselves.

---

## 4. Operating Environment & Constraints

### 4.1 Platform Support

| | Minimum | Target | Notes |
|---|---|---|---|
| **Android** | 7.0 (API 24) | API 35 | API 24 covers >98% of active Yemeni devices. Going below 24 is not cost-justified. |
| **iOS** | 13.4 | iOS 18 | 13.4 is the React Native floor and covers iPhone 6s and later. |

**Form factors:** Phones from 320 dp wide (e.g. iPhone SE 1st gen, small Androids) through to 6.9" flagships. Tablets: supported via responsive layout, not separately designed. Landscape: not supported in v1 except where the OS forces it.

### 4.2 Environmental Constraints (Yemen-specific)

These are requirements, not context notes. They shape the whole build.

| Constraint | Consequence for the app |
|---|---|
| **Electricity is intermittent** | App must resume cleanly from being force-killed at any moment. No state lives only in memory. |
| **Bandwidth is scarce and expensive** | Aggressive payload minimisation. No autoplay media. Images served at device resolution, cached hard. Target < 500 KB for a cold home-screen load. |
| **Connections drop mid-request** | Every mutating request idempotent and retryable. Payment flows must never double-charge. |
| **Low-end hardware is the norm** | Budget: usable on 2 GB RAM. Hermes engine mandatory. Animations degrade gracefully. |
| **Card payments are largely unavailable domestically** | Local mobile wallets are the primary rail, not a fallback. Cards serve the diaspora only. |
| **Dual exchange rate (Sana'a / Aden)** | Prices cannot be a single YER number. See §4.4. |
| **Arabic is the primary language** | RTL is a first-class layout mode, not an afterthought. |

### 4.3 Localisation

- **FR-L10N-01** — Arabic (`ar-YE`) and English (`en`) shall both be fully supported.
- **FR-L10N-02** — Arabic shall be the default on first launch when the device locale is Arabic; English otherwise.
- **FR-L10N-03** — The entire UI shall mirror correctly in RTL: layout direction, icon direction (back arrows, chevrons, progress arcs), and list alignment.
- **FR-L10N-04** — Language shall be switchable in-app without reinstall, and shall persist across launches.
- **FR-L10N-05** — Numerals shall render as Western Arabic digits (0–9) in both languages, as this is the convention for prices and codes in Yemen.
- **FR-L10N-06** — Dates shall display in Gregorian calendar; Hijri display is a Phase 2 option.
- **FR-L10N-07** — No string shall be hardcoded in a component. All copy lives in translation resource files.

### 4.4 Currency & Pricing

- **FR-CUR-01** — The app shall display prices in the currency and rate determined by the **server**, never computed on the client.
- **FR-CUR-02** — The app shall support **YER** and **USD**.
- **FR-CUR-03** — Because Yemen operates two divergent exchange rates, the server may return a different YER price for the same package depending on the user's pricing region (Sana'a-rate zone vs Aden-rate zone). The app shall render whatever the server sends and shall not cache prices beyond the server-supplied TTL.
- **FR-CUR-04** — Any price older than its TTL shall be re-fetched before checkout. A purchase shall never be submitted against a stale price.

### 4.5 Accessibility

- **NFR-A11Y-01** — Text contrast shall meet WCAG AA (4.5:1 body, 3:1 large text) against the dark surfaces.
- **NFR-A11Y-02** — All interactive targets shall be ≥ 44×44 pt.
- **NFR-A11Y-03** — The app shall honour the OS font-scale setting up to 130% without clipping or overlap.
- **NFR-A11Y-04** — All actionable elements shall carry accessibility labels in the active language for TalkBack / VoiceOver.
- **NFR-A11Y-05** — Status shall never be conveyed by colour alone; pair with an icon or text.

---

## 5. Design System

Derived from the approved NetLink mockups and the reference theme. Dark, high-contrast, warm.

### 5.1 Colour Tokens

**Brand**

| Token | Hex | Use |
|---|---|---|
| `brand/flame` | `#FF6B2C` | Primary action, active state, brand accent |
| `brand/ember` | `#F0400E` | Gradient end, pressed state |
| `brand/gold` | `#FFB627` | Gradient start, highlights |
| `brand/gradient` | `linear(135°, #FFB627 → #FF6B2C → #F0400E)` | Primary buttons, balance card, logo mark |
| `brand/glow` | `#FF6B2C` @ 24% blur 40 | Ambient halo behind hero cards |

**Surfaces**

| Token | Hex | Use |
|---|---|---|
| `bg/base` | `#000000` | App background |
| `bg/surface` | `#121212` | Cards, sheets |
| `bg/raised` | `#1C1C1E` | Nested cards, inputs |
| `bg/overlay` | `#000000` @ 70% | Modal scrim |
| `border/subtle` | `#FFFFFF` @ 8% | Card hairlines |

**Text**

| Token | Hex | Use |
|---|---|---|
| `text/primary` | `#FFFFFF` | Headings, values |
| `text/secondary` | `#9E9E9E` | Labels, captions |
| `text/tertiary` | `#6B6B6B` | Disabled, placeholder |
| `text/onBrand` | `#FFFFFF` | Text on orange fills |

**Semantic**

| Token | Hex | Use |
|---|---|---|
| `success` | `#22C55E` | Connected, completed, received |
| `warning` | `#F59E0B` | Expiring soon, low balance |
| `danger` | `#EF4444` | Failed, expired, destructive |
| `info` | `#3B82F6` | Neutral informational |

### 5.2 Typography

- **Latin:** Inter (400 / 500 / 600 / 700)
- **Arabic:** IBM Plex Sans Arabic (400 / 500 / 600 / 700)

Both are open-licensed, metrically comfortable together, and render well at small sizes on low-DPI screens.

| Style | Size / Line | Weight |
|---|---|---|
| `display` | 48 / 52 | 700 — balance hero ("4.2 GB") |
| `h1` | 28 / 34 | 700 |
| `h2` | 22 / 28 | 600 |
| `h3` | 18 / 24 | 600 |
| `body` | 16 / 24 | 400 |
| `bodyStrong` | 16 / 24 | 500 |
| `caption` | 14 / 20 | 400 |
| `micro` | 12 / 16 | 500 — badges, tab labels |
| `mono` | 32 / 40 | 600, tabular — access code display |

### 5.3 Spacing, Radius, Elevation

- **Spacing scale (dp):** 4, 8, 12, 16, 20, 24, 32, 40, 48. Screen gutter: 20.
- **Radius:** `sm` 12 · `md` 16 · `lg` 20 · `xl` 24 (standard card) · `pill` 999.
- **Elevation:** Expressed as surface lightness plus an optional brand glow. No grey drop shadows — they read as dirt on OLED black.

### 5.4 Core Components

| Component | Specification |
|---|---|
| **Balance Card** | Radius `xl`, `bg/surface` with a radial `brand/glow` from the top edge. Contains: connection icon, label, `display` value, sub-label, circular progress ring, validity, and a page-dot indicator when multiple plans exist. |
| **Primary Button** | Height 56, radius `pill`, `brand/gradient` fill, `bodyStrong` centred label, optional leading icon. Pressed: scale 0.98 + shift to `brand/ember`. |
| **Secondary Button** | Height 56, radius `pill`, `bg/raised` fill, 1 px `border/subtle`. |
| **Quick Action Tile** | Square-ish, radius `lg`, `bg/surface`. Orange icon, `bodyStrong` title, `caption` subtitle. Used in the 4-up home grid. |
| **Activity Row** | Radius `lg`, `bg/surface`. Leading 44 dp circular icon tinted by type, two-line title/timestamp, trailing amount + status pill. |
| **Status Pill** | Radius `pill`, semantic colour @ 15% fill, semantic text, `micro` weight 500. |
| **Bottom Tab Bar** | Floating pill, radius `pill`, `bg/surface` @ 92% with blur, 16 dp inset from screen edges, safe-area aware. Active tab: orange icon + label + 4 dp dot beneath. |
| **Package Card** | Radius `lg`, `bg/surface`. Leading tinted icon, size + validity, trailing price + chevron. Optional "Popular" badge in `brand/flame`. |
| **Access Code Display** | `mono` style, digits grouped in threes, generous letter-spacing, with a prominent copy affordance. |
| **Input Field** | Height 56, radius `md`, `bg/raised`, leading icon, `text/tertiary` placeholder. Focus: 1 px `brand/flame` border. Error: `danger` border + message below. |
| **Skeleton Loader** | `bg/raised` blocks with a slow shimmer. Used for every network-bound region — never a blocking spinner on a full screen. |

### 5.5 Motion

- Durations: 150 ms micro, 250 ms standard, 350 ms screen transition.
- Easing: `cubic-bezier(0.4, 0, 0.2, 1)`.
- **NFR-MOT-01** — All motion shall respect the OS "Reduce Motion" setting.
- **NFR-MOT-02** — Decorative animation shall be disabled automatically on devices reporting < 3 GB RAM.

### 5.6 Explicit Design Exclusions

Per product direction, the following are **removed** from the earlier mockup set:

- **No map screen.** Hotspot discovery is a **text list** sorted by distance (§7.7). Rationale accepted: maps are heavy, need tiles over scarce bandwidth, and require location permission for marginal benefit.
- **No QR code screen.** Access is **code-first**. The access code is the credential; it is displayed as large readable digits with copy and share actions. No QR generation, no QR scanning, no camera permission in v1.

---

## 6. Screen Inventory & Navigation

### 6.1 Navigation Structure

```
RootNavigator
├── AuthStack            (unauthenticated)
│   ├── Splash
│   ├── Onboarding (3 pages)
│   ├── SignIn
│   ├── SignUp
│   ├── RoleSelect          (Personal / Business)
│   ├── OtpVerify
│   ├── ForgotPassword
│   └── ResetPassword
│
├── CustomerTabs         (role = customer)
│   ├── Home
│   ├── Connect
│   ├── Activity
│   └── Profile
│
├── SupplierTabs         (role = supplier)
│   ├── Dashboard
│   ├── Sell
│   ├── Wallet
│   └── Profile
│
└── ModalStack           (presented over either tab set)
    ├── PackageDetail
    ├── Checkout
    ├── PaymentMethod
    ├── PaymentProcessing
    ├── PurchaseSuccess
    ├── GiftRecipient
    ├── SendVoucher
    └── ContactPicker
```

### 6.2 Screen List

**Authentication**

| # | Screen | Purpose |
|---|---|---|
| S-01 | Splash | Brand mark, silent token refresh, route decision |
| S-02 | Onboarding 1 | "One Account Everywhere" |
| S-03 | Onboarding 2 | "Fast, Secure and Reliable" |
| S-04 | Onboarding 3 | "A Smarter Way to Wi-Fi" |
| S-05 | Sign In | Phone or email + password |
| S-06 | Role Select | Personal or Business |
| S-07 | Sign Up | Registration form |
| S-08 | OTP Verify | 6-digit SMS code |
| S-09 | Forgot Password | Request reset |
| S-10 | Reset Password | Set new password |

**Customer**

| # | Screen | Purpose |
|---|---|---|
| S-11 | Home | Balance, quick actions, recent activity |
| S-12 | Packages | Catalog, filterable |
| S-13 | Package Detail | Full terms before purchase |
| S-14 | Checkout | Order summary, price confirmation |
| S-15 | Payment Method | Wallet / card / supplier / balance |
| S-16 | Payment Processing | Blocking status with polling |
| S-17 | Purchase Success | Code reveal, copy, share |
| S-18 | My Access Code | The persistent credential screen |
| S-19 | How to Connect | Step-by-step instructions |
| S-20 | Connect | Connection state + nearby list entry |
| S-21 | Nearby Locations | Distance-sorted **list** (no map) |
| S-22 | Activity | Current usage + history tabs |
| S-23 | Transactions | Purchase and usage ledger |
| S-24 | Transaction Detail | Single record, receipt |
| S-25 | Gift Recipient | Buy a package for someone else |

**Shared**

| # | Screen | Purpose |
|---|---|---|
| S-26 | Profile | Account summary and menu |
| S-27 | Edit Profile | Name, photo, contact details |
| S-28 | My Devices | Active sessions, remote sign-out |
| S-29 | Settings | Notifications, language, security |
| S-30 | Notifications | Notification centre |
| S-31 | Help & Support | Searchable FAQ |
| S-32 | Contact Support | Ticket submission |
| S-33 | Legal | Terms, privacy policy |

**Supplier**

| # | Screen | Purpose |
|---|---|---|
| S-34 | Supplier Dashboard | Wallet, today's sales, profit |
| S-35 | Wallet | Balance and wallet ledger |
| S-36 | Top Up Wallet | Add funds |
| S-37 | Buy Inventory | Bulk purchase at discount |
| S-38 | Inventory | Unsold vouchers on hand |
| S-39 | Contacts | Synced contact list |
| S-40 | Send Voucher | Recipient + channel selection |
| S-41 | Sales History | Distribution ledger |
| S-42 | Customers | Repeat-buyer list |
| S-43 | Reports | Period summary, margin |

---

## 7. Functional Requirements — Customer

### 7.1 Onboarding & Authentication

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-01 | The splash screen shall display the NetLink mark, attempt a silent token refresh, and route to Onboarding, Sign In, or the appropriate tab set within 2 seconds. If the network is unreachable and a valid cached session exists, it shall route into the app offline. | Must |
| FR-AUTH-02 | Onboarding shall show three swipeable pages with a Skip control on pages 1–2 and Get Started on page 3, and shall be shown only on first install. | Must |
| FR-AUTH-03 | Registration shall require: full name, phone number (Yemen `+967`, 9 digits), password, password confirmation. Email shall be optional. | Must |
| FR-AUTH-04 | Phone number shall be the primary account identifier and login credential. | Must |
| FR-AUTH-05 | Registration shall require the user to select **Personal** or **Business** before the form is shown. | Must |
| FR-AUTH-06 | A Business selection shall additionally collect business name and city, and shall create an account in `pending_verification` status with customer-level access until approved. | Must |
| FR-AUTH-07 | Phone numbers shall be verified by a 6-digit OTP delivered by SMS, valid for 5 minutes, with resend permitted after 60 seconds and a maximum of 5 sends per number per hour. | Must |
| FR-AUTH-08 | The OTP screen shall auto-read the code from SMS where the platform permits (Android SMS Retriever; iOS one-time-code autofill). | Should |
| FR-AUTH-09 | Passwords shall be a minimum of 8 characters and shall be validated against a common-password denylist. Strength shall be shown live. | Must |
| FR-AUTH-10 | Sign-in shall accept phone or email plus password, and shall offer a visibility toggle on the password field. | Must |
| FR-AUTH-11 | Password reset shall be initiated by phone OTP. | Must |
| FR-AUTH-12 | Sessions shall use a short-lived access token with a refresh token; refresh shall be transparent to the user. | Must |
| FR-AUTH-13 | The app shall offer biometric unlock (Face ID / Touch ID / Android Biometric) as an opt-in, gating app entry only — never replacing server authentication. | Should |
| FR-AUTH-14 | After 5 consecutive failed sign-in attempts the account shall be rate-limited, with the lockout duration communicated to the user. | Must |
| FR-AUTH-15 | Social sign-in (Google, Apple) shall be included for the diaspora audience. Apple Sign-In is mandatory on iOS if any other social provider is present. | Should |
| FR-AUTH-16 | Sign-out shall clear all tokens and cached personal data, but shall present a confirmation warning if an unsynced purchase is pending. | Must |

### 7.2 Home

| ID | Requirement | Priority |
|---|---|---|
| FR-HOME-01 | Home shall display a time-aware greeting ("Good Morning") with the user's first name and avatar. | Must |
| FR-HOME-02 | Home shall display the Balance Card showing remaining data, total data, percentage ring, and expiry date. | Must |
| FR-HOME-03 | When the user holds more than one active plan, the Balance Card shall become a horizontally paged carousel with dot indicators. | Must |
| FR-HOME-04 | The Balance Card shall display a "last updated" timestamp whenever the data shown is from cache rather than live. | Must |
| FR-HOME-05 | A prominent Buy Package action shall be attached to the Balance Card. | Must |
| FR-HOME-06 | Home shall show four quick actions: **Connect**, **Packages**, **My Code**, **Support**. (The QR tile from the original mockup is replaced by My Code, which opens the code display screen — no QR.) | Must |
| FR-HOME-07 | Home shall show up to five recent activity rows with a See All link to the full Activity screen. | Must |
| FR-HOME-08 | Pull-to-refresh shall re-fetch balance and activity. | Must |
| FR-HOME-09 | When no active plan exists, the Balance Card shall be replaced by an empty state inviting a first purchase. | Must |
| FR-HOME-10 | When remaining data falls below 15% or expiry is within 24 hours, Home shall surface a warning banner with a one-tap renewal. | Should |
| FR-HOME-11 | The notification bell shall show an unread indicator dot. | Should |
| FR-HOME-12 | All network-bound regions shall render skeleton loaders, never a full-screen blocking spinner. | Must |

### 7.3 Package Catalog

| ID | Requirement | Priority |
|---|---|---|
| FR-PKG-01 | The Packages screen shall list all packages available to the user, segmented by tabs (e.g. Data Packages, Popular). | Must |
| FR-PKG-02 | Each package card shall show: data volume, validity period, price in the user's currency, and a type icon. | Must |
| FR-PKG-03 | Packages may carry merchandising badges ("Popular", "Best Value", "New") supplied by the server. | Should |
| FR-PKG-04 | Package Detail shall show: volume, validity, price, speed policy, fair-use terms, coverage note, and any restrictions — before any payment step. | Must |
| FR-PKG-05 | The catalog shall be cached and readable offline, with prices marked as indicative and re-validated at checkout. | Must |
| FR-PKG-06 | The catalog shall support time-based and unlimited package types in addition to volume-based, where the server offers them. | Should |
| FR-PKG-07 | Packages unavailable to the user (region, role, eligibility) shall be hidden rather than shown disabled. | Must |

### 7.4 Purchase & Payment

| ID | Requirement | Priority |
|---|---|---|
| FR-PAY-01 | Checkout shall display an itemised summary: package, price, any fees, and the total, in a single currency, before payment method selection. | Must |
| FR-PAY-02 | The app shall support these payment rails, with the available set returned by the server: **(a)** Yemeni mobile wallets, **(b)** NetLink account balance, **(c)** pay-at-supplier cash reference, **(d)** international card (diaspora), **(e)** bank transfer with proof upload. | Must |
| FR-PAY-03 | Yemeni mobile wallet integrations shall include, subject to commercial agreement: Jawali, Jaib, Floosak, Cash, ONE Cash, and mFloos. The app shall render the enabled list dynamically from the server and shall require **no app release** to add or remove a provider. | Must |
| FR-PAY-04 | Card payment shall never place raw card data in the app's own code. Cards shall be handled by a PCI-compliant provider SDK or a hosted page in a secure web view. | Must |
| FR-PAY-05 | Every purchase request shall carry a client-generated idempotency key, retained until the server confirms, so that a retry after a dropped connection can never create a second charge. | Must |
| FR-PAY-06 | The Payment Processing screen shall poll for the final payment status with exponential backoff, and shall tell the user plainly that closing the app will not cancel the payment. | Must |
| FR-PAY-07 | Payment states shall be represented distinctly: `pending`, `awaiting_user_action`, `succeeded`, `failed`, `expired`, `refunded`. A pending payment shall remain visible in Activity until it resolves. | Must |
| FR-PAY-08 | Where a wallet provider requires an out-of-app step (USSD dial, provider app confirmation, PIN entry), the app shall present clear, illustrated, language-appropriate instructions and shall remain in a waiting state until the server confirms. | Must |
| FR-PAY-09 | On failure, the app shall show the provider's reason in plain language and offer: retry, change method, or contact support. Raw gateway error codes shall never be shown to the user. | Must |
| FR-PAY-10 | On success, the app shall immediately reveal the access code and shall not require any further network call to display it. | Must |
| FR-PAY-11 | A receipt shall be generated for every completed purchase, viewable in Transaction Detail and shareable as text or image. | Should |
| FR-PAY-12 | If connectivity is lost mid-payment, the app shall recover the outcome on next launch and notify the user of the result. | Must |
| FR-PAY-13 | Prices shall be re-validated against the server immediately before payment submission; if the price has changed, the user shall be shown the new price and shall have to re-confirm. | Must |

### 7.5 Access Code & Connection

| ID | Requirement | Priority |
|---|---|---|
| FR-VCH-01 | Each purchase shall yield an access code, displayed in large tabular digits, grouped for readability. | Must |
| FR-VCH-02 | The access code shall be copyable with one tap, with haptic and visual confirmation. | Must |
| FR-VCH-03 | The access code shall be **stored encrypted on the device** and shall be readable with no network connection whatsoever. | Must |
| FR-VCH-04 | My Access Code shall show the current active code, its status, the linked balance, and the expiry date. | Must |
| FR-VCH-05 | The access code shall be shareable via the OS share sheet. | Should |
| FR-VCH-06 | The app shall **not** generate or scan QR codes in v1. | Must |
| FR-VCH-07 | The Connect screen shall show the current connection state: connected to a NetLink hotspot and authenticated, connected but not authenticated, connected to a non-NetLink network, or offline. | Must |
| FR-VCH-08 | When the device is on a NetLink SSID but unauthenticated, the Connect screen shall present a single dominant action that copies the code and opens the captive portal login page. | Must |
| FR-VCH-09 | How to Connect shall provide illustrated step-by-step guidance for both Android and iOS, understandable by a user with no technical background, in Arabic and English. | Must |
| FR-VCH-10 | While a session is active, the app shall show live session data: data consumed this session, session duration, and the hotspot name. | Should |
| FR-VCH-11 | The app shall notify the user when a session ends, when the balance drops below 15%, and when the plan is about to expire. | Should |
| FR-VCH-12 | Where the platform permits, the app shall offer to save the NetLink Wi-Fi network to the device so that it is joined automatically in future (`NEHotspotConfiguration` on iOS, `WifiNetworkSuggestion` on Android). | Could |

> **Phase 2 note — seamless roaming.** The captive-portal-plus-code flow is the v1 mechanism because it works on every Mikrotik today with no device-side dependency. The superior long-term approach is **WPA2-Enterprise (802.1X) or Passpoint / Hotspot 2.0**, where the app provisions a credential profile once and the device then authenticates silently at every NetLink hotspot nationwide with no login page at all. That fully delivers the "one network" promise. It requires EAP configuration on every partner Mikrotik and native provisioning modules in the app, so it is scheduled for Phase 2 (§13) rather than v1.

### 7.6 Gifting

| ID | Requirement | Priority |
|---|---|---|
| FR-GIFT-01 | A user shall be able to purchase a package for another person by entering that person's Yemeni phone number. | Should |
| FR-GIFT-02 | The buyer shall be able to select the recipient from their device contacts, subject to permission. | Should |
| FR-GIFT-03 | On completion, the recipient shall receive the access code by SMS, and the buyer shall receive a confirmation with delivery status. | Should |
| FR-GIFT-04 | The buyer shall be able to attach a short personal message to the delivery. | Could |
| FR-GIFT-05 | Gift purchases shall appear in the buyer's transaction history, labelled with the recipient. | Should |

### 7.7 Nearby Locations

| ID | Requirement | Priority |
|---|---|---|
| FR-LOC-01 | The app shall present NetLink hotspot locations as a **distance-sorted list**. No map shall be rendered. | Must |
| FR-LOC-02 | Each entry shall show: venue name, city/district, approximate distance, and an open/closed indicator where known. | Must |
| FR-LOC-03 | Location permission shall be optional. Without it, the list shall be filterable by city and searchable by name. | Must |
| FR-LOC-04 | Each entry shall offer a "Directions" action that hands off to the device's installed maps application. The app itself shall not embed a map. | Should |
| FR-LOC-05 | The location list shall be cached for offline browsing. | Should |

### 7.8 Activity, Usage & Transactions

| ID | Requirement | Priority |
|---|---|---|
| FR-ACT-01 | Activity shall provide two tabs: **Current** (live plan status) and **History**. | Must |
| FR-ACT-02 | Current shall show remaining volume, percentage ring, volume used, expiry date, and plan status. | Must |
| FR-ACT-03 | History shall show a chronological usage record, grouped by day. | Must |
| FR-ACT-04 | Transactions shall be filterable by All, Purchases, and Usage. | Must |
| FR-ACT-05 | Each transaction row shall show type icon, description, timestamp, amount, and a status pill. | Must |
| FR-ACT-06 | Transaction Detail shall show the full record: reference number, payment method, amount, fees, status, timestamps, and, for purchases, the associated package and code. | Must |
| FR-ACT-07 | Transaction history shall paginate, loading additional pages on scroll. | Must |
| FR-ACT-08 | The most recent page of transactions shall be cached for offline viewing. | Should |
| FR-ACT-09 | The user shall be able to see, per plan, the total amount paid to date. | Must |

### 7.9 Profile & Settings

| ID | Requirement | Priority |
|---|---|---|
| FR-PRF-01 | Profile shall show avatar, name, phone, and account type, with a menu to account, devices, preferences, and support. | Must |
| FR-PRF-02 | The user shall be able to edit name, avatar, and email. Changing the phone number shall require OTP re-verification. | Must |
| FR-PRF-03 | Avatar upload shall compress client-side to no more than 200 KB before transmission. | Must |
| FR-PRF-04 | My Devices shall list devices with an active session and allow remote sign-out of any device, including the current one. | Should |
| FR-PRF-05 | Settings shall expose: notification toggles by category, language, biometric lock, and links to legal documents. | Must |
| FR-PRF-06 | The app is dark-mode native. A light theme is out of scope for v1; the Dark Mode toggle shown in earlier mockups shall be removed rather than shipped non-functional. | Must |
| FR-PRF-07 | The user shall be able to request account deletion from within the app, as required by both app stores. | Must |
| FR-PRF-08 | The app version and build number shall be visible in Settings. | Must |

### 7.10 Notifications

| ID | Requirement | Priority |
|---|---|---|
| FR-NOT-01 | The app shall support push notifications for: purchase confirmed, payment failed, low balance, plan expiring, plan expired, voucher received, and promotions. | Must |
| FR-NOT-02 | Notification permission shall be requested contextually after the user's first successful purchase, not on first launch. | Must |
| FR-NOT-03 | Tapping a notification shall deep-link to the relevant screen. | Must |
| FR-NOT-04 | An in-app notification centre shall retain notification history with read/unread state. | Should |
| FR-NOT-05 | Notification content shall be delivered in the user's selected language. | Must |
| FR-NOT-06 | Because push delivery is unreliable on low-end Android and under poor connectivity, every critical notification shall also have an in-app equivalent that the user can discover without the push. | Must |

### 7.11 Support

| ID | Requirement | Priority |
|---|---|---|
| FR-HLP-01 | Help & Support shall provide a searchable FAQ, cached for offline reading. | Must |
| FR-HLP-02 | The FAQ shall cover at minimum: how to connect, payment methods, package information, coverage, and reporting a problem. | Must |
| FR-HLP-03 | The user shall be able to submit a support ticket with a category, description, and optional screenshot. | Must |
| FR-HLP-04 | Device and app diagnostics shall be attached automatically to tickets, with the user informed. | Should |
| FR-HLP-05 | A WhatsApp support handoff shall be offered, as it is the dominant support channel in the market. | Should |
| FR-HLP-06 | Ticket status shall be viewable in-app. | Could |

---

## 8. Functional Requirements — Supplier

### 8.1 Commercial Model

The Supplier is a **prepaid wallet reseller**:

```
1. Supplier adds real money to their NetLink wallet
2. Supplier buys packages from that wallet at a discounted (wholesale) rate
3. Vouchers sit in the Supplier's inventory
4. A walk-in customer pays the Supplier cash at retail price
5. Supplier sends that customer a voucher by SMS or WhatsApp
6. Supplier's profit = retail price − wholesale price
```

No credit line, no post-paid settlement, no negative balance — in v1 a Supplier can never owe NetLink money.

### 8.2 Wallet

| ID | Requirement | Priority |
|---|---|---|
| FR-WAL-01 | The Supplier Dashboard shall display the current wallet balance prominently. | Must |
| FR-WAL-02 | The Supplier shall be able to top up the wallet using the same payment rails available to customers. | Must |
| FR-WAL-03 | The wallet ledger shall record every credit and debit with timestamp, type, amount, resulting balance, and reference. | Must |
| FR-WAL-04 | The wallet balance shall be **server-authoritative**. The client shall never compute it, and shall display a cached value only with an explicit "last updated" timestamp. | Must |
| FR-WAL-05 | A purchase that would exceed the wallet balance shall be rejected client-side with a clear message and a top-up shortcut, and shall also be rejected server-side. | Must |
| FR-WAL-06 | The Supplier shall be warned when the wallet balance falls below a configurable threshold. | Should |
| FR-WAL-07 | The Supplier shall be able to export the wallet ledger for a chosen period. | Could |

### 8.3 Inventory

| ID | Requirement | Priority |
|---|---|---|
| FR-INV-01 | The Supplier shall be able to purchase packages in bulk, specifying quantity per package type. | Must |
| FR-INV-02 | The purchase screen shall show, per line and in total: wholesale cost, expected retail value, and expected profit. | Must |
| FR-INV-03 | Purchased vouchers shall be added to the Supplier's inventory in `available` state. | Must |
| FR-INV-04 | Inventory shall be viewable grouped by package type with counts, and shall be filterable by state: `available`, `sent`, `redeemed`, `expired`. | Must |
| FR-INV-05 | Inventory counts shall be cached locally so that a Supplier can see what they hold while offline. | Must |
| FR-INV-06 | The Supplier shall be alerted when the count of any package type falls below a configurable threshold. | Should |
| FR-INV-07 | Bulk purchases shall be idempotent, so that a retry after a dropped connection cannot double-purchase. | Must |

### 8.4 Contacts

Contact access is the most privacy-sensitive capability in the app and is specified conservatively, because both app stores scrutinise it heavily and a rejection here blocks the entire release.

| ID | Requirement | Priority |
|---|---|---|
| FR-CON-01 | Contact synchronisation shall be available to Supplier accounts only. | Must |
| FR-CON-02 | Contact permission shall be requested only at the moment the Supplier first chooses to use the contact picker, accompanied by a plain-language explanation of exactly what is accessed and why. Permission shall never be requested at launch or during onboarding. | Must |
| FR-CON-03 | The feature shall be fully usable without granting permission, by entering a phone number manually. Contact sync shall be a convenience, never a gate. | Must |
| FR-CON-04 | Only the **name and phone number** of a contact shall be read. Email addresses, postal addresses, notes, photographs, organisations, and all other contact fields shall not be accessed. | Must |
| FR-CON-05 | Contacts shall be **matched locally on the device by default**. Where server-side matching is unavoidable, only a salted hash of the normalised phone number shall be transmitted — never a plaintext address book. | Must |
| FR-CON-06 | The Supplier shall be able to revoke contact sync and delete all synchronised contact data from within the app, with deletion propagating to the server. | Must |
| FR-CON-07 | Contact data shall be stored encrypted on the device. | Must |
| FR-CON-08 | The contact list shall be searchable by name and number, and shall show which contacts are existing NetLink customers. | Should |
| FR-CON-09 | Phone numbers shall be normalised to E.164 (`+967…`) before matching or sending. | Must |
| FR-CON-10 | The privacy policy shall describe the contact feature explicitly, and shall be linked from the permission prompt. | Must |

### 8.5 Distribution

| ID | Requirement | Priority |
|---|---|---|
| FR-DST-01 | The Supplier shall be able to send a voucher to a recipient identified by a contact or a manually entered phone number. | Must |
| FR-DST-02 | The Supplier shall select the delivery channel: **SMS** or **WhatsApp**. | Must |
| FR-DST-03 | WhatsApp delivery in v1 shall open WhatsApp via deep link with a pre-composed message containing the code and connection instructions. The Supplier confirms the send inside WhatsApp. | Must |
| FR-DST-04 | SMS delivery shall offer two modes where available: the device's own SMS composer via deep link, and server-side SMS through a gateway. The server-side option shall be preferred when the Supplier has connectivity. | Must |
| FR-DST-05 | The message template shall be localised, shall include the access code, the package details, and a short connection instruction, and shall be server-configurable without an app release. | Must |
| FR-DST-06 | Sending shall mark the voucher `sent` and record recipient, channel, and timestamp. For device-composer sends, the app shall ask the Supplier to confirm the send completed, since the OS gives no delivery callback. | Must |
| FR-DST-07 | The Supplier shall be able to resend a voucher to the same recipient, with resends recorded and rate-limited. | Should |
| FR-DST-08 | The Supplier shall never be able to send the same voucher to two different recipients. | Must |
| FR-DST-09 | The full distribution flow — from opening the Sell tab to the message being composed — shall be completable in **four taps or fewer**, because the Supplier is serving a customer standing in front of them. | Must |
| FR-DST-10 | If WhatsApp is not installed, the WhatsApp option shall be hidden rather than shown as an error. | Must |
| FR-DST-11 | Bulk distribution to multiple recipients at once is deferred to Phase 2. | Won't (v1) |

> **Phase 2 note — WhatsApp Business API.** The deep-link approach in FR-DST-03 requires no approval, costs nothing, and works immediately, but it cannot confirm delivery and needs a manual tap per send. Moving to the WhatsApp Business API would give automated sending and delivery receipts, at the cost of Meta Business verification, approved message templates, and per-message fees. Revisit once distribution volume justifies it.

### 8.6 Supplier Reporting

| ID | Requirement | Priority |
|---|---|---|
| FR-SUP-01 | The Dashboard shall show today at a glance: wallet balance, vouchers sold, revenue, and profit. | Must |
| FR-SUP-02 | Sales History shall list every distribution with recipient, package, wholesale cost, retail price, margin, channel, and timestamp. | Must |
| FR-SUP-03 | Reports shall summarise a selectable period (today, week, month, custom) with totals for sales volume, revenue, cost, and profit. | Should |
| FR-SUP-04 | The Customers screen shall list recipients the Supplier has sold to, with purchase counts and last purchase date, so repeat customers can be served quickly. | Should |
| FR-SUP-05 | The Supplier shall be able to see which of their distributed vouchers have actually been redeemed. | Should |
| FR-SUP-06 | Reports shall be exportable or shareable as a summary image or text. | Could |

---

## 9. Non-Functional Requirements

### 9.1 Performance

| ID | Requirement | Target |
|---|---|---|
| NFR-PERF-01 | Cold start to first interactive frame | ≤ 2.5 s on a 2019 mid-range Android |
| NFR-PERF-02 | Screen-to-screen navigation | ≤ 300 ms |
| NFR-PERF-03 | Home data payload | ≤ 50 KB |
| NFR-PERF-04 | Total cold home-screen network load | ≤ 500 KB |
| NFR-PERF-05 | List scrolling | 60 fps at ≥ 95% of frames; virtualised lists throughout |
| NFR-PERF-06 | Android APK / AAB download size | ≤ 25 MB |
| NFR-PERF-07 | Runtime memory | Stable under 200 MB on a 2 GB device |
| NFR-PERF-08 | API request timeout | 30 s, with retry and exponential backoff |

### 9.2 Reliability & Offline

| ID | Requirement |
|---|---|
| NFR-REL-01 | The app shall function in all three connectivity states defined in §1.5. |
| NFR-REL-02 | The active access code shall be retrievable with zero connectivity, always. |
| NFR-REL-03 | The app shall detect walled-garden state and shall not misreport it as "offline" to the user. |
| NFR-REL-04 | All mutating requests shall be idempotent via a client-supplied key. |
| NFR-REL-05 | The app shall resume correctly after being force-killed at any point, including mid-payment. |
| NFR-REL-06 | Crash-free session rate shall exceed 99.5%. |
| NFR-REL-07 | Cached data shall always be labelled with its age when it may be stale. |
| NFR-REL-08 | Network failures shall produce actionable, human messages — never a raw error code or an empty screen. |

### 9.3 Security

| ID | Requirement |
|---|---|
| NFR-SEC-01 | All network traffic shall use TLS 1.2 or higher. Cleartext HTTP shall be disabled at the platform level on both OSes. |
| NFR-SEC-02 | Tokens, access codes, and contact data shall be stored in iOS Keychain / Android Keystore-backed encrypted storage — never in plain `AsyncStorage`. |
| NFR-SEC-03 | Certificate pinning shall be applied to the NetLink API domain, with a documented rotation procedure. |
| NFR-SEC-04 | The app shall contain no hardcoded secrets, API keys, or credentials. |
| NFR-SEC-05 | Access codes and payment details shall be masked in screenshots where the platform permits, and excluded from the app switcher preview. |
| NFR-SEC-06 | Logs shall never contain tokens, codes, passwords, full phone numbers, or payment data. |
| NFR-SEC-07 | The app shall detect rooted/jailbroken devices and warn the user, without blocking access. |
| NFR-SEC-08 | Sessions shall expire after a defined period of inactivity, requiring re-authentication. |
| NFR-SEC-09 | All client input shall be validated, and validation shall be re-performed server-side without exception. |
| NFR-SEC-10 | Third-party dependencies shall be scanned for known vulnerabilities in CI on every build. |

### 9.4 Privacy & Compliance

| ID | Requirement |
|---|---|
| NFR-PRIV-01 | The app shall collect only data necessary for the specified functionality. |
| NFR-PRIV-02 | A privacy policy and terms of service shall be accessible before sign-up and from Settings. |
| NFR-PRIV-03 | Every sensitive permission shall be requested in context with a plain-language rationale. |
| NFR-PRIV-04 | In-app account deletion shall be provided, as required by Apple App Store and Google Play. |
| NFR-PRIV-05 | Google Play Data Safety and Apple Privacy Nutrition Label declarations shall be accurate and shall be kept in sync with the code. |
| NFR-PRIV-06 | Analytics shall be non-identifying by default and shall exclude access codes and payment details entirely. |

### 9.5 Maintainability

| ID | Requirement |
|---|---|
| NFR-MNT-01 | The design system shall be implemented as tokens. No component shall contain a hardcoded colour or spacing literal. |
| NFR-MNT-02 | The codebase shall be TypeScript in strict mode. |
| NFR-MNT-03 | Feature-based folder structure, with shared UI primitives isolated from feature logic. |
| NFR-MNT-04 | Payment providers shall be implemented behind a common interface so a new provider requires no change to checkout code. |
| NFR-MNT-05 | Copy, package catalog, payment method list, and message templates shall all be server-driven, so that commercial changes do not require an app release. |
| NFR-MNT-06 | Unit test coverage shall exceed 70% on business logic; all payment and voucher flows shall carry integration tests. |
| NFR-MNT-07 | The app shall support forced-update and soft-update prompts driven by a server-supplied minimum version. |

---

## 10. Client Data Model

Entities the app persists or caches. Field lists are indicative; the server contract is authoritative.

| Entity | Key fields |
|---|---|
| **User** | `id`, `fullName`, `phone`, `email?`, `avatarUrl?`, `role`, `status`, `language`, `createdAt` |
| **SupplierProfile** | `userId`, `businessName`, `city`, `verificationStatus`, `discountTier` |
| **Plan** (active subscription) | `id`, `packageId`, `dataTotal`, `dataRemaining`, `dataUsed`, `validFrom`, `validUntil`, `status`, `lastSyncedAt` |
| **Package** | `id`, `name`, `dataVolume`, `validityDays`, `price`, `currency`, `wholesalePrice?`, `badge?`, `iconType`, `terms`, `priceTtl` |
| **AccessCode** | `id`, `code` *(encrypted)*, `planId`, `status`, `issuedAt`, `expiresAt` |
| **Transaction** | `id`, `type`, `description`, `amount`, `currency`, `status`, `paymentMethod`, `reference`, `packageId?`, `recipientPhone?`, `createdAt` |
| **PaymentMethod** | `id`, `provider`, `displayName`, `logoUrl`, `type`, `enabled`, `requiresExternalStep`, `instructions` |
| **WalletAccount** | `userId`, `balance`, `currency`, `lowBalanceThreshold`, `lastSyncedAt` |
| **WalletTransaction** | `id`, `type`, `amount`, `balanceAfter`, `reference`, `createdAt` |
| **InventoryItem** | `id`, `packageId`, `voucherCode` *(encrypted)*, `state`, `wholesaleCost`, `retailPrice`, `purchasedAt` |
| **Contact** | `localId`, `displayName`, `phoneE164`, `isNetLinkUser`, `lastPurchaseAt?` |
| **Distribution** | `id`, `inventoryItemId`, `recipientPhone`, `recipientName?`, `channel`, `status`, `sentAt`, `redeemedAt?` |
| **Location** | `id`, `name`, `city`, `district`, `lat`, `lng`, `distanceMeters?`, `openStatus?` |
| **Notification** | `id`, `type`, `title`, `body`, `deepLink?`, `read`, `createdAt` |
| **Session** (device) | `id`, `deviceName`, `platform`, `lastActiveAt`, `isCurrent` |

**Storage policy**

| Class | Store |
|---|---|
| Tokens, access codes, voucher codes, contacts | Keychain / Keystore-backed encrypted storage |
| Profile, plans, catalog, transactions, locations | Encrypted local database (MMKV or SQLite) |
| Images | Disk cache with size cap and LRU eviction |
| Ephemeral UI state | Memory only |

---

## 11. Technical Architecture

### 11.1 Stack

| Concern | Choice | Rationale |
|---|---|---|
| Framework | React Native (latest stable) with **Expo + prebuild / dev client** | Expo's tooling, OTA updates, and build pipeline are a large win; prebuild keeps full native access for the Wi-Fi and contacts modules. |
| Language | TypeScript, strict | Payment and voucher logic is too consequential for untyped code. |
| JS engine | Hermes | Mandatory — materially better cold start and memory on low-end Android. |
| Navigation | React Navigation (native stack) | Native transitions, mature RTL support. |
| Server state | TanStack Query | Caching, retry, background refresh, and offline semantics out of the box. |
| Client state | Zustand | Small, no boilerplate, sufficient for this surface area. |
| Persistence | MMKV (encrypted) | Fastest option on low-end Android; synchronous reads suit cold start. |
| Secure storage | `expo-secure-store` / Keychain / Keystore | For tokens, codes, contacts. |
| Forms | React Hook Form + Zod | Shared validation schemas between form and API layer. |
| i18n | i18next + `expo-localization` | Mature RTL and pluralisation handling. |
| Animation | Reanimated + Gesture Handler | Runs on the UI thread; degrades cleanly per NFR-MOT-02. |
| Push | Firebase Cloud Messaging + APNs | |
| Monitoring | Sentry | Crash and performance monitoring with release tracking. |
| OTA updates | Expo Updates | Critical: shipping a fix through store review is far too slow for a payments app. |

### 11.2 Project Structure

```
src/
├── app/                 # Navigation, providers, root
├── features/
│   ├── auth/
│   ├── home/
│   ├── packages/
│   ├── payment/
│   ├── voucher/
│   ├── connect/
│   ├── activity/
│   ├── profile/
│   └── supplier/
│       ├── wallet/
│       ├── inventory/
│       ├── contacts/
│       └── distribution/
├── shared/
│   ├── ui/              # Design-system primitives
│   ├── api/             # Client, interceptors, error mapping
│   ├── storage/         # Secure + cached storage
│   ├── i18n/
│   ├── hooks/
│   └── utils/
├── theme/               # Tokens: colour, type, spacing, radius
└── types/
```

### 11.3 Cross-Cutting Design Decisions

**Server-driven configuration.** Payment providers, package catalog, message templates, FAQ content, and feature flags all come from the server. Commercial changes — a new wallet provider, a price change, a new package — must never require an app release.

**Idempotency everywhere.** Every mutating call carries a client-generated key that persists across app restarts. This is the single defence against double-charging users on a network that drops connections routinely.

**Offline-first reads.** Every read renders from cache immediately, then revalidates. The user always sees something, with staleness labelled.

**Walled-garden awareness.** A dedicated connectivity service distinguishes *offline*, *captive-portal-restricted*, and *fully online*, and drives UI copy accordingly. Treating the walled-garden state as plain "offline" would break the core purchase flow.

---

## 12. API Expectations

App scope only — this is what the app requires from the backend, not a backend design.

### 12.1 Conventions

- REST over HTTPS, JSON.
- `Authorization: Bearer <accessToken>`.
- `Accept-Language: ar | en` on every request; the server localises error messages.
- `Idempotency-Key: <uuid>` on every POST that creates or charges.
- Errors return a stable machine `code`, a localised human `message`, and an optional `details` object.
- All money is an integer minor unit plus a currency code. Never a float.
- All timestamps are ISO 8601 UTC.

### 12.2 Required Endpoints

**Auth**
```
POST   /auth/register
POST   /auth/login
POST   /auth/otp/send
POST   /auth/otp/verify
POST   /auth/refresh
POST   /auth/logout
POST   /auth/password/forgot
POST   /auth/password/reset
```

**Profile**
```
GET    /me
PATCH  /me
POST   /me/avatar
GET    /me/devices
DELETE /me/devices/:id
POST   /me/delete-request
```

**Catalog & Plans**
```
GET    /packages
GET    /packages/:id
GET    /plans/active
GET    /plans/:id/usage
```

**Purchase & Payment**
```
GET    /payment-methods
POST   /orders                     # idempotent
GET    /orders/:id                 # polled for terminal status
POST   /orders/:id/cancel
GET    /transactions?filter=&cursor=
GET    /transactions/:id
```

**Voucher & Connection**
```
GET    /access-code
GET    /sessions/current
GET    /locations?lat=&lng=&city=
```

**Supplier**
```
GET    /supplier/wallet
GET    /supplier/wallet/transactions
POST   /supplier/wallet/topup       # idempotent
GET    /supplier/inventory
POST   /supplier/inventory/purchase # idempotent
POST   /supplier/contacts/match     # hashed numbers only
DELETE /supplier/contacts
POST   /supplier/distribute         # idempotent
GET    /supplier/distributions
GET    /supplier/reports?period=
```

**Platform**
```
GET    /config                      # feature flags, min version, templates
GET    /faq
POST   /support/tickets
GET    /notifications
POST   /notifications/:id/read
POST   /devices/push-token
```

### 12.3 Backend Dependencies Outside App Scope

The app cannot deliver its core promise unless the platform team provides:

1. **Central RADIUS/AAA** federating every partner Mikrotik, so one code authenticates nationwide against one shared balance.
2. **Walled-garden allowlisting on every partner Mikrotik** covering the NetLink API domain, the payment provider domains, and the app's asset CDN. Without this the app is unreachable at the exact moment a customer needs it. **This is a hard launch blocker.**
3. **Real-time accounting ingestion** so that balances shown in the app are accurate, with defined tolerance for lag.
4. **Live session control** (RADIUS CoA / Disconnect-Message) so quota exhaustion and manual sign-out take effect immediately.
5. **NAS registration and health monitoring**, so the Nearby list reflects hotspots that are actually online.
6. **Payment gateway integrations** with webhook reconciliation for each Yemeni wallet provider.
7. **SMS gateway** for OTP and server-side voucher delivery.

---

## 13. Release Phases

### Phase 1 — MVP (Customer core)

Authentication and OTP · Home with balance · Package catalog and purchase · Two local wallet payment providers · Access code display with offline retrieval · How to Connect · Activity and transactions · Profile and settings · Arabic and English with RTL · Help & FAQ.

**Exit criterion:** a customer can buy a package with a local wallet and successfully get online at a partner hotspot in a second city.

### Phase 2 — Supplier

Business sign-up and verification · Wallet and top-up · Bulk inventory purchase · Contact sync · SMS and WhatsApp distribution · Sales history and reports.

**Exit criterion:** a Supplier can serve a walk-in customer end to end in under 30 seconds.

### Phase 3 — Growth

Seamless roaming via 802.1X / Passpoint (removes the captive portal entirely) · Gifting and diaspora card payments · Auto-renewal · Referrals · Full notification centre · Bulk distribution · Additional payment providers.

### Phase 4 — Ecosystem

Hotspot Operator app experience with revenue-share reporting · Multi-tier distribution · Family and shared plans · Loyalty programme · Advanced analytics.

---

## 14. Assumptions & Open Issues

### 14.1 Assumptions

| # | Assumption | Risk if wrong |
|---|---|---|
| A-1 | Partner Mikrotiks can be configured with walled-garden allowlists and central RADIUS. | Fatal — the product model does not work otherwise. |
| A-2 | Commercial agreements with at least two Yemeni wallet providers will be in place before launch. | High — no viable payment rail. |
| A-3 | The access code is the sole credential; no per-device binding is required in v1. | Medium — sharing/fraud exposure. |
| A-4 | Supplier verification is a manual back-office process in v1. | Low. |
| A-5 | Hotspot operators are onboarded outside the app in v1. | Low. |
| A-6 | One shared balance is drawn down identically regardless of which hotspot serves the session. | Medium — affects revenue-share and reconciliation design. |

### 14.2 Open Issues — Require a Decision

| # | Question | Blocks |
|---|---|---|
| Q-1 | Which wallet providers are commercially confirmed, and what does each integration actually look like (REST, USSD handoff, provider SDK)? | §7.4 build |
| Q-2 | Is pricing in YER, USD, or both — and is the Sana'a/Aden rate split handled by region-based pricing? | §4.4 build |
| Q-3 | Should an access code be bound to a single device, or usable on any device the customer signs in from? | §7.5 design |
| Q-4 | Can one code be used on multiple devices simultaneously, or is it strictly one active session at a time? | §7.5 design |
| Q-5 | Are packages volume-based only, or also time-based and unlimited? | §7.3 catalog model |
| Q-6 | What is the Supplier discount structure — flat, tiered by volume, or negotiated per account? | §8.1 build |
| Q-7 | Does an unused voucher in Supplier inventory expire? | §8.3 rules |
| Q-8 | Which SMS aggregator will be used, and what is the per-message cost? It determines whether server-side SMS is the default or the exception. | FR-DST-04 |
| Q-9 | Confirm the removal of Dark Mode toggle (app is dark-only) and the removal of all QR functionality. | §5.6, FR-PRF-06 |
| Q-10 | Is the balance strictly data-based, or can a plan also carry a time limit that expires independently? | Balance Card design |

---

*End of document — NetLink SRS v1.0 (Draft)*
