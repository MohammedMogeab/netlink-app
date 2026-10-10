import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { EmptyState, ErrorState, Screen, ScreenHeader } from '../../shared/ui';
import { Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useTransactions } from '../../shared/data';
import { ActivityRow } from '../home/ActivityRow';

type Filter = 'all' | 'purchases' | 'usage';

export function TransactionsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const [filter, setFilter] = useState<Filter>('all');

  const query = useTransactions();
  const all = query.data ?? [];

  const transactions = all.filter((tx) => {
    if (filter === 'purchases') return tx.type === 'purchase';
    if (filter === 'usage') return tx.type === 'usage';
    return true;
  });

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('activity.transactions')} />

      <View style={[styles.tabs, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {(['all', 'purchases', 'usage'] as const).map((key) => (
          <Pressable
            key={key}
            onPress={() => setFilter(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === key }}
            style={styles.tabButton}
          >
            {filter === key ? (
              <LinearGradient
                colors={[...colors.brand.gradientSoft]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <Text variant="captionStrong" color={filter === key ? 'onBrand' : 'secondary'}>
              {t(`activity.${key}`)}
            </Text>
          </Pressable>
        ))}
      </View>

      {query.isError ? (
        // "No transactions" is a statement about this customer's money.
        // Saying it because the request failed is the one wrong answer that
        // nobody goes looking for.
        <ErrorState onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : transactions.length === 0 ? (
        <EmptyState icon="receipt-outline" title={t('activity.noTransactions')} />
      ) : (
        <View style={styles.list}>
          {transactions.map((tx) => (
            <ActivityRow
              key={tx.id}
              tx={tx}
              onPress={() => navigation.navigate('TransactionDetail', { tx })}
            />
          ))}
        </View>
      )}
    </Screen>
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
});
