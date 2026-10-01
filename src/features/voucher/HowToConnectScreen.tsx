import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Card, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';

const STEPS = [
  { key: 'step1', icon: 'settings-outline' },
  { key: 'step2', icon: 'wifi' },
  { key: 'step3', icon: 'globe-outline' },
  { key: 'step4', icon: 'key' },
] as const;

export function HowToConnectScreen() {
  const { t } = useTranslation();
  const isRTL = useIsRTL();

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('voucher.howToConnect')} />

      <View style={styles.list}>
        {STEPS.map((step, index) => (
          <Card key={step.key}>
            <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={styles.number}>
                <Text variant="bodyStrong" color="brand">
                  {index + 1}
                </Text>
              </View>
              <Text variant="body" style={styles.flex}>
                {t(`voucher.${step.key}`)}
              </Text>
              <Ionicons name={step.icon} size={22} color={colors.text.tertiary} />
            </View>
          </Card>
        ))}
      </View>

      <Card style={styles.note}>
        <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="earth" size={20} color={colors.status.success} />
          <Text variant="caption" color="secondary" style={styles.flex}>
            {t('packages.coverage')}
          </Text>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.xs, marginTop: spacing.md },
  row: { alignItems: 'center', gap: spacing.sm },
  number: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { marginTop: spacing.lg, backgroundColor: colors.tint.success },
});
