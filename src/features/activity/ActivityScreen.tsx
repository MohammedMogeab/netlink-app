import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Card, EmptyState, ProgressRing, Screen, ScreenHeader, Skeleton, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useActivePlan, useTransactions } from '../../shared/data';
import { formatDataLabel, formatDate, formatMoney } from '../../shared/utils/format';
import { CodeList } from '../voucher/CodeList';
import { AddCodeButton } from '../voucher/MyCodesScreen';

/**
 * ─── Why 'history' became 'codes' ────────────────────────────────────────
 *
 * The History tab read the same useTransactions() list as TransactionsScreen
 * and showed it worse — no All/Purchases/Usage filter — while that screen is
 * reachable from Home twice and from Profile. It was a second, inferior copy
 * of something three other taps already led to.
 *
 * The codes took its place because of what the product is. There is no
 * password; the code is the whole credential, and it is needed at the exact
 * moment there is no data left to fetch it with. It was four screens deep —
 * Home, My Code, My codes, scroll — and is now one tap.
 *
 * The tab keeps the name Activity.
 */
type Tab = 'current' | 'codes';

export function ActivityScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const [tab, setTab] = useState<Tab>('current');

  const { plan, isPending } = useActivePlan();
  const { data: transactions = [] } = useTransactions();

  const ratio = plan && plan.dataTotalMb > 0 ? plan.dataRemainingMb / plan.dataTotalMb : 0;
  const totalPaid = transactions
    .filter((tx) => tx.type === 'purchase')
    .reduce((sum, tx) => sum + tx.amount.amount, 0);

  return (
    <Screen scroll tabBarInset edges={['top']}>
      <ScreenHeader
        title={t('activity.title')}
        showBack={false}
        // Only on the codes tab. An "add a code" control sitting above a data
        // usage summary is an offer to do something unrelated to what is on
        // the screen.
        right={tab === 'codes' ? <AddCodeButton /> : undefined}
      />

      <View style={[styles.tabs, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {(['current', 'codes'] as const).map((key) => (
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
              {t(`activity.${key}`)}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'current' ? (
        isPending ? (
          <Skeleton height={280} borderRadius={radius.xl} />
        ) : !plan ? (
          <Card>
            <EmptyState
              icon="wifi-outline"
              title={t('home.noPlanTitle')}
              message={t('home.noPlanMessage')}
              actionLabel={t('home.buyPackage')}
              onAction={() => navigation.navigate('Packages')}
            />
          </Card>
        ) : (
          <Card style={styles.summary}>
            <View style={[styles.summaryTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={styles.flex}>
                <Text variant="display">
                  {formatDataLabel(plan.dataRemainingMb).split(' ')[0]}
                  <Text variant="h2">
                    {' '}
                    {formatDataLabel(plan.dataRemainingMb).split(' ')[1]}
                  </Text>
                </Text>
                <Text variant="caption" color="secondary">
                  {t('home.remaining', { total: formatDataLabel(plan.dataTotalMb) })}
                </Text>
              </View>
              <ProgressRing progress={ratio} label={`${Math.round(ratio * 100)}%`} size={76} />
            </View>

            <View style={styles.separator} />

            <StatRow
              icon="cloud-download-outline"
              label={t('activity.used')}
              value={formatDataLabel(plan.dataTotalMb - plan.dataRemainingMb)}
            />
            <StatRow
              icon="calendar-outline"
              label={t('home.validUntil')}
              value={formatDate(plan.validUntil)}
            />
            <StatRow
              icon="pulse-outline"
              label={t('activity.status')}
              value={t('activity.active')}
              valueColor="success"
            />
            <StatRow
              icon="cash-outline"
              label={t('activity.totalPaid')}
              value={formatMoney({ amount: totalPaid, currency: 'YER' })}
            />
          </Card>
        )
      ) : (
        <CodeList />
      )}
    </Screen>
  );
}

function StatRow({
  icon,
  label,
  value,
  valueColor = 'primary',
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  valueColor?: 'primary' | 'success';
}) {
  const isRTL = useIsRTL();
  return (
    <View style={[styles.statRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <Ionicons name={icon} size={18} color={colors.text.tertiary} />
      <Text variant="caption" color="secondary" style={styles.flex}>
        {label}
      </Text>
      <Text variant="bodyStrong" color={valueColor}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
  summary: { gap: spacing.sm },
  summaryTop: { alignItems: 'center', gap: spacing.md },
  separator: { height: 1, backgroundColor: colors.border.subtle, marginVertical: spacing.xs },
  statRow: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xxs },
  list: { gap: spacing.xs },
});
