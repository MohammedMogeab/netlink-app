/* eslint-disable @typescript-eslint/no-require-imports */

/**
 * "This app is not compatible with your device."
 *
 * ─── What happened ───────────────────────────────────────────────────────
 *
 * Customers were told that on the Play Store and could not install the
 * update. Nothing in AndroidManifest.xml declared a hardware requirement —
 * but Google Play INFERS one from certain permissions, and `USE_FINGERPRINT`
 * is on that list. An inferred feature defaults to required="true", so Play
 * hid the app from every phone without a fingerprint sensor.
 *
 * Biometric unlock is optional in this app and always has been: biometric.ts
 * calls hasHardwareAsync() first, and there is a translated string reading
 * "This phone has no fingerprint sensor." The app handled those phones
 * correctly and was simply never allowed to reach them.
 *
 * ─── Why a test ──────────────────────────────────────────────────────────
 *
 * The fix lives in a config plugin, because android/ is generated and
 * gitignored. That makes it exactly the kind of thing that disappears
 * quietly: delete the plugin from app.json, or rename a key, and the next
 * build goes back to excluding customers — with no error, no warning, and
 * the only symptom being people who cannot install and mostly will not tell
 * you.
 *
 * ─── And then it happened again ──────────────────────────────────────────
 *
 * The first fix listed `android.hardware.fingerprint` and nothing else,
 * because that was the one inference somebody had identified. A customer on
 * a Moto E5 Plus was still refused after it shipped, and the reason the
 * search took three rounds is that the list was built from a diagnosis
 * rather than from the rule.
 *
 * The rule is: Play infers a REQUIRED feature from a whole family of
 * permissions and attributes. ACCESS_WIFI_STATE implies the Wi-Fi radio.
 * android:screenOrientation="portrait" implies the portrait screen. Every
 * app implies a touchscreen unless it says otherwise. So the list now covers
 * the family, not the one member that was caught, and the tests below pin
 * the property — nothing required — rather than one feature's name.
 */

const plugin = require('../../../plugins/withOptionalHardware.js') as {
  markFeaturesOptional: (m: Record<string, unknown>, names?: string[]) => Record<string, unknown>;
  OPTIONAL_FEATURES: string[];
};

type Feature = { $: Record<string, string> };
const featuresOf = (m: Record<string, unknown>) => (m['uses-feature'] ?? []) as Feature[];

describe('Google Play device filters', () => {
  it('declares the fingerprint sensor as not required', () => {
    // The one that shut customers out.
    const manifest = plugin.markFeaturesOptional({});
    const fp = featuresOf(manifest).find(
      (f) => f.$['android:name'] === 'android.hardware.fingerprint',
    );

    expect(fp).toBeDefined();
    expect(fp?.$['android:required']).toBe('false');
  });

  it('overrides an existing required="true" instead of duplicating it', () => {
    // Another plugin, or a future Expo template, may declare it first. Two
    // entries for one feature make the manifest merger fail the build, and
    // leaving theirs alone would silently restore the bug.
    const manifest = plugin.markFeaturesOptional({
      'uses-feature': [
        { $: { 'android:name': 'android.hardware.fingerprint', 'android:required': 'true' } },
      ],
    });

    const all = featuresOf(manifest).filter(
      (f) => f.$['android:name'] === 'android.hardware.fingerprint',
    );

    expect(all).toHaveLength(1);
    expect(all[0].$['android:required']).toBe('false');
  });

  it('leaves features it was not asked about alone', () => {
    // Deliberately something the app will never care about. This example used
    // to be android.hardware.camera, which stopped working as an example the
    // moment the camera joined OPTIONAL_FEATURES — the behaviour under test
    // never changed, only the choice of feature.
    const outside = 'android.hardware.vr.headtracking';
    expect(plugin.OPTIONAL_FEATURES).not.toContain(outside);

    const manifest = plugin.markFeaturesOptional({
      'uses-feature': [{ $: { 'android:name': outside, 'android:required': 'true' } }],
    });

    const found = featuresOf(manifest).find((f) => f.$['android:name'] === outside);

    expect(found?.$['android:required']).toBe('true');
  });

  /*
    Named one by one, because a count passes just as happily when somebody
    swaps one feature for another. These four are the ones THIS manifest
    implies today:

      fingerprint  from USE_FINGERPRINT, held by expo-local-authentication
      wifi         from ACCESS_WIFI_STATE
      portrait     from android:screenOrientation="portrait" on MainActivity
      touchscreen  from being an Android app at all

    Each one on its own is a share of customers who cannot install.
  */
  it.each([
    'android.hardware.fingerprint',
    'android.hardware.wifi',
    'android.hardware.screen.portrait',
    'android.hardware.touchscreen',
  ])('covers %s, which this manifest implies', (name) => {
    expect(plugin.OPTIONAL_FEATURES).toContain(name);
  });

  it('never leaves a feature required', () => {
    const manifest = plugin.markFeaturesOptional({});

    const required = featuresOf(manifest)
      .filter((f) => f.$['android:required'] !== 'false')
      .map((f) => f.$['android:name']);

    // The names are in the failure on purpose: whoever reads it is looking at
    // a phone that cannot install the app, and the feature name is the answer.
    expect(required).toEqual([]);
  });

  it('is safe to apply twice', () => {
    // prebuild can run plugins more than once in a build, and a second pass
    // that appended again would produce the duplicate uses-feature that makes
    // the manifest merger fail.
    const manifest = plugin.markFeaturesOptional(plugin.markFeaturesOptional({}));

    const names = featuresOf(manifest).map((f) => f.$['android:name']);
    expect(new Set(names).size).toBe(names.length);
  });
});
