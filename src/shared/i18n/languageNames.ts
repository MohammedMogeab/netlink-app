import type { Language } from './index';

/**
 * Each language written in itself, never translated.
 *
 * ─── Why these are not in the translation files ──────────────────────────
 *
 * Because a language list is the one screen that must be readable by somebody
 * who cannot read the current language. That is the whole reason they are
 * there: they are lost.
 *
 * If this list were translated, a Turkish speaker whose phone opened in
 * Arabic would be looking for "Türkçe" and reading "التركية" — a word in a
 * script they may not know, for a language they are trying to escape to. The
 * endonym is the only label that works regardless of what the app is
 * currently set to.
 *
 * This is also why there are no flags. Flags are countries, not languages:
 * German is spoken in Austria and Switzerland, Spanish across two continents,
 * and picking one flag per language quietly tells most of its speakers that
 * the app was not built for them.
 */
export const LANGUAGE_NAMES: Record<Language, string> = {
  ar: 'العربية',
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  tr: 'Türkçe',
  es: 'Español',
  ru: 'Русский',
  it: 'Italiano',
  nl: 'Nederlands',
  sv: 'Svenska',
};

/**
 * The English name too, shown underneath in small text.
 *
 * Not redundant. Somebody who does not read Cyrillic cannot tell "Русский"
 * from any other Cyrillic word, so without this a list of ten endonyms has
 * rows that some users genuinely cannot distinguish. The pair is readable to
 * everybody: one of the two lines will mean something to you.
 */
export const LANGUAGE_NAMES_EN: Record<Language, string> = {
  ar: 'Arabic',
  en: 'English',
  de: 'German',
  fr: 'French',
  tr: 'Turkish',
  es: 'Spanish',
  ru: 'Russian',
  it: 'Italian',
  nl: 'Dutch',
  sv: 'Swedish',
};
