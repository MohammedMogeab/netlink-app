import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { BottomSheet, Text } from '../ui';
import { useSettings } from '../store/settings';
import { SUPPORTED_LANGUAGES, isRTLLanguage, type Language } from './index';
import { LANGUAGE_NAMES, LANGUAGE_NAMES_EN } from './languageNames';

/**
 * Choosing one of the ten languages the app speaks.
 *
 * ─── What this replaces ──────────────────────────────────────────────────
 *
 * A two-way toggle:
 *
 *     const next = i18n.language.startsWith('ar') ? 'en' : 'ar';
 *
 * Correct for exactly two languages. With ten it is not a smaller version of
 * the right thing — it is unusable: a German speaker tapping the row gets
 * Arabic, taps again and gets English, and can never reach German no matter
 * how many times they tap. The app would ship ten languages that eight
 * groups of people could not select.
 *
 * ─── Why a sheet and not a screen ────────────────────────────────────────
 *
 * It needs to be openable from the auth screens as well as from Profile.
 * Somebody who cannot read Arabic must be able to change the language
 * *before* signing in — today they cannot, which is the wrong way round: the
 * people who most need the setting are the ones locked out of it.
 */
export function LanguageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();

  /**
   * Saved as well as applied.
   *
   * Without the save this lasts until the app is closed: initI18n detects the
   * device language on every launch, so a customer who chose Swedish on an
   * Arabic phone would be overruled every single time they opened the app.
   */
  const setPref = useSettings((s) => s.set);

  const current = (SUPPORTED_LANGUAGES.find((l) => i18n.language?.startsWith(l)) ??
    'en') as Language;

  const choose = (lang: Language) => {
    void i18n.changeLanguage(lang);
    setPref('language', lang);
    onClose();
  };

  return (
    <BottomSheet visible={visible} title={t('profile.language')} onClose={onClose}>
      <View style={styles.list}>
        {SUPPORTED_LANGUAGES.map((lang) => {
          const selected = lang === current;
          // Each row lays itself out in ITS OWN direction, not the app's. The
          // Arabic row reads right-to-left even while the app is in English,
          // because that is how the name is written and a mirrored endonym
          // looks broken to the person looking for it.
          const rowRTL = isRTLLanguage(lang);

          return (
            <Pressable
              key={lang}
              onPress={() => choose(lang)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={LANGUAGE_NAMES_EN[lang]}
              style={[styles.row, selected && styles.rowSelected]}
            >
              <View style={[styles.rowInner, { flexDirection: rowRTL ? 'row-reverse' : 'row' }]}>
                <View style={styles.flex}>
                  <Text variant="body" align={rowRTL ? 'right' : 'left'}>
                    {LANGUAGE_NAMES[lang]}
                  </Text>
                  {/* The English name underneath, because somebody who cannot
                      read Cyrillic cannot tell one Cyrillic row from another. */}
                  {lang !== 'en' ? (
                    <Text variant="micro" color="tertiary" align={rowRTL ? 'right' : 'left'}>
                      {LANGUAGE_NAMES_EN[lang]}
                    </Text>
                  ) : null}
                </View>

                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={22}
                  color={selected ? colors.brand.flame : colors.text.tertiary}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.xs },
  row: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: spacing.sm,
  },
  rowSelected: { borderColor: colors.brand.flame },
  rowInner: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
});
