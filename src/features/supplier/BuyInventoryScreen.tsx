import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button, Card, IconChip, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useBuyInventory, usePackages, useWallet } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { formatDataLabel, formatMoney } from '../../shared/utils/format';

export function BuyInventoryScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const { data: packages = [] } = usePackages();
  const { data: wallet } = useWallet();
  const buy = useBuyInventory();
  const messageFor = useErrorMessage();

  const walletBalance = wallet?.balance ?? { amount: 0, currency: 'YER' as const };

  const setQty = (id: string, delta: number) =>
    setQuantities((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] ?? 0) + delta) }));

  const totalCost = packages.reduce(
    (sum, p) => sum + (quantities[p.id] ?? 0) * (p.wholesalePrice?.amount ?? 0),
    0,
  );
  const totalRetail = packages.reduce(
    (sum, p) => sum + (quantities[p.id] ?? 0) * p.price.amount,
    0,
  );
  const profit = totalRetail - totalCost;
  const insufficient = totalCost > walletBalance.amount;

  /**
   * One request per package. Sequential rather than parallel so that a wallet
   * with only enough for part of the basket fails on a later line instead of
   * racing several debits against the same balance.
   */
  const purchase = async () => {
    const lines = packages
      .map((p) => ({ packageId: p.id, quantity: quantities[p.id] ?? 0 }))
      .filter((line) => line.quantity > 0);

    for (const line of lines) {
      await buy.mutateAsync(line);
    }
    navigation.goBack();
  };

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader
        title={t('supplier.buyInventory')}
        subtitle={`${t('supplier.walletBalance')}: ${formatMoney(walletBalance)}`}
      />

      <View style={styles.list}>
        {packages.map((pkg) => {
          const qty = quantities[pkg.id] ?? 0;
          return (
            <Card key={pkg.id}>
              <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <IconChip name="cube" tone="brand" solid />
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{formatDataLabel(pkg.dataMb)}</Text>
                  <Text variant="micro" color="tertiary">
                    {t('supplier.cost')} {formatMoney(pkg.wholesalePrice ?? pkg.price)} ·{' '}
                    {t('supplier.retail')} {formatMoney(pkg.price)}
                  </Text>
                </View>

                <View style={[styles.stepper, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Pressable
                    onPress={() => setQty(pkg.id, -1)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Decrease"
                    style={styles.stepButton}
                  >
                    <Ionicons name="remove" size={18} color={colors.text.primary} />
                  </Pressable>
                  <Text variant="bodyStrong" style={styles.qty}>
                    {qty}
                  </Text>
                  <Pressable
                    onPress={() => setQty(pkg.id, 1)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Increase"
                    style={styles.stepButton}
                  >
                    <Ionicons name="add" size={18} color={colors.text.primary} />
                  </Pressable>
                </View>
              </View>
            </Card>
          );
        })}
      </View>

      <Card style={styles.summary}>
        <SummaryRow label={t('supplier.cost')} value={formatMoney({ amount: totalCost, currency: 'YER' })} />
        <SummaryRow label={t('supplier.retail')} value={formatMoney({ amount: totalRetail, currency: 'YER' })} />
        <View style={styles.separator} />
        <SummaryRow
          label={t('supplier.profit')}
          value={formatMoney({ amount: profit, currency: 'YER' })}
          highlight
        />
      </Card>

      {insufficient || buy.error ? (
        <View style={styles.warning}>
          <Ionicons name="alert-circle" size={18} color={colors.status.danger} />
          <Text variant="caption" color="danger" style={styles.flex}>
            {buy.error ? messageFor(buy.error) : t('supplier.insufficientBalance')}
          </Text>
        </View>
      ) : null}

      <Button
        label={t('packages.buyNow')}
        onPress={() => void purchase()}
        loading={buy.isPending}
        disabled={totalCost === 0 || insufficient}
        style={styles.buy}
      />
    </Screen>
  );
}

function SummaryRow({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
      <Text variant={highlight ? 'h3' : 'bodyStrong'} color={highlight ? 'success' : 'primary'}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.xs, marginTop: spacing.md },
  row: { alignItems: 'center', gap: spacing.sm },
  stepper: {
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.bg.raised,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
  },
  stepButton: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qty: { minWidth: 24, textAlign: 'center' },
  summary: { marginTop: spacing.lg, gap: spacing.xs },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  separator: { height: 1, backgroundColor: colors.border.subtle, marginVertical: spacing.xxs },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.tint.danger,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.md,
  },
  buy: { marginTop: spacing.lg },
});
