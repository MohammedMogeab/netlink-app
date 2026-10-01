import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button, Card, IconChip, Screen, ScreenHeader, StatusPill, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { formatDataLabel, formatMoney } from '../../shared/utils/format';
import type { RootStackParamList } from '../../app/navigation/types';

/**
 * Full terms before payment (SRS FR-PKG-04).
 *
 * Sits between Packages and Checkout so nobody pays without seeing what the
 * package actually limits — which matters here because a card expires when any
 * one of data, connection time or validity runs out.
 */
export function PackageDetailScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const { params } = useRoute<RouteProp<RootStackParamList, 'PackageDetail'>>();
  const pkg = params.pkg;

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('packages.details')} />

      <Card style={styles.hero} padded={false}>
        <LinearGradient
          colors={['rgba(255,107,44,0.26)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.heroInner}>
          {pkg.badge ? (
            <StatusPill
              label={t(pkg.badge === 'popular' ? 'packages.badgePopular' : 'packages.badgeBestValue')}
              tone="brand"
            />
          ) : null}

          <Text variant="display" align="center">
            {formatDataLabel(pkg.dataMb).split(' ')[0]}
            <Text variant="h1"> {formatDataLabel(pkg.dataMb).split(' ')[1]}</Text>
          </Text>

          <Text variant="body" color="secondary" align="center">
            {pkg.validityDays === 1
              ? t('packages.validForDay')
              : t('packages.validFor', { days: pkg.validityDays })}
          </Text>

          <Text variant="h2" color="brand" align="center" style={styles.price}>
            {formatMoney(pkg.price)}
          </Text>
        </View>
      </Card>

      <Text variant="h3" style={styles.sectionTitle}>
        {t('packages.whatYouGet')}
      </Text>

      <Card style={styles.specs}>
        <SpecRow
          icon="cloud-download-outline"
          label={t('packages.dataVolume')}
          value={formatDataLabel(pkg.dataMb)}
        />
        <View style={styles.separator} />
        <SpecRow
          icon="calendar-outline"
          label={t('packages.validity')}
          value={
            pkg.validityDays === 1
              ? t('packages.validForDay')
              : t('packages.validFor', { days: pkg.validityDays })
          }
        />
        <View style={styles.separator} />
        <SpecRow icon="cash-outline" label={t('packages.price')} value={formatMoney(pkg.price)} />
      </Card>

      <Card style={styles.coverage}>
        <View style={[styles.coverageRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <IconChip name="earth" tone="success" size={40} />
          <Text variant="caption" color="secondary" style={styles.flex}>
            {t('packages.coverage')}
          </Text>
        </View>
      </Card>

      <Button
        label={t('packages.buyNow')}
        onPress={() => navigation.navigate('Checkout', { pkg })}
        style={styles.buy}
      />
    </Screen>
  );
}

function SpecRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  const isRTL = useIsRTL();
  return (
    <View style={[styles.specRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <Ionicons name={icon} size={20} color={colors.text.tertiary} />
      <Text variant="caption" color="secondary" style={styles.flex}>
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { marginTop: spacing.md, overflow: 'hidden' },
  heroInner: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xxl },
  price: { marginTop: spacing.xs },
  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.sm },
  specs: { gap: spacing.xs },
  specRow: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxs },
  separator: { height: 1, backgroundColor: colors.border.subtle },
  coverage: { marginTop: spacing.sm, borderRadius: radius.lg },
  coverageRow: { alignItems: 'center', gap: spacing.sm },
  buy: { marginTop: spacing.xl },
});
