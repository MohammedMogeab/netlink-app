import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';
import en from './locales/en.json';
import ar from './locales/ar.json';

export const SUPPORTED_LANGUAGES = ['ar', 'en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

function detectLanguage(): Language {
  const deviceCode = getLocales()[0]?.languageCode;
  return deviceCode === 'ar' ? 'ar' : 'en';
}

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
