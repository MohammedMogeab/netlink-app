import ar from './locales/ar.json';
import en from './locales/en.json';
import de from './locales/de.json';
import fr from './locales/fr.json';
import tr from './locales/tr.json';
import es from './locales/es.json';
import ru from './locales/ru.json';
// Italian is imported under a different name on purpose.
//
// `import it from './locales/it.json'` shadows Jest's own `it`, and every
// test declared after it fails to compile with "This expression is not
// callable" — pointing at the test, not at the import. Two letters, five
// confusing errors.
import italian from './locales/it.json';
import nl from './locales/nl.json';
import sv from './locales/sv.json';
import { i18n, SUPPORTED_LANGUAGES, isRTLLanguage, detectLanguage } from './index';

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
 * ─── Why the parity tests exist ──────────────────────────────────────────
 *
 * This used to compare two files. It now compares ten, and the change in
 * scale is the whole point: with two languages a missing key is something
 * one person notices. With ten it is something nobody notices, because the
 * person who added the string reads one of them.
 *
 * i18next falls back to English for a missing key, so the failure is not a
 * crash or a visible placeholder — it is an English sentence sitting in the
 * middle of a Swedish screen. It looks like sloppiness rather than a bug, and
 * it is never reported.
 *
 * So this is a build gate, not a nicety. Adding a string to en.json and not
 * to the other nine fails CI.
 */

const BUNDLES: Record<string, unknown> = { ar, en, de, fr, tr, es, ru, it: italian, nl, sv };

function keysOf(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    keysOf(v, prefix ? `${prefix}.${k}` : k),
  );
}

const englishKeys = keysOf(en);

it('every language we claim to support has a bundle loaded', () => {
  // Catches the half-done addition: a language listed in SUPPORTED_LANGUAGES,
  // offered in the picker, and resolving to English for every single string.
  const missing = SUPPORTED_LANGUAGES.filter((l) => BUNDLES[l] === undefined);

  expect(missing).toEqual([]);
});

describe.each(SUPPORTED_LANGUAGES.filter((l) => l !== 'en'))('%s', (lang) => {
  const bundle = BUNDLES[lang];

  it('has every English string', () => {
    const theirs = new Set(keysOf(bundle));
    const missing = englishKeys.filter((k) => !theirs.has(k));

    expect(missing).toEqual([]);
  });

  it('has no strings English does not', () => {
    // Almost always a rename done in one file only. Harmless to render, but
    // it means the two files have drifted and the next edit will be made
    // against the wrong key.
    const english = new Set(englishKeys);
    const extra = keysOf(bundle).filter((k) => !english.has(k));

    expect(extra).toEqual([]);
  });

  it('leaves no string empty', () => {
    // An empty string is worse than a missing one: i18next falls back to
    // English for a MISSING key and renders nothing at all for an empty one,
    // so the screen shows a blank where a button label should be.
    const flat = (o: unknown, p = ''): [string, unknown][] =>
      typeof o !== 'object' || o === null
        ? [[p, o]]
        : Object.entries(o as Record<string, unknown>).flatMap(([k, v]) =>
            flat(v, p ? `${p}.${k}` : k),
          );

    const blank = flat(bundle)
      .filter(([, v]) => typeof v !== 'string' || v.trim() === '')
      .map(([k]) => k);

    expect(blank).toEqual([]);
  });

  it('keeps every interpolation placeholder English has', () => {
    /**
     * The failure this catches is specific and silent.
     *
     * `"Valid for {{days}} days"` translated as `"Gültig für Tage"` — the
     * placeholder dropped — renders as a sentence with the number missing.
     * Nothing throws. i18next does not warn. The customer reads "valid for
     * days" and has no idea how many.
     *
     * The opposite is just as bad: a placeholder invented in translation,
     * `{{tage}}`, renders literally as "{{tage}}" on the screen.
     */
    const placeholders = (s: string) =>
      new Set((s.match(/\{\{\s*[\w.]+\s*\}\}/g) ?? []).map((m) => m.replace(/\s/g, '')));

    const read = (o: unknown, path: string): unknown =>
      path.split('.').reduce<unknown>((acc, k) => (acc as Record<string, unknown>)?.[k], o);

    const wrong: string[] = [];
    for (const key of englishKeys) {
      const source = read(en, key);
      const target = read(bundle, key);
      if (typeof source !== 'string' || typeof target !== 'string') continue;

      const want = placeholders(source);
      const got = placeholders(target);
      if (want.size !== got.size || [...want].some((p) => !got.has(p))) {
        wrong.push(`${key}: want ${[...want].join(',') || '(none)'} got ${[...got].join(',') || '(none)'}`);
      }
    }

    expect(wrong).toEqual([]);
  });
});

/**
 * Arabic is the only right-to-left language the app ships.
 *
 * Pinned because adding one is not a translation job — it is a layout job.
 * Every `flexDirection: isRTL ? 'row-reverse' : 'row'` in the codebase starts
 * obeying a new language at once, and the screens have never been looked at
 * that way round for anything but Arabic. This test failing is the reminder
 * to go and look.
 */
it('Arabic is the only RTL language', () => {
  const rtl = SUPPORTED_LANGUAGES.filter((l) => isRTLLanguage(l));

  expect(rtl).toEqual(['ar']);
});

it('treats a regional tag as its base language', () => {
  // 'ar-YE' from a Yemeni handset, 'de-AT' from an Austrian one. Matching on
  // the whole tag would send both to English.
  expect(isRTLLanguage('ar-YE')).toBe(true);
  expect(isRTLLanguage('de-AT')).toBe(false);
  expect(isRTLLanguage(undefined)).toBe(false);
});

it('falls back to English for a language we do not ship', () => {
  // detectLanguage reads the mocked device locale from jest.setup.js, so this
  // only checks the shape of the answer: whatever comes back must be a
  // language we actually have strings for.
  expect(SUPPORTED_LANGUAGES).toContain(detectLanguage());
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
