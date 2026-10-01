const { withAppBuildGradle, createRunOncePlugin } = require('expo/config-plugins');

/**
 * Expo's prebuild template signs the release build with the *debug* keystore.
 * Since `android/` is generated and gitignored, we cannot just edit it by hand —
 * the edit has to be re-applied on every prebuild, which is what this plugin does.
 *
 * The real signing config is only wired up when the Gradle property
 * `NETLINK_UPLOAD_STORE_FILE` is present, so local `expo run:android` keeps
 * working with no keystore on the machine.
 *
 *   ./gradlew bundleRelease \
 *     -PNETLINK_UPLOAD_STORE_FILE=/abs/path/upload.jks \
 *     -PNETLINK_UPLOAD_STORE_PASSWORD=... \
 *     -PNETLINK_UPLOAD_KEY_ALIAS=upload \
 *     -PNETLINK_UPLOAD_KEY_PASSWORD=...
 */

const PROPERTY = 'NETLINK_UPLOAD_STORE_FILE';

const RELEASE_SIGNING_CONFIG = `
        release {
            if (project.hasProperty('${PROPERTY}')) {
                storeFile file(${PROPERTY})
                storePassword NETLINK_UPLOAD_STORE_PASSWORD
                keyAlias NETLINK_UPLOAD_KEY_ALIAS
                keyPassword NETLINK_UPLOAD_KEY_PASSWORD
            }
        }`;

const DEBUG_SIGNING_CONFIG = 'signingConfig signingConfigs.debug';
const CONDITIONAL_SIGNING_CONFIG = `signingConfig project.hasProperty('${PROPERTY}') ? signingConfigs.release : signingConfigs.debug`;

function addReleaseSigningConfig(contents) {
  const match = contents.match(/signingConfigs\s*\{/);
  if (!match) {
    throw new Error('withReleaseSigning: no `signingConfigs {` block in app/build.gradle.');
  }
  const at = match.index + match[0].length;
  return contents.slice(0, at) + RELEASE_SIGNING_CONFIG + contents.slice(at);
}

function useReleaseSigningConfig(contents) {
  // `signingConfig signingConfigs.debug` appears twice: once for the debug build
  // type, once for release. Anchor on the release block so we only touch the
  // second one.
  const buildTypes = contents.indexOf('buildTypes {');
  if (buildTypes === -1) {
    throw new Error('withReleaseSigning: no `buildTypes {` block in app/build.gradle.');
  }
  const releaseBlock = contents.indexOf('release {', buildTypes);
  if (releaseBlock === -1) {
    throw new Error('withReleaseSigning: no release build type in app/build.gradle.');
  }
  const at = contents.indexOf(DEBUG_SIGNING_CONFIG, releaseBlock);
  if (at === -1) {
    throw new Error(
      'withReleaseSigning: the release build type no longer reads `signingConfig signingConfigs.debug`. ' +
        'The Expo template changed — update plugins/withReleaseSigning.js before releasing.'
    );
  }
  return (
    contents.slice(0, at) +
    CONDITIONAL_SIGNING_CONFIG +
    contents.slice(at + DEBUG_SIGNING_CONFIG.length)
  );
}

const withReleaseSigning = (config) =>
  withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('withReleaseSigning: expected a Groovy app/build.gradle.');
    }
    if (cfg.modResults.contents.includes(PROPERTY)) {
      return cfg; // already applied
    }
    cfg.modResults.contents = useReleaseSigningConfig(
      addReleaseSigningConfig(cfg.modResults.contents)
    );
    return cfg;
  });

module.exports = createRunOncePlugin(withReleaseSigning, 'netlink-release-signing', '1.0.0');

// Exported so the transform can be exercised without running a full prebuild.
module.exports.transformAppBuildGradle = (contents) =>
  contents.includes(PROPERTY)
    ? contents
    : useReleaseSigningConfig(addReleaseSigningConfig(contents));
