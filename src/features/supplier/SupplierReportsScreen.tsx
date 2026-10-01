import { useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button, Card, EmptyState, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useDistributions } from '../../shared/data';
import { formatMoney } from '../../shared/utils/format';

type Period = 'today' | 'week' | 'month' | 'all';

const WINDOW_MS: Record<Period, number> = {
  today: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
  all: Number.POSITIVE_INFINITY,
};

/** Period summary with a per-package breakdown (SRS FR-SUP-03). */
export function SupplierReportsScreen() {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const [period, setPeriod] = useState<Period>('week');

  const { data: distributions = [] } = useDistributions();

  const sales = useMemo(() => {
    const cutoff = Date.now() - WINDOW_MS[period];
    return distributions.filter((d) => new Date(d.sentAt).getTime() >= cutoff);
  }, [period, distributions]);

  const currency = distributions[0]?.retail.currency ?? 'YER';

  const totals = useMemo(() => {
    const revenue = sales.reduce((s, d) => s + d.retail.amount, 0);
    const cost = sales.reduce((s, d) => s + d.cost.amount, 0);
    return { revenue, cost, profit: revenue - cost, count: sales.length };
  }, [sales]);

  /** Which packages actually move — the useful part of a report. */
  const breakdown = useMemo(() => {
    const byPackage = new Map<string, { count: number; profit: number }>();
    for (const d of sales) {
      const row = byPackage.get(d.packageName) ?? { count: 0, profit: 0 };
      row.count += 1;
      row.profit += d.retail.amount - d.cost.amount;
      byPackage.set(d.packageName, row);
    }
    return [...byPackage.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.count - a.count);
  }, [sales]);

  const topCount = breakdown[0]?.count ?? 1;

  const shareReport = () => {
    const lines = [
      t('supplier.reports'),
      `${t('supplier.vouchersSold')}: ${totals.count}`,
      `${t('supplier.revenue')}: ${formatMoney({ amount: totals.revenue, currency })}`,
      `${t('supplier.totalCost')}: ${formatMoney({ amount: totals.cost, currency })}`,
      `${t('supplier.netProfit')}: ${formatMoney({ amount: totals.profit, currency })}`,
    ];
    void Share.share({ message: lines.join('\n') });
  };

  return (
    <Screen scroll tabBarInset edges={['top']}>
      <ScreenHeader title={t('supplier.reports')} />

      <View style={[styles.tabs, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {(['today', 'week', 'month', 'all'] as const).map((key) => {
          const active = period === key;
          return (
            <Pressable
              key={key}
              onPress={() => setPeriod(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={styles.tabButton}
            >
              {active ? (
                <LinearGradient
                  colors={[...colors.brand.gradientSoft]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              ) : null}
              <Text variant="micro" color={active ? 'onBrand' : 'secondary'}>
                {t(`supplier.period${key.charAt(0).toUpperCase()}${key.slice(1)}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {sales.length === 0 ? (
        <EmptyState
          icon="bar-chart-outline"
          title={t('supplier.noSales')}
          message={t('supplier.noSalesBody')}
        />
      ) : (
        <>
          <Card style={styles.profitCard} padded={false}>
            <LinearGradient
              colors={['rgba(34,197,94,0.22)', 'transparent']}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.profitInner}>
              <Text variant="caption" color="secondary">
                {t('supplier.netProfit')}
              </Text>
              <Text variant="display" color="success">
                {formatMoney({ amount: totals.profit, currency })}
              </Text>
            </View>
          </Card>

          <View style={[styles.statRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Stat label={t('supplier.vouchersSold')} value={String(totals.count)} />
            <Stat
              label={t('supplier.revenue')}
              value={formatMoney({ amount: totals.revenue, currency })}
            />
            <Stat
              label={t('supplier.totalCost')}
              value={formatMoney({ amount: totals.cost, currency })}
            />
          </View>

          <Text variant="h3" style={styles.sectionTitle}>
            {t('supplier.inventory')}
          </Text>
          <Card style={styles.breakdown}>
            {breakdown.map((row) => (
              <View key={row.name} style={styles.breakdownRow}>
                <View style={[styles.breakdownTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Text variant="captionStrong" style={styles.flex} numberOfLines={1}>
                    {row.name}
                  </Text>
                  <Text variant="caption" color="secondary">
                    ×{row.count}
                  </Text>
                  <Text variant="captionStrong" color="success">
                    +{formatMoney({ amount: row.profit, currency })}
                  </Text>
                </View>
                {/* Bar is relative to the best seller, so ranking reads instantly. */}
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${(row.count / topCount) * 100}%` }]} />
                </View>
              </View>
            ))}
          </Card>

          <Button
            label={t('activity.shareReceipt')}
            variant="secondary"
            icon={<Ionicons name="share-outline" size={20} color={colors.text.primary} />}
            onPress={shareReport}
            style={styles.share}
          />
        </>
      )}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card style={styles.stat}>
      <Text variant="bodyStrong" numberOfLines={1}>
        {value}
      </Text>
      <Text variant="micro" color="tertiary" numberOfLines={2}>
        {label}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabs: {
    gap: spacing.xxs,
    backgroundColor: colors.bg.surface,
    borderRadius: radius.pill,
    padding: spacing.xxs,
    marginVertical: spacing.md,
  },
  tabButton: {
    flex: 1,
    height: 36,
    borderRadius: radius.pill,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profitCard: { overflow: 'hidden' },
  profitInner: { alignItems: 'center', gap: spacing.xxs, paddingVertical: spacing.xl },
  statRow: { gap: spacing.xs, marginTop: spacing.sm },
  stat: { flex: 1, gap: 2, alignItems: 'flex-start' },
  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.sm },
  breakdown: { gap: spacing.md },
  breakdownRow: { gap: spacing.xs },
  breakdownTop: { alignItems: 'center', gap: spacing.xs },
  barTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.elevated,
    overflow: 'hidden',
  },
  barFill: { height: 6, borderRadius: radius.pill, backgroundColor: colors.brand.flame },
  share: { marginTop: spacing.xl },
});
