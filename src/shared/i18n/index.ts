import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';
import en from './locales/en.json';
import ar from './locales/ar.json';
import de from './locales/de.json';
import fr from './locales/fr.json';
import tr from './locales/tr.json';
import es from './locales/es.json';
import ru from './locales/ru.json';
import it from './locales/it.json';
import nl from './locales/nl.json';
import sv from './locales/sv.json';

/**
 * Every language the app speaks.
 *
 * Arabic first because it is the default, not a translation applied
 * afterwards — PRD section 4. English second for the diaspora. The rest are
 * Europe, where a large part of that diaspora actually lives.
 *
 * ─── Why these and not, say, Amharic or Urdu ─────────────────────────────
 *
 * Script, mostly. Every language here is written in Latin or Cyrillic, and
 * the Inter faces already bundled cover both. Adding Amharic would mean
 * shipping a Ge'ez font or showing tofu boxes (□□□) to exactly the people it
 * was added for; adding Urdu or Farsi would add a second right-to-left
 * language, and RTL is the single most expensive thing to get wrong in a
 * layout. Neither is a refusal — both are a cost to pay deliberately rather
 * than discover after release.
 */
export const SUPPORTED_LANGUAGES = [
  'ar',
  'en',
  'de',
  'fr',
  'tr',
  'es',
  'ru',
  'it',
  'nl',
  'sv',
] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/**
 * The languages that lay out right to left.
 *
 * A set, not `language.startsWith('ar')`, which is what this was. That test
 * is correct today and silently wrong the moment somebody adds Urdu, Farsi,
 * Pashto or Hebrew — every row, icon and chevron in the app would render
 * backwards, and nothing would fail. Naming the set makes adding one of those
 * a decision somebody has to make here, in the open.
 */
const RTL_LANGUAGES = new Set<Language>(['ar']);

export function isRTLLanguage(code: string | undefined): boolean {
  if (!code) return false;
  // Match on the bare subtag, so 'ar-YE' and 'ar' behave the same.
  const base = code.toLowerCase().split('-')[0];
  return RTL_LANGUAGES.has(base as Language);
}

/** Narrow an arbitrary tag to a language we actually ship. */
export function toSupportedLanguage(code: string | undefined): Language | undefined {
  if (!code) return undefined;
  const base = code.toLowerCase().split('-')[0] as Language;
  return SUPPORTED_LANGUAGES.includes(base) ? base : undefined;
}

/**
 * What the phone is set to.
 *
 * A handset in Sana'a or the Gulf gets Arabic; one in Berlin gets German; one
 * in the USA gets English. This runs on every launch for a customer who has
 * never opened Settings, which is almost all of them — so it is the language
 * most people will ever see, and the stored choice below only overrides it
 * for somebody who disagreed.
 *
 * The bare subtag is what we match on, not the whole tag. `languageCode` is
 * documented as the bare ISO 639 code, but a tag like 'de-AT' arriving here
 * would have fallen through to English for a German speaker, and in a market
 * that is Arabic-first that is a bad way round to be wrong.
 */
export function detectLanguage(): Language {
  const locale = getLocales()[0];
  const code = locale?.languageCode ?? locale?.languageTag ?? '';
  return toSupportedLanguage(code) ?? 'en';
}

/**
 * stored is the language the customer CHOSE, or undefined to follow the phone.
 *
 * Undefined is the normal case and the one that must keep working: the app
 * detects the device language, so somebody who installs it in Germany gets
 * German without touching anything.
 */
export function initI18n(stored?: Language) {
  if (i18n.isInitialized) return i18n;

  void i18n.use(initReactI18next).init({
    resources: {
      ar: { translation: ar },
      en: { translation: en },
      de: { translation: de },
      fr: { translation: fr },
      tr: { translation: tr },
      es: { translation: es },
      ru: { translation: ru },
      it: { translation: it },
      nl: { translation: nl },
      sv: { translation: sv },
    },
    lng: stored ?? detectLanguage(),

    // English, not Arabic. A missing key should fall back to the language the
    // most people can read something in rather than to the one that is also
    // the hardest to spot a gap in — an English string inside an Arabic screen
    // is obvious, and the CI parity test is what stops it reaching a release
    // either way.
    fallbackLng: 'en',

    interpolation: { escapeValue: false },
    // React Native has no Intl plural rules on older Android builds.
    compatibilityJSON: 'v4',
  });

  return i18n;
}

export { i18n };
