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
    const manifest = plugin.markFeaturesOptional({
      'uses-feature': [
        { $: { 'android:name': 'android.hardware.camera', 'android:required': 'true' } },
      ],
    });

    const camera = featuresOf(manifest).find(
      (f) => f.$['android:name'] === 'android.hardware.camera',
    );

    expect(camera?.$['android:required']).toBe('true');
  });

  it('keeps every permission-implied feature in one list', () => {
    // If a permission that implies hardware is added later — CAMERA implies
    // android.hardware.camera, RECORD_AUDIO implies the microphone — it has
    // to be added here too, or it becomes a silent device filter the same way
    // the fingerprint one did.
    expect(plugin.OPTIONAL_FEATURES).toContain('android.hardware.fingerprint');
  });
});
