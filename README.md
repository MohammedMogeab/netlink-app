# NetLink

**Connect People. Empower Communities.**

One central network across Yemen's independent hotspots. One code, one balance, works anywhere.

NetLink is a roaming layer that federates independent MikroTik hotspot operators, so a
customer buys once and connects at any participating location. This repository is the
mobile app — React Native + Expo, Arabic and English, RTL throughout.

## Run it

```bash
npm install
npm run dev
```

That boots the emulator, the mock API, and Metro, then builds and launches the app. Sign in
with `+967771234567` (customer) or `+967712345678` (supplier) — any password, OTP `123456`.

Requires Node 20+, JDK 17, and an Android SDK with an AVD.
[docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) covers the setup and the failures this project
has actually hit.

## Where things are

| Path | What |
|---|---|
| `src/features/` | Screens, grouped by feature |
| `src/shared/api/` | Typed endpoint contract and HTTP client |
| `src/shared/data/` | TanStack Query hooks — the only thing screens talk to |
| `src/shared/ui/`, `src/theme/` | Design system |
| `mock-server/` | Zero-dependency Node server implementing the same contract |
| `docs/` | Start at [docs/README.md](./docs/README.md) |

There is no backend yet. The app runs entirely against `mock-server/`, which simulates
latency, order state machines, RADIUS accounting and 12 fault-injection scenarios.
[docs/API.md](./docs/API.md) is normative for whoever builds the real one.

> `docs/API.md`, `src/shared/api/contract.ts` and `mock-server/` must stay in step.
> Change one, change all three.

## Releasing

Tag `v*` and GitHub Actions builds a signed AAB and APK, publishes a GitHub Release, and
uploads to Google Play. Setup — keystore, service account, secrets — is in
[docs/CI-CD.md](./docs/CI-CD.md).

## License

MIT. See [LICENSE](./LICENSE).
