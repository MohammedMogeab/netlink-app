import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Card, Logo, Screen, Text } from '../../shared/ui';
import { useSession } from '../../shared/store/session';
import type { Role } from '../../types';

interface Option {
  role: Role;
  icon: keyof typeof Ionicons.glyphMap;
  titleKey: string;
  descKey: string;
}

/**
 * ─── What choosing "Business" actually does ──────────────────────────────
 *
 * Nothing, as far as the account is concerned. The server clamps every
 * registration to 'customer' and says so in as many words — internal/auth
 * registration: "Registration always creates a customer. Always." An earlier
 * version honoured the caller's choice precisely when they chose "supplier",
 * so anybody could POST {"role":"supplier"} and be handed wholesale prices.
 * It is now an admin action on an existing account, recorded in the audit log.
 *
 * That is the right rule. What was wrong was this screen not saying it: a
 * customer picked Business, got a personal account, saw no supplier screens,
 * and had nothing to tell them why.
 *
 * So the option stays — it is a real signal about who wants to sell, and
 * removing it would throw that away — and the screen is honest about what
 * happens next.
 */
const OPTIONS: Option[] = [
  { role: 'customer', icon: 'person', titleKey: 'personal', descKey: 'personalDesc' },
  { role: 'supplier', icon: 'briefcase', titleKey: 'business', descKey: 'businessDesc' },
];

export function RoleSelectScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const setPendingRole = useSession((s) => s.setPendingRole);

  const choose = (role: Role) => {
    setPendingRole(role);
    navigation.navigate('Auth', { screen: 'SignUp' });
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Logo size={32} />
      </View>

      <View style={styles.body}>
        <Text variant="h1" align="center">
          {t('auth.chooseAccount')}
        </Text>
        <Text variant="caption" color="secondary" align="center" style={styles.subtitle}>
          {t('auth.chooseAccountSubtitle')}
        </Text>

        <View style={styles.options}>
          {OPTIONS.map((opt) => (
            <Card
              key={opt.role}
              onPress={() => choose(opt.role)}
              accessibilityLabel={t(`auth.${opt.titleKey}`)}
              style={styles.option}
            >
              <View style={styles.optionIcon}>
                <Ionicons name={opt.icon} size={26} color={colors.brand.flame} />
              </View>
              <View style={styles.optionText}>
                <Text variant="h3">{t(`auth.${opt.titleKey}`)}</Text>
                <Text variant="caption" color="secondary">
                  {t(`auth.${opt.descKey}`)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.text.tertiary} />
            </Card>
          ))}
        </View>

        {/* Said here rather than discovered later. Picking Business creates a
            personal account; a member of the team turns it into a seller. */}
        <Text variant="micro" color="tertiary" align="center" style={styles.businessNote}>
          {t('auth.businessApproval')}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', paddingVertical: spacing.lg },
  body: { flex: 1, justifyContent: 'center' },
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.xxl },
  options: { gap: spacing.sm },
  businessNote: { marginTop: spacing.lg, paddingHorizontal: spacing.md },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  optionIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { flex: 1, gap: 2 },
});
