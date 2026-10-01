import { I18nManager } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * True when the active language reads right-to-left.
 *
 * Reads from i18next rather than I18nManager alone so the UI flips immediately
 * on language change; I18nManager.isRTL only updates after an app restart.
 */
export function useIsRTL(): boolean {
  const { i18n } = useTranslation();
  return i18n.language?.startsWith('ar') ?? I18nManager.isRTL;
}
