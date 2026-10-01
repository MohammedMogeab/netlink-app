# Running NetLink

Everything needed to get the app on a device, and the fixes for the failures that have actually happened on this project rather than the ones a generic guide would list.

---

## 1. One command

```bash
npm install
npm run dev
```

That does, in order: boot the Android emulator and wait for the **package manager** (not just `sys.boot_completed`), start the mock API on 4000, start Metro on 8081, set up both reverse tunnels, build and install the APK if needed, write the bundler host into the app's shared prefs, and launch.

| Flag | Effect |
|---|---|
| `--build` | Force a Gradle rebuild first |
| `--clear` | Reset Metro's cache |
| `--no-api` | Skip the mock API (pointing at a real backend) |

Sign in with `+967771234567` (customer) or `+967712345678` (supplier). Any password. The OTP is always `123456`.

Other scripts:

```bash
npm run api          # mock API alone
npm run typecheck    # tsc --noEmit
npm run lint
```

Logs land in `metro.log` and `api.log`, both gitignored.

---

## 2. Requirements

- Node 20+
- JDK 17
- Android SDK with an AVD (the script defaults to `Medium_Phone_API_36.1` — change `AVD` in `scripts/run.mjs` if yours differs)
- Xcode 16+ for iOS

`ANDROID_HOME` should be set; the script falls back to `%LOCALAPPDATA%\Android\Sdk`.

---

## 3. Failures we have actually hit

### Red screen: "Unable to load script"

Nearly always one of three things, in order of likelihood.

**The reverse tunnel died.** `adb reverse` is bound to the device's transport session, so it dies on every emulator reconnect.

```bash
adb reverse tcp:8081 tcp:8081
adb reverse tcp:4000 tcp:4000
```

**The bundler host pref was wiped.** Every reinstall clears it, and a debug build has no bundle inside the APK to fall back to. `npm run dev` rewrites it; by hand:

```bash
adb shell "run-as cc.netlink.app sh -c 'mkdir -p shared_prefs && cat > shared_prefs/cc.netlink.app_preferences.xml'" <<'EOF'
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <string name="debug_http_host">localhost:8081</string>
</map>
EOF
```

**Metro is not actually serving.** A half-dead Metro keeps port 8081 bound without answering. `curl localhost:8081/status` — if that hangs, kill the process holding the port and start again.

### Every API call fails, but Metro works

`adb reverse tcp:4000 tcp:4000` is missing, or the mock API is not running. Check `curl localhost:4000/v1/meta/health`.

### The emulator forces HTTP through a dead proxy

Symptom: everything network-related fails inside the emulator while the host is fine. This machine's emulator has had a stale proxy at `10.135.61.116:8080` baked in. Windows proxy settings, Android Studio launch flags and per-Wi-Fi settings were all ruled out.

The `adb reverse` approach works around it. The permanent fix is in the emulator itself: `⋯` → **Settings** → **Proxy** → **No proxy**.

### `Can't find service: package` during install

The system server died — usually after a hard power-off of the emulator. `sys.boot_completed` flips before the package manager is ready, which is why the script probes the package manager instead. Restart the emulator.

### Gradle cannot download dependencies

If the Gradle daemon was started inside a sandboxed shell it inherits blocked networking and keeps it for its whole life. Stop it and rerun outside the sandbox:

```bash
cd android && ./gradlew --stop
```

### `npx expo run:android` times out

It tries to manage an already-running emulator and gives up. Use Gradle directly — which is what `scripts/run.mjs` does:

```bash
cd android && ./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

### Raw translation keys on screen (`supplier.topUpTitle`)

`initI18n` returns early when already initialised, so Fast Refresh swaps the JSON but i18next keeps the old resources. **Restart the app** after editing translations. Known bug, not yet fixed.

---

## 4. Testing against failure

The app's error handling is only as good as the failures it has seen. The mock server injects them on demand:

```bash
curl -H 'X-Mock-Scenario: payment-declined' ...
```

Scenarios: `network-error`, `slow`, `server-error`, `unauthorized`, `rate-limited`, `maintenance`, `upgrade-required`, `payment-declined`, `payment-pending`, `insufficient-balance`, `delivery-failed`, `otp-invalid`. Full list: `GET /v1/_scenarios`.

To test a scenario in the app, add the header temporarily in `src/shared/api/http.ts`. Prefer scoping it to one call so the rest of the app keeps working around the failure you are looking at.

`POST /v1/_reset` clears orders and quotes without restarting.

---

## 5. Things to check before calling a screen done

Ordered by how often they have caught a real defect here.

1. **Arabic.** Toggle in Profile → Language. RTL defects only appear at runtime, and this has been the single most frequent class of bug in the codebase. Check row direction, icon direction, and text alignment.
2. **Narrow screens.** 320 dp. Horizontal rows overflow there and nowhere else.
3. **The floating tab bar.** It is absolutely positioned and will sit on top of your primary action. Use `tabBarInset`.
4. **Loading and empty states.** The mock server has real latency; if a screen flashes nothing before content, it needs a skeleton. If a list can be empty, it needs an `EmptyState`.
5. **Failure.** Run the screen with `X-Mock-Scenario: server-error` and `network-error`. A screen that renders a blank card on error is not finished.
6. **Session restore.** Kill and relaunch. You should land where you were, signed in.

---

## 6. Project layout

```
src/
  app/navigation/      routes, tab bar
  features/<area>/     screens
  shared/
    api/               wire contract + HTTP client
    data/              query hooks — what screens import
    ui/                design-system primitives
    i18n/              ar + en, RTL
    store/             session
  theme/               colours, type, spacing
  types/               view-model types
mock-server/           the simulated backend
scripts/run.mjs        the one command
docs/                  PRD, SRS, API, architecture
```

The rule that matters: **screens import from `src/shared/data`, never from `src/shared/api` directly.** See [`ARCHITECTURE.md`](./ARCHITECTURE.md) §3.1.

There is no in-app fixture layer any more. `src/shared/mock/data.ts` is gone: every screen goes through the real API layer, and the fixtures live in `mock-server/db.mjs` where the backend team can see them too.

---

## 7. Brand animations

Remotion, in a separate project at `D:/workspace/NetLink-brand`. Renders the intro, the Arabic splash and the pull-to-refresh loader. The in-app loader (`src/shared/ui/LogoLoader.tsx`) is a Reanimated reimplementation, not a video — it uses `@react-native-masked-view/masked-view` because `react-native-svg`'s `<Mask>` renders as a blob on Android.
