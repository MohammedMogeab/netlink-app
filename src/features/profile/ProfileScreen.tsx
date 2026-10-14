import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import Constants from 'expo-constants';
import { colors, radius, spacing } from '../../theme';
import { Button, Card, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useSession } from '../../shared/store/session';
import { useLogout } from '../../shared/data';
import { SUPPORTED_LANGUAGES, type Language } from '../../shared/i18n';
import { LANGUAGE_NAMES } from '../../shared/i18n/languageNames';
import { LanguageSheet } from '../../shared/i18n/LanguageSheet';

interface MenuItem {
  icon: keyof typeof Ionicons.glyphMap;
  labelKey: string;
  onPress?: () => void;
  value?: string;
}

export function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const user = useSession((s) => s.user);
  // Revokes the token server-side and clears the cache, not just local state —
  // otherwise the next user on this device would inherit the previous one's
  // cached balance and history.
  const logout = useLogout();

  /**
   * Opens the picker. It used to flip between Arabic and English:
   *
   *     const next = i18n.language.startsWith('ar') ? 'en' : 'ar';
   *
   * which works for two languages and is unusable for ten — a German speaker
   * could tap that row for ever and never reach German. LanguageSheet owns
   * the choosing and the saving now.
   */
  const [languageOpen, setLanguageOpen] = useState(false);

  const current = (SUPPORTED_LANGUAGES.find((l) => i18n.language?.startsWith(l)) ??
    'en') as Language;

  const account: MenuItem[] = [
    { icon: 'person-outline', labelKey: 'profile.myAccount', onPress: () => navigation.navigate('EditProfile') },
    { icon: 'phone-portrait-outline', labelKey: 'profile.myDevices', onPress: () => navigation.navigate('MyDevices') },
    { icon: 'receipt-outline', labelKey: 'activity.transactions', onPress: () => navigation.navigate('Transactions') },
  ];

  const preferences: MenuItem[] = [
    { icon: 'settings-outline', labelKey: 'settings.title', onPress: () => navigation.navigate('Settings') },
    {
      icon: 'language-outline',
      labelKey: 'profile.language',
      value: LANGUAGE_NAMES[current],
      onPress: () => setLanguageOpen(true),
    },
    { icon: 'notifications-outline', labelKey: 'profile.notifications', onPress: () => navigation.navigate('Notifications') },
  ];

  const about: MenuItem[] = [
    { icon: 'help-circle-outline', labelKey: 'profile.helpSupport', onPress: () => navigation.navigate('Support') },
    { icon: 'shield-outline', labelKey: 'profile.privacyPolicy', onPress: () => navigation.navigate('Legal', { doc: 'privacy' }) },
    { icon: 'document-text-outline', labelKey: 'profile.termsOfService', onPress: () => navigation.navigate('Legal', { doc: 'terms' }) },
    {
      icon: 'information-circle-outline',
      labelKey: 'profile.about',
      value: `v${Constants.expoConfig?.version ?? '1.0.0'}`,
    },
  ];

  const initials = user?.fullName
    .split(' ')
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('');

  return (
    <Screen scroll tabBarInset edges={['top']}>
      <ScreenHeader title={t('profile.title')} showBack={false} />

      <Card style={styles.header} onPress={() => navigation.navigate('EditProfile')}>
        <View style={[styles.headerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={styles.avatar}>
            <Text variant="h2">{initials}</Text>
          </View>
          <View style={styles.headerText}>
            <Text variant="h3" numberOfLines={1}>
              {user?.fullName}
            </Text>
            <Text variant="caption" color="secondary" numberOfLines={1}>
              {user?.email ?? user?.phone}
            </Text>
            {user?.businessName ? (
              <Text variant="micro" color="brand" numberOfLines={1}>
                {user.businessName}
              </Text>
            ) : null}
          </View>
          <Ionicons name="create-outline" size={20} color={colors.text.tertiary} />
        </View>
      </Card>

      <MenuSection items={account} />
      <MenuSection items={preferences} />
      <MenuSection items={about} />

      <Button
        label={t('profile.signOut')}
        variant="secondary"
        icon={<Ionicons name="log-out-outline" size={20} color={colors.status.danger} />}
        onPress={() => logout.mutate()}
        loading={logout.isPending}
        style={styles.signOut}
      />
      <LanguageSheet visible={languageOpen} onClose={() => setLanguageOpen(false)} />
    </Screen>
  );
}

function MenuSection({ items }: { items: MenuItem[] }) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();

  return (
    <Card style={styles.section} padded={false}>
      {items.map((item, index) => (
        <View key={item.labelKey}>
          {index > 0 ? <View style={styles.separator} /> : null}
          <Card onPress={item.onPress} padded={false} style={styles.itemCard}>
            <View style={[styles.item, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Ionicons name={item.icon} size={20} color={colors.text.secondary} />
              <Text variant="body" style={styles.flex}>
                {t(item.labelKey)}
              </Text>
              {item.value ? (
                <Text variant="caption" color="tertiary">
                  {item.value}
                </Text>
              ) : null}
              <Ionicons
                name={isRTL ? 'chevron-back' : 'chevron-forward'}
                size={18}
                color={colors.text.tertiary}
              />
            </View>
          </Card>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { marginTop: spacing.md },
  headerRow: { alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    borderWidth: 2,
    borderColor: colors.brand.flame,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 2 },
  section: { marginTop: spacing.md, overflow: 'hidden' },
  itemCard: { borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent' },
  item: { alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  separator: { height: 1, backgroundColor: colors.border.subtle, marginHorizontal: spacing.md },
  signOut: { marginTop: spacing.xl },
});
