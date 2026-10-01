import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Card, EmptyState, IconChip, Screen, ScreenHeader, StatusPill, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useDistributions } from '../../shared/data';
import { formatDate, formatMoney, formatTime } from '../../shared/utils/format';
import type { Distribution } from '../../types';

type Period = 'today' | 'week' | 'month' | 'all';

const WINDOW_MS: Record<Period, number> = {
  today: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
  all: Number.POSITIVE_INFINITY,
};

/**
 * Every voucher sent, with the margin on each (SRS FR-SUP-02).
 *
 * Margin is shown per row because it is the number a reseller actually cares
 * about — revenue alone tells them nothing about what they earned.
 */
export function SalesHistoryScreen() {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const [period, setPeriod] = useState<Period>('all');

  const { data: distributions = [] } = useDistributions();

  const sales = useMemo(() => {
    const cutoff = Date.now() - WINDOW_MS[period];
    return distributions.filter((d) => new Date(d.sentAt).getTime() >= cutoff);
  }, [period, distributions]);

  const totals = useMemo(() => {
    const revenue = sales.reduce((sum, d) => sum + d.retail.amount, 0);
    const cost = sales.reduce((sum, d) => sum + d.cost.amount, 0);
    return { revenue, cost, profit: revenue - cost, count: sales.length };
  }, [sales]);

  const currency = distributions[0]?.retail.currency ?? 'YER';

  return (
    <Screen scroll tabBarInset edges={['top']}>
      <ScreenHeader title={t('supplier.salesHistory')} />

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

      <Card style={styles.totals}>
        <View style={[styles.totalsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Total label={t('supplier.vouchersSold')} value={String(totals.count)} />
          <View style={styles.divider} />
          <Total
            label={t('supplier.revenue')}
            value={formatMoney({ amount: totals.revenue, currency })}
          />
          <View style={styles.divider} />
          <Total
            label={t('supplier.netProfit')}
            value={formatMoney({ amount: totals.profit, currency })}
            tone="success"
          />
        </View>
      </Card>

      {sales.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title={t('supplier.noSales')}
          message={t('supplier.noSalesBody')}
        />
      ) : (
        <View style={styles.list}>
          {sales.map((sale) => (
            <SaleRow key={sale.id} sale={sale} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function Total({
  label,
  value,
  tone = 'primary',
}: {
  label: string;
  value: string;
  tone?: 'primary' | 'success';
}) {
  return (
    <View style={styles.total}>
      <Text variant="h3" color={tone}>
        {value}
      </Text>
      <Text variant="micro" color="tertiary" align="center">
        {label}
      </Text>
    </View>
  );
}

function SaleRow({ sale }: { sale: Distribution }) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const margin = sale.retail.amount - sale.cost.amount;

  return (
    <Card>
      <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <IconChip
          name={sale.channel === 'whatsapp' ? 'logo-whatsapp' : 'chatbubble'}
          tone={sale.channel === 'whatsapp' ? 'success' : 'info'}
          solid
        />

        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {sale.recipientName ?? sale.recipientPhone}
          </Text>
          <Text variant="micro" color="tertiary">
            {sale.packageName} · {formatDate(sale.sentAt)} {formatTime(sale.sentAt)}
          </Text>
          <Text variant="micro" color="tertiary">
            {t('supplier.cost')} {formatMoney(sale.cost)} · {t('supplier.retail')}{' '}
            {formatMoney(sale.retail)}
          </Text>
        </View>

        <View style={styles.trailing}>
          <Text variant="bodyStrong" color="success">
            +{formatMoney({ amount: margin, currency: sale.retail.currency })}
          </Text>
          <StatusPill
            label={sale.redeemed ? t('supplier.redeemed') : t('supplier.sent')}
            tone={sale.redeemed ? 'success' : 'neutral'}
            icon={sale.redeemed ? 'checkmark-circle' : 'paper-plane'}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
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
  totals: { marginBottom: spacing.md },
  totalsRow: { alignItems: 'center' },
  total: { flex: 1, alignItems: 'center', gap: 2 },
  divider: { width: 1, height: 36, backgroundColor: colors.border.subtle },
  list: { gap: spacing.xs },
  row: { alignItems: 'center', gap: spacing.sm },
  text: { flex: 1, gap: 2 },
  trailing: { alignItems: 'flex-end', gap: spacing.xxs },
});
