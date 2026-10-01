import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, spacing } from '../../theme';
import { Card, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { formatDate } from '../../shared/utils/format';
import type { RootStackParamList } from '../../app/navigation/types';

/**
 * Terms and privacy (SRS NFR-PRIV-02), one screen driven by a param.
 *
 * Body copy is placeholder: the real wording has to come from legal, and the
 * privacy policy in particular must describe the supplier contact feature
 * accurately or the store review will reject it.
 */
export function LegalScreen() {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Legal'>>();

  const isPrivacy = params.doc === 'privacy';
  const title = isPrivacy ? t('profile.privacyPolicy') : t('profile.termsOfService');

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={title} />

      <Card style={styles.notice}>
        <View style={[styles.noticeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="construct-outline" size={20} color={colors.status.warning} />
          <Text variant="caption" color="secondary" style={styles.flex}>
            {t('legal.draftNotice')}
          </Text>
        </View>
      </Card>

      <Text variant="micro" color="tertiary" style={styles.updated}>
        {t('legal.updated', { date: formatDate(new Date().toISOString()) })}
      </Text>

      <View style={styles.body}>
        {(isPrivacy ? PRIVACY_SECTIONS : TERMS_SECTIONS).map((section) => (
          <View key={section.heading} style={styles.section}>
            <Text variant="h3">{section.heading}</Text>
            <Text variant="caption" color="secondary">
              {section.body}
            </Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const PRIVACY_SECTIONS = [
  {
    heading: 'What we collect',
    body: 'Your name, phone number and optional email. We record which packages you buy and how much data you use, because both are needed to run your account.',
  },
  {
    heading: 'Contacts',
    body: 'Only suppliers can grant contact access, and only names and phone numbers are read. Matching happens on your device. You can revoke access and delete synced contacts at any time.',
  },
  {
    heading: 'Payments',
    body: 'Payments are handled by your chosen provider. NetLink never stores card numbers or wallet PINs.',
  },
  {
    heading: 'Your rights',
    body: 'You can edit your details or delete your account from within the app. Deleting removes your account, packages and history permanently.',
  },
];

const TERMS_SECTIONS = [
  {
    heading: 'Your account',
    body: 'Your phone number identifies your account. Keep your password and access code private — anyone with them can use your balance.',
  },
  {
    heading: 'Packages and validity',
    body: 'A package expires when its data runs out, its connection time is used, or its validity period ends — whichever comes first. Validity starts at first successful connection, not at purchase.',
  },
  {
    heading: 'One connection at a time',
    body: 'Your code authenticates one device at a time. Signing in elsewhere ends the previous session.',
  },
  {
    heading: 'Refunds',
    body: 'Unused packages may be refunded at our discretion. Data already consumed is not refundable.',
  },
];

const styles = StyleSheet.create({
  flex: { flex: 1 },
  notice: { marginTop: spacing.md, backgroundColor: colors.tint.warning },
  noticeRow: { alignItems: 'center', gap: spacing.sm },
  updated: { marginTop: spacing.md, marginStart: spacing.xxs },
  body: { gap: spacing.lg, marginTop: spacing.lg },
  section: { gap: spacing.xs },
});
