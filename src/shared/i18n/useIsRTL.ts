import { I18nManager } from 'react-native';
import { useTranslation } from 'react-i18next';
import { isRTLLanguage } from './index';

/**
 * True when the active language reads right-to-left.
 *
 * Reads from i18next rather than I18nManager alone so the UI flips immediately
 * on language change; I18nManager.isRTL only updates after an app restart.
 *
 * ─── Why this is not `startsWith('ar')` any more ─────────────────────────
 *
 * It was, and that was correct for exactly as long as Arabic was the only
 * right-to-left language. The app now ships ten, and the day somebody adds
 * Urdu, Farsi, Pashto or Hebrew, this would have returned false for them —
 * so every row, icon and chevron in the app would render backwards, on every
 * screen, with nothing failing and no error anywhere.
 *
 * isRTLLanguage reads the set declared next to SUPPORTED_LANGUAGES, which
 * makes adding an RTL language a decision somebody has to make in the open.
 */
export function useIsRTL(): boolean {
  const { i18n } = useTranslation();
  return i18n.language ? isRTLLanguage(i18n.language) : I18nManager.isRTL;
}
