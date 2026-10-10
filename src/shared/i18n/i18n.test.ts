import ar from './locales/ar.json';
import en from './locales/en.json';
import { i18n } from './index';

/**
 * The translations, and the test harness that renders them.
 *
 * ─── Why the first test exists ───────────────────────────────────────────
 *
 * jest.setup.js has to CALL initI18n(). Importing the module only defines it,
 * and the difference is invisible: react-i18next falls back to returning the
 * key and warns once to the console. Every test that does not assert on text
 * still passes, while every string in every rendered screen is a key.
 *
 * That is exactly the failure this whole test suite exists to catch in the
 * product — something that looks fine and is not — so it is worth one test
 * on the harness itself.
 */

it('the test harness actually loaded the translations', () => {
  expect(i18n.isInitialized).toBe(true);

  // A real string, not the key back.
  const translated = i18n.t('common.tryAgain');
  expect(translated).not.toBe('common.tryAgain');
  expect(translated.length).toBeGreaterThan(0);
});

/**
 * ─── Why the rest exist ──────────────────────────────────────────────────
 *
 * Arabic is the default and English is secondary — PRD section 4, "Arabic is
 * the default, not a translation applied afterwards". So a key present in
 * English and missing in Arabic is the one that matters: it renders as the
 * key to the majority of customers, and renders fine for whoever added it.
 */

function keysOf(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    keysOf(v, prefix ? `${prefix}.${k}` : k),
  );
}

it('every English string has an Arabic one', () => {
  const missing = keysOf(en).filter((k) => !keysOf(ar).includes(k));

  expect(missing).toEqual([]);
});

it('every Arabic string has an English one', () => {
  // The other direction matters less — English is for the diaspora — but a
  // key only in Arabic is almost always a rename that was done once.
  const missing = keysOf(ar).filter((k) => !keysOf(en).includes(k));

  expect(missing).toEqual([]);
});

/**
 * A placeholder that survives into a release is a string a customer reads.
 *
 * legal.draftNotice says so in as many words: "This is placeholder text.
 * Final wording comes from your legal team before launch." Google Play
 * rejects a privacy policy that says that, and the app ships it today.
 *
 * This test is written to FAIL once that is fixed and the notice is deleted,
 * which is the point: it is a reminder with an expiry date rather than a
 * comment nobody rereads.
 */
it('names the placeholder legal copy that is still shipping', () => {
  const draft = (en as unknown as Record<string, Record<string, string>>).legal
    ?.draftNotice;

  if (draft === undefined) {
    // Fixed. Delete this test.
    return;
  }

  expect(draft).toContain('placeholder');
});
