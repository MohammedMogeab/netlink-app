const fs = require('fs');
const path = require('path');

/**
 * app.json is still the configuration. This file exists for one field.
 *
 * ─── Why googleServicesFile cannot live in app.json ──────────────────────
 *
 * Android push needs google-services.json, which identifies the Firebase
 * project. That file is gitignored and must stay that way, so it is simply
 * not there on a CI runner — and `expo prebuild` does not shrug at a
 * googleServicesFile it cannot find, it fails the build:
 *
 *   ENOENT: no such file or directory, open '…/google-services.json'
 *
 * So the field is only set when there is really a file behind it.
 *
 * ─── The order, and why omitting is not the same as not caring ───────────
 *
 * 1. GOOGLE_SERVICES_JSON, if set. That is how release.yml hands the file
 *    to the build, decoded from a repository secret.
 * 2. ./google-services.json, if it exists. That is this laptop.
 * 3. Neither: leave the field off entirely.
 *
 * Case 3 is correct for exactly one job — ci.yml's android-debug, which
 * exists to prove prebuild and autolinking still work and has no business
 * holding a Firebase key. It is wrong for anything shippable, and the
 * failure is the quiet sort: an APK that installs, runs, and never
 * receives a single notification.
 *
 * Nothing here can tell those two apart, so nothing here tries. release.yml
 * checks for the secret before it starts building, next to the keystore
 * check and for the same reason. This only says so out loud.
 */
module.exports = ({ config }) => {
  const fromEnv = process.env.GOOGLE_SERVICES_JSON;
  const local = path.join(__dirname, 'google-services.json');

  let googleServicesFile;
  if (fromEnv && fs.existsSync(fromEnv)) {
    googleServicesFile = fromEnv;
  } else if (fs.existsSync(local)) {
    googleServicesFile = './google-services.json';
  }

  if (!googleServicesFile) {
    // Not thrown. A debug build without Firebase is a legitimate thing to
    // want; a release without it is not, and that is caught in the workflow
    // before twenty minutes of Gradle.
    console.warn(
      '[netlink] no google-services.json, so this build has no Android push. ' +
        'Set GOOGLE_SERVICES_JSON or put the file next to app.json.',
    );
  }

  const android = { ...config.android };
  if (googleServicesFile) {
    android.googleServicesFile = googleServicesFile;
  } else {
    delete android.googleServicesFile;
  }

  return { ...config, android };
};
