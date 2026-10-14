import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, spacing } from '../../theme';
import { Screen, ScreenHeader } from '../../shared/ui';
import { CodeList } from './CodeList';

/**
 * Every code this account holds.
 *
 * ─── Why this screen still exists alongside the Activity tab ─────────────
 *
 * The same list is on Activity, one tap from anywhere. This screen is what
 * the كودي screen links to, and that path matters: a customer who is already
 * looking at one code and wants the others should not be thrown into a
 * different tab to find them. Both render CodeList, so there is one list and
 * two ways in.
 */
export function MyCodesScreen() {
  const { t } = useTranslation();

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('voucher.myCodes')} right={<AddCodeButton />} />
      <CodeList />
    </Screen>
  );
}

/**
 * The ⊕ that opens "add a code".
 *
 * ─── Why it is in the header and not at the bottom ───────────────────────
 *
 * It was a full-width button under the list. That put the one action a
 * voucher customer came to perform below every code they already hold — so
 * the more codes you had, the further you scrolled to add another, and on a
 * first run it sat under an empty state offering to sell you a package.
 *
 * The header is where every app puts "add", and it is the one place that does
 * not move as the list grows.
 */
export function AddCodeButton() {
  const { t } = useTranslation();
  const navigation = useNavigation();

  return (
    <Pressable
      onPress={() => navigation.navigate('AddCode')}
      accessibilityRole="button"
      accessibilityLabel={t('voucher.addCode')}
      // Generous, because the glyph is small and it sits near the screen edge
      // where thumbs are least accurate.
      hitSlop={12}
      style={styles.add}
    >
      <Ionicons name="add" size={22} color={colors.text.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  add: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg.surface,
    marginStart: spacing.xs,
  },
});
