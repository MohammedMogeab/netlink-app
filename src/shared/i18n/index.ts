import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';
import en from './locales/en.json';
import ar from './locales/ar.json';

export const SUPPORTED_LANGUAGES = ['ar', 'en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/**
 * What the phone is set to.
 *
 * A handset in Sana'a or the Gulf gets Arabic; one in the USA gets English.
 * This runs on every launch for a customer who has never opened Settings,
 * which is almost all of them — so it is the language most people will ever
 * see, and the stored choice below only overrides it for somebody who
 * disagreed.
 *
 * startsWith, not equality. languageCode is documented as the bare ISO 639
 * code, but a tag like 'ar-YE' arriving here would fall through to English
 * for an Arabic speaker, and that is a bad way round to be wrong in a market
 * that is Arabic-first.
 */
export function detectLanguage(): Language {
  const locale = getLocales()[0];
  const code = locale?.languageCode ?? locale?.languageTag ?? '';
  return code.toLowerCase().startsWith('ar') ? 'ar' : 'en';
}

/**
 * stored is the language the customer CHOSE, or undefined to follow the phone.
 *
 * Undefined is the normal case and the one that must keep working: the app
 * detects the device language, so somebody who installs it in the USA gets
 * English without touching anything.
 */
export function initI18n(stored?: Language) {
  if (i18n.isInitialized) return i18n;

  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      ar: { translation: ar },
    },
    lng: stored ?? detectLanguage(),
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    // React Native has no Intl plural rules on older Android builds.
    compatibilityJSON: 'v4',
  });

  return i18n;
}

export { i18n };
