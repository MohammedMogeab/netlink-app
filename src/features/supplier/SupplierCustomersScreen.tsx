import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { spacing } from '../../theme';
import { Card, EmptyState, Input, Screen, ScreenHeader, StatusPill, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useDistributions } from '../../shared/data';
import { formatDate, formatMoney } from '../../shared/utils/format';

interface CustomerSummary {
  phone: string;
  name?: string;
  purchases: number;
  spent: number;
  currency: 'YER';
  lastPurchase: string;
}

/**
 * Repeat buyers, derived from distributions (SRS FR-SUP-04).
 *
 * Exists so a supplier serving a returning customer can find them in one tap
 * instead of retyping a number they have used a dozen times.
 */
export function SupplierCustomersScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const [query, setQuery] = useState('');

  const { data: distributions = [] } = useDistributions();

  const customers = useMemo(() => {
    const byPhone = new Map<string, CustomerSummary>();

    for (const d of distributions) {
      const existing = byPhone.get(d.recipientPhone);
      if (existing) {
        existing.purchases += 1;
        existing.spent += d.retail.amount;
        if (d.sentAt > existing.lastPurchase) existing.lastPurchase = d.sentAt;
        existing.name = existing.name ?? d.recipientName;
      } else {
        byPhone.set(d.recipientPhone, {
          phone: d.recipientPhone,
          name: d.recipientName,
          purchases: 1,
          spent: d.retail.amount,
          currency: d.retail.currency,
          lastPurchase: d.sentAt,
        });
      }
    }

    return [...byPhone.values()].sort((a, b) => b.purchases - a.purchases);
  }, [distributions]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name?.toLowerCase().includes(q) || c.phone.includes(q),
    );
  }, [customers, query]);

  if (customers.length === 0) {
    return (
      <Screen scroll tabBarInset edges={['top']}>
        <ScreenHeader title={t('supplier.customers')} />
        <EmptyState
          icon="people-outline"
          title={t('supplier.noCustomers')}
          message={t('supplier.noCustomersBody')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll tabBarInset edges={['top']}>
      <ScreenHeader title={t('supplier.customers')} />

      <View style={styles.search}>
        <Input
          icon="search-outline"
          placeholder={t('common.search')}
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <View style={styles.list}>
        {results.map((c, index) => (
          <Card
            key={c.phone}
            onPress={() => navigation.navigate('SendVoucher')}
            accessibilityLabel={c.name ?? c.phone}
          >
            <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={styles.avatar}>
                <Text variant="bodyStrong">{(c.name ?? c.phone).charAt(0)}</Text>
              </View>

              <View style={styles.text}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {c.name ?? c.phone}
                </Text>
                <Text variant="micro" color="tertiary">
                  {t('supplier.purchaseCount', { count: c.purchases })} ·{' '}
                  {t('supplier.lastPurchase', { date: formatDate(c.lastPurchase) })}
                </Text>
              </View>

              <View style={styles.trailing}>
                <Text variant="bodyStrong">
                  {formatMoney({ amount: c.spent, currency: c.currency })}
                </Text>
                {index === 0 && c.purchases > 1 ? (
                  <StatusPill label={t('supplier.bestSeller')} tone="brand" icon="star" />
                ) : null}
              </View>
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { marginVertical: spacing.md },
  list: { gap: spacing.xs },
  row: { alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: 'rgba(255,107,44,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  trailing: { alignItems: 'flex-end', gap: spacing.xxs },
});
