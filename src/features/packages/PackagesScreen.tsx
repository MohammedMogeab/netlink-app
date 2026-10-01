import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Card, EmptyState, IconChip, Screen, ScreenHeader, Skeleton, StatusPill, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { usePackages } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { formatDataLabel, formatMoney } from '../../shared/utils/format';
import type { Package, PackageIconType } from '../../types';

const ICON: Record<PackageIconType, keyof typeof Ionicons.glyphMap> = {
  basic: 'wifi',
  fast: 'flash',
  power: 'rocket',
  mega: 'server',
};

const TONE: Record<PackageIconType, 'brand' | 'info' | 'danger' | 'success'> = {
  basic: 'brand',
  fast: 'info',
  power: 'danger',
  mega: 'success',
};

type Tab = 'all' | 'popular';

export function PackagesScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const [tab, setTab] = useState<Tab>('all');

  const query = usePackages();
  const messageFor = useErrorMessage();

  const all = query.data ?? [];
  const packages = tab === 'popular' ? all.filter((p) => p.badge != null) : all;

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('packages.title')} />

      <View style={[styles.tabs, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {(['all', 'popular'] as const).map((key) => (
          <Pressable
            key={key}
            onPress={() => setTab(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            style={styles.tabButton}
          >
            {tab === key ? (
              <LinearGradient
                colors={[...colors.brand.gradientSoft]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <Text variant="captionStrong" color={tab === key ? 'onBrand' : 'secondary'}>
              {t(key === 'all' ? 'packages.dataPackages' : 'packages.popular')}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.list}>
        {query.isPending ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} height={88} borderRadius={radius.lg} />)
        ) : query.isError ? (
          <Card>
            <EmptyState
              icon="cloud-offline-outline"
              title={t('errors.generic')}
              message={messageFor(query.error) ?? ''}
              actionLabel={t('common.retry')}
              onAction={() => void query.refetch()}
            />
          </Card>
        ) : (
          packages.map((pkg) => (
            <PackageRow
              key={pkg.id}
              pkg={pkg}
              onPress={() => navigation.navigate('PackageDetail', { pkg })}
            />
          ))
        )}
      </View>

      <Card
        style={styles.promo}
        padded={false}
        onPress={() => navigation.navigate('CustomPackage')}
        accessibilityLabel={t('packages.customEntry')}
      >
        <LinearGradient
          colors={['rgba(255,107,44,0.35)', 'rgba(240,64,14,0.15)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.promoInner, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={styles.promoText}>
            <Text variant="h3">{t('packages.customEntry')}</Text>
            <Text variant="caption" color="secondary">
              {t('packages.customEntrySub')}
            </Text>
          </View>
          <Ionicons name="options" size={40} color={colors.brand.gold} />
        </View>
      </Card>
    </Screen>
  );
}

function PackageRow({ pkg, onPress }: { pkg: Package; onPress: () => void }) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const data = formatDataLabel(pkg.dataMb);

  return (
    <Card onPress={onPress} accessibilityLabel={`${data} ${formatMoney(pkg.price)}`}>
      <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <IconChip name={ICON[pkg.iconType]} tone={TONE[pkg.iconType]} solid />

        <View style={styles.rowText}>
          <View style={[styles.titleRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Text variant="bodyStrong">{data}</Text>
            {pkg.badge ? (
              <StatusPill
                label={t(pkg.badge === 'popular' ? 'packages.badgePopular' : 'packages.badgeBestValue')}
                tone="brand"
              />
            ) : null}
          </View>
          <Text variant="micro" color="tertiary">
            {pkg.validityDays === 1
              ? t('packages.validForDay')
              : t('packages.validFor', { days: pkg.validityDays })}
          </Text>
        </View>

        <View style={[styles.priceRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Text variant="bodyStrong">{formatMoney(pkg.price)}</Text>
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={18}
            color={colors.text.tertiary}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  tabs: {
    gap: spacing.xs,
    backgroundColor: colors.bg.surface,
    borderRadius: radius.pill,
    padding: spacing.xxs,
    marginVertical: spacing.md,
  },
  tabButton: {
    flex: 1,
    height: 40,
    borderRadius: radius.pill,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { gap: spacing.xs },
  row: { alignItems: 'center', gap: spacing.sm },
  rowText: { flex: 1, gap: 2 },
  titleRow: { alignItems: 'center', gap: spacing.xs },
  priceRow: { alignItems: 'center', gap: spacing.xxs },
  promo: { marginTop: spacing.lg, overflow: 'hidden' },
  promoInner: { alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  promoText: { flex: 1, gap: 2 },
});
