# Contributing

This is the NetLink phone app. The server, the dashboards and the
documentation live in
**[NetlinkBackend](https://github.com/MohammedMogeab/NetlinkBackend)** —
start there to understand the system; the concepts it documents are the ones
this app displays.

## Before you open a pull request

```bash
npm ci
npm run typecheck
npm test          # jest, plus the build-script tests
npm run lint
```

## Running it

```bash
npm run api       # the bundled mock API on :4000 — no backend needed
npm start
```

`extra.useMockApi` in `app.json` decides whether the app talks to the mock or
to a real server, and nothing else does.

<!-- -->

> **The config is compiled in.** `expo-constants` reads `app.json` at build
> time, so changing `apiBaseUrl` and reloading is not enough — a cold-launched
> dev build keeps the value baked into the APK. Rebuild, or run through the
> dev-client launcher.

## Conventions

**Arabic is the first language, not a translation.** The app is RTL by
default and ships in nine languages. A layout that only works left-to-right is
a bug. In RTL the bottom navigation mirrors — worth remembering when writing
UI tests that tap by position.

**Money is integers** — minor units, hundredths of a rial — and a gigabyte is
10⁹ bytes. Both match the server; see the documentation.

**A code is a credential.** It is never logged, never left in storage after
sign-out, and never shown to anyone but its owner.

## Security

Do not open a public issue for a vulnerability. See [SECURITY.md](SECURITY.md).

## Licence

By contributing you agree your contribution is licensed under the Apache
License 2.0, as in [LICENSE](LICENSE). Template files from Expo remain under
their original MIT licence; see [NOTICE](NOTICE).
