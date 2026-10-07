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

That boots the emulator, the mock API, and Metro, then builds and launches the app.

**The app now talks to the real backend**, not the mock — `extra.useMockApi` in
`app.json` is `false`. So the mock's seed logins (`+967771234567`,
`+967712345678`, OTP `123456`) do **not** work; you need a real account on
staging. To go back to the mock, set `extra.useMockApi` to `true`.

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

The backend exists and the app points at it: `https://api-staging.netlinks.dev/v1`.
It implements **17 of the 54 calls** in `src/shared/api/client.ts` — sign-in,
the package list, the four card reads and buying. The rest answer 404, so
Profile, Activity, Support and the whole Supplier section do not work yet.
[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) section 5 has the measured list.

`mock-server/` is still the way to exercise the parts the backend has not built:
it simulates latency, order state machines, RADIUS accounting and 12
fault-injection scenarios. [docs/API.md](./docs/API.md) stays normative — where
it and the backend disagree, the backend is behind.

> `docs/API.md`, `src/shared/api/contract.ts` and `mock-server/` must stay in step.
> Change one, change all three.

## Releasing

Tag `v*` and GitHub Actions builds a signed AAB and APK, publishes a GitHub Release, and
uploads to Google Play. Setup — keystore, service account, secrets — is in
[docs/CI-CD.md](./docs/CI-CD.md).

## License

MIT. See [LICENSE](./LICENSE).
