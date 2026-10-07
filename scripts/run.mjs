/**
 * One command to get NetLink running on Android.
 *
 *   npm run dev              boot device, start the mock API and Metro, install, launch
 *   npm run dev -- --build   force a Gradle rebuild first
 *   npm run dev -- --clear   reset Metro's cache
 *   npm run dev -- --no-api  skip the mock API (pointing at a real backend)
 *   npm run dev -- --restart-api   restart the mock API to pick up edits
 *
 * Exists because the manual sequence is long and skipping any step produces
 * React Native's red "Unable to load script" screen with no clue which one.
 */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { existsSync, openSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PACKAGE = 'cc.netlink.app';
const AVD = 'Medium_Phone_API_36.1';
const PORT = 8081;
const API_PORT = 4000;
const APK = 'android/app/build/outputs/apk/debug/app-debug.apk';

const EXE = process.platform === 'win32' ? '.exe' : '';
const SDK =
  process.env.ANDROID_HOME ??
  process.env.ANDROID_SDK_ROOT ??
  join(homedir(), 'AppData', 'Local', 'Android', 'Sdk');

const ADB = join(SDK, 'platform-tools', `adb${EXE}`);
const EMULATOR = join(SDK, 'emulator', `emulator${EXE}`);
const EXPO_CLI = join('node_modules', 'expo', 'bin', 'cli');

const args = process.argv.slice(2);
const forceBuild = args.includes('--build');
const clearCache = args.includes('--clear');
const skipApi = args.includes('--no-api');
// The mock API holds its state in memory, so an instance started before your
// last edit keeps serving the old behaviour and looks maddeningly like a bug
// in the app. This restarts it deliberately.
const restartApi = args.includes('--restart-api');

const ok = (m) => console.log(`  \x1b[32m✓\x1b[0m ${m}`);
const warn = (m) => console.log(`  \x1b[33m!\x1b[0m ${m}`);
const step = (m) => console.log(`\n\x1b[1m${m}\x1b[0m`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const adb = (a) => execFileSync(ADB, a, { encoding: 'utf8' }).trim();
const adbSoft = (a) => {
  try {
    return adb(a);
  } catch {
    return '';
  }
};

const devices = () =>
  adbSoft(['devices'])
    .split('\n')
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .filter(([s, state]) => s && state === 'device')
    .map(([s]) => s);

/**
 * `sys.boot_completed` flips before the system server is ready, and installs
 * then fail with "Can't find service: package". Probe the package manager.
 */
const isReady = (serial) =>
  adbSoft(['-s', serial, 'shell', 'getprop', 'sys.boot_completed']).replace(/\r/g, '') === '1' &&
  adbSoft(['-s', serial, 'shell', 'cmd', 'package', 'path', 'android']).includes('package:');

async function metroUp() {
  try {
    const res = await fetch(`http://localhost:${PORT}/status`, {
      signal: AbortSignal.timeout(2500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function apiUp() {
  try {
    const res = await fetch(`http://localhost:${API_PORT}/v1/meta/health`, {
      signal: AbortSignal.timeout(2500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** A half-dead server keeps the port bound without serving; clear it first. */
function freePort(port) {
  try {
    if (process.platform === 'win32') {
      execSync(
        `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | ` +
          `Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"`,
        { stdio: 'ignore' },
      );
    } else {
      execSync(`lsof -ti tcp:${port} | xargs -r kill -9`, { stdio: 'ignore' });
    }
  } catch {
    /* nothing was holding it */
  }
}

async function main() {
  // ---- 1. Device -----------------------------------------------------------
  step('1. Device');
  let serial = devices()[0];

  if (!serial) {
    warn(`none attached — booting ${AVD}`);
    // No snapshot: restoring one has brought a broken network state back.
    spawn(EMULATOR, ['-avd', AVD, '-no-snapshot-load', '-no-boot-anim'], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  }

  const deadline = Date.now() + 5 * 60 * 1000;
  while (Date.now() < deadline) {
    serial = devices()[0];
    if (serial && isReady(serial)) break;
    process.stdout.write('.');
    await sleep(4000);
  }
  if (!serial || !isReady(serial)) throw new Error('device never became ready');
  ok(`ready: ${serial}`);

  // ---- 2. Mock API ---------------------------------------------------------
  // The app talks to this instead of a backend that does not exist yet. Same
  // contract as the real one — see docs/API.md and mock-server/README.md.
  step('2. Mock API');
  if (skipApi) {
    warn('skipped (--no-api)');
  } else if ((await apiUp()) && !restartApi) {
    ok(`already serving on ${API_PORT}`);
  } else {
    if (restartApi) warn('restarting (--restart-api)');
    freePort(API_PORT);
    const apiLog = openSync('api.log', 'a');
    spawn(process.execPath, ['mock-server/index.mjs'], {
      detached: true,
      stdio: ['ignore', apiLog, apiLog],
      windowsHide: true,
    }).unref();

    const until = Date.now() + 20_000;
    while (Date.now() < until && !(await apiUp())) await sleep(1000);
    if (await apiUp()) ok(`serving on ${API_PORT}`);
    else warn('did not come up — see api.log');
  }

  // ---- 3. Metro ------------------------------------------------------------
  step('3. Metro');
  if (await metroUp()) {
    ok(`already serving on ${PORT}`);
  } else {
    freePort(PORT);
    warn('starting');
    const log = openSync('metro.log', 'a');
    const metroArgs = ['expo', 'start', '--dev-client', '--port', String(PORT)];
    if (clearCache) metroArgs.push('--clear');

    // Run Expo's own CLI entry point with this Node rather than going through
    // `npx`: Node 22+ refuses to spawn a `.cmd` without `shell: true`, and a
    // shell wrapper on Windows swallows the detached child on exit.
    spawn(process.execPath, [EXPO_CLI, ...metroArgs.slice(1)], {
      detached: true,
      stdio: ['ignore', log, log],
      windowsHide: true,
    }).unref();

    const until = Date.now() + 3 * 60 * 1000;
    while (Date.now() < until && !(await metroUp())) {
      process.stdout.write('.');
      await sleep(3000);
    }
    if (!(await metroUp())) throw new Error('Metro did not come up — see metro.log');
    ok(`serving on ${PORT}`);
  }

  // ---- 4. Tunnels ----------------------------------------------------------
  // Bound to the device's transport session, so they die whenever the emulator
  // reconnects. This is the usual cause of the red screen — and, for the API
  // port, of every request failing with a network error inside the app.
  step('4. Reverse tunnels');
  adb(['-s', serial, 'reverse', `tcp:${PORT}`, `tcp:${PORT}`]);
  ok(`localhost:${PORT} → Metro`);
  if (!skipApi) {
    adb(['-s', serial, 'reverse', `tcp:${API_PORT}`, `tcp:${API_PORT}`]);
    ok(`localhost:${API_PORT} → mock API`);
  }

  // ---- 5. App --------------------------------------------------------------
  step('5. App');
  const installed = adbSoft(['-s', serial, 'shell', 'pm', 'list', 'packages', PACKAGE]).includes(
    PACKAGE,
  );

  if (forceBuild || !existsSync(APK)) {
    warn(forceBuild ? 'rebuilding (--build)' : 'no APK — building');
    // Gradle directly: `expo run:android` tries to manage the emulator itself
    // and times out even when one is already running.
    //
    // Two Windows details, both of which made --build fail before Gradle was
    // ever reached:
    //
    //   shell: true   Node 22 and later refuse to execute a .bat or .cmd
    //                 without a shell and throw EINVAL. The error names
    //                 spawnSync, so it reads as a broken toolchain rather
    //                 than a missing flag.
    //   absolute path cmd.exe does not resolve a bare `gradlew.bat` against
    //                 the spawn's cwd, so the relative name that works
    //                 without a shell stops working with one.
    const win = process.platform === 'win32';
    const gradlew = join(process.cwd(), 'android', win ? 'gradlew.bat' : 'gradlew');
    execFileSync(
      // Quoted, because a shell concatenates rather than passing argv: without
      // this, a checkout under a path with a space in it (C:\Users\My Name\…)
      // splits into two arguments and Gradle is never found.
      win ? `"${gradlew}"` : gradlew,
      ['assembleDebug'],
      {
        cwd: 'android',
        stdio: 'inherit',
        env: { ...process.env },
        shell: win,
      },
    );
    adb(['-s', serial, 'install', '-r', APK]);
    ok('built and installed');
  } else if (!installed) {
    adb(['-s', serial, 'install', '-r', APK]);
    ok('installed');
  } else {
    ok('already installed');
  }

  // ---- 6. Bundler host -----------------------------------------------------
  // Wiped by every install. Without it the app looks for a bundle inside the
  // APK, which a debug build does not have — hence the red screen.
  step('6. Bundler host');
  const prefs = [
    "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>",
    '<map>',
    `    <string name="debug_http_host">localhost:${PORT}</string>`,
    '    <boolean name="remote_js_debug" value="false" />',
    '</map>',
  ].join('\n');

  adb([
    '-s',
    serial,
    'shell',
    `run-as ${PACKAGE} sh -c 'mkdir -p shared_prefs && cat > shared_prefs/${PACKAGE}_preferences.xml' <<'EOF'\n${prefs}\nEOF`,
  ]);
  ok(`pointed at localhost:${PORT}`);

  // ---- 7. Launch -----------------------------------------------------------
  step('7. Launch');
  adbSoft(['-s', serial, 'shell', 'am', 'force-stop', PACKAGE]);
  adb(['-s', serial, 'shell', 'monkey', '-p', PACKAGE, '-c', 'android.intent.category.LAUNCHER', '1']);
  ok('started');

  console.log(
    `\n\x1b[1mReady.\x1b[0m The first load pulls the JS bundle from Metro, so give it a moment.\n` +
      (skipApi
        ? ''
        : `Sign in:  +967771234567 (customer) · +967712345678 (supplier) — any password, OTP 123456\n`) +
      `Logs:     "${ADB}" logcat -s ReactNativeJS:V\n`,
  );
}

main().catch((error) => {
  console.log(`\n  \x1b[31m✗\x1b[0m ${error.message}\n`);
  process.exit(1);
});
