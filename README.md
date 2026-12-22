<div align="center">

<img src=".github/assets/mark.png" alt="" width="84" height="84">

# NetLink

**Connect people. Empower communities.**

The NetLink customer app — buy a code, see what is left, connect at any hotspot.
React Native · Arabic‑first · ten languages.

[![CI](https://github.com/MohammedMogeab/netlink-app/actions/workflows/ci.yml/badge.svg)](https://github.com/MohammedMogeab/netlink-app/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-d4a033)](LICENSE)
[![React Native](https://img.shields.io/badge/React%20Native-Expo-61DAFB?logo=expo&logoColor=white)](package.json)
[![Docs](https://img.shields.io/badge/docs-netlinks.dev-e06c2b)](https://netlinks.dev/docs)

[**Documentation**](https://netlinks.dev/docs) ·
[Architecture](docs/ARCHITECTURE.md) ·
[Development](docs/DEVELOPMENT.md) ·
[Security](SECURITY.md) ·
[Contributing](CONTRIBUTING.md) ·
[**Server →**](https://github.com/MohammedMogeab/NetlinkBackend)

</div>

---

<div align="center">

| | | | |
|:--:|:--:|:--:|:--:|
| <img src=".github/assets/screens/en-01-home.png" width="195"> | <img src=".github/assets/screens/en-02-connect.png" width="195"> | <img src=".github/assets/screens/en-05-packages.png" width="195"> | <img src=".github/assets/screens/en-06-my-code.png" width="195"> |
| **Balance** | **Connect** | **Packages** | **The code** |

</div>

One code. One balance. Any hotspot on the network. The customer buys once and
stays connected walking from one neighbourhood to the next — this app is where
they see what they bought, what is left of it, and the code itself.

## Arabic is the first language, not a translation

<div align="center">

| | | |
|:--:|:--:|:--:|
| <img src=".github/assets/screens/ar-01-home.png" width="235"> | <img src=".github/assets/screens/ar-02-connect.png" width="235"> | <img src=".github/assets/screens/ar-04-profile.png" width="235"> |

</div>

The app is right‑to‑left by default and ships in **ten languages** — Arabic,
English, French, German, Spanish, Italian, Dutch, Russian, Swedish and Turkish.

RTL is not a stylesheet flag here. The bottom navigation mirrors, icon
direction flips, numbers stay left‑to‑right inside right‑to‑left sentences, and
dates and currency follow the locale. A layout that only works one way is
treated as a bug, not a limitation.

<details>
<summary><b>More screens</b> — activity, profile, language picker</summary>

<br>
<div align="center">

| | | |
|:--:|:--:|:--:|
| <img src=".github/assets/screens/en-03-activity.png" width="215"> | <img src=".github/assets/screens/en-04-profile.png" width="215"> | <img src=".github/assets/screens/en-07-languages.png" width="215"> |
| Activity | Profile | Ten languages |

</div>
</details>

## How it is put together

Screens never speak HTTP. Every call goes through a typed contract, so an
endpoint that changes shape breaks the build rather than the app:

```mermaid
flowchart LR
    S["src/features/<br/><i>screens</i>"] --> Q["src/shared/data/<br/><i>TanStack Query hooks</i>"]
    Q --> C["src/shared/api/contract.ts<br/><i>typed endpoint contract</i>"]
    C --> H["api/client.ts<br/><i>HTTP client</i>"]
    H --> R[["NetLink server"]]
    H -.-> M[["mock-server/"]]
```

| Path | What lives there |
|---|---|
| `src/features/` | Screens, grouped by feature |
| `src/shared/data/` | TanStack Query hooks — the only thing a screen talks to |
| `src/shared/api/` | The typed contract and the HTTP client |
| `src/shared/ui/`, `src/theme/` | The design system |
| `src/shared/i18n/` | Ten locales, RTL handling |
| `mock-server/` | A full server implementing the same contract |

## The mock server

`mock-server/` is a zero‑dependency Node server that implements the whole API
contract — not stubs returning fixtures, but order state machines, simulated
RADIUS accounting that actually decrements a balance over time, realistic
latency, and **12 fault‑injection scenarios** for the failures that are hard to
reproduce on demand: a payment that times out, a code already in use elsewhere,
an expired card, a server that goes away mid‑session.

```bash
npm run api     # http://localhost:4000
```

It means the whole app can be developed, demonstrated and tested with no
backend, no network and no account — and that failure handling gets exercised
in review instead of in production.

> `docs/API.md`, `src/shared/api/contract.ts` and `mock-server/` must stay in
> step. Change one, change all three.

## Run it

Requires Node 20+, JDK 17, and an Android SDK with an AVD.

```bash
npm install
npm run dev     # emulator + mock API + Metro, then builds and launches
```

`extra.useMockApi` in `app.json` decides whether the app talks to the mock or
to a real server, and nothing else does.

<!-- -->

> **The config is compiled in.** `expo-constants` reads `app.json` at build
> time, so changing `apiBaseUrl` and reloading is not enough — a cold‑launched
> dev build keeps the value baked into the APK. Rebuild, or launch through the
> dev‑client.

[docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) covers the setup and the failures
this project has actually hit, which is the more useful half.

## Tests

```bash
npm test          # jest, plus the build-script tests
npm run typecheck
npm run lint
```

## Releasing

Tag `v*` and GitHub Actions builds a signed AAB and APK, publishes a GitHub
Release, and uploads to Google Play. Setup is in [docs/CI-CD.md](./docs/CI-CD.md).

## The two repositories

| | |
|---|---|
| **[NetlinkBackend](https://github.com/MohammedMogeab/NetlinkBackend)** | the engine — billing, RADIUS, provisioning, dashboards, documentation |
| **[netlink-app](https://github.com/MohammedMogeab/netlink-app)** | this one — the customer app |

Start with the server. The concepts this app displays — balances,
entitlements, cost weighting, leases — are defined and documented there.

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).
Check your change in Arabic as well as English — it is the first language, and
half the layout bugs only appear there.

Found a vulnerability? **Do not open an issue.** See [SECURITY.md](SECURITY.md).

## Licence

[Apache License 2.0](LICENSE). Template files from Expo remain under their
original MIT licence — see [NOTICE](NOTICE).
