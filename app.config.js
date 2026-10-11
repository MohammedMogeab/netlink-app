/**
 * app.json is still the configuration. This file exists for one field.
 *
 * ─── Why googleServicesFile cannot live in app.json ──────────────────────
 *
 * Android push needs google-services.json, which identifies the Firebase
 * project. That file is gitignored, and EAS builds from git — so a build
 * machine never has it, and a path in app.json would resolve to nothing
 * there while working perfectly on this laptop. The failure is not a build
 * error either: it is a build that installs, runs, and never receives a
 * single notification.
 *
 * So the path comes from the environment when there is one. On EAS that is
 * a file secret, which the build writes to disk and names in
 * GOOGLE_SERVICES_JSON:
 *
 *   eas secret:create --scope project \
 *     --name GOOGLE_SERVICES_JSON \
 *     --type file \
 *     --value ./google-services.json
 *
 * Locally the variable is unset and the file is next to this one.
 *
 * Everything else — including android.package, which must match the package
 * name registered in Firebase exactly — stays in app.json, spread through
 * untouched.
 */
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile:
      process.env.GOOGLE_SERVICES_JSON || './google-services.json',
  },
});
