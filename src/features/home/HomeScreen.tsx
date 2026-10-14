import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import {
  Card,
  EmptyState,
  ErrorState,
  Logo,
  LogoLoader,
  Screen,
  Skeleton,
  Text,
} from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useSession } from '../../shared/store/session';
import { useActivePlan, useTransactions, useUnreadCount } from '../../shared/data';
import { greetingKey } from '../../shared/utils/format';
import { BalanceCard } from './BalanceCard';
import { ActivityRow } from './ActivityRow';

interface QuickAction {
  icon: keyof typeof Ionicons.glyphMap;
  titleKey: string;
  subKey: string;
  onPress: () => void;
}

export function HomeScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const user = useSession((s) => s.user);

  const active = useActivePlan();
  const activity = useTransactions();
  const unread = useUnreadCount();

  const plan = active.plan;
  const transactions = (activity.data ?? []).slice(0, 3);
  const unreadCount = unread.data ?? 0;

  // Pull-to-refresh refetches everything on the screen at once, and the loader
  // stays up until the slowest of them lands.
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void Promise.allSettled([active.refetch(), activity.refetch(), unread.refetch()]).finally(() =>
      setRefreshing(false),
    );
  }, [active, activity, unread]);

  const ratio = plan && plan.dataTotalMb > 0 ? plan.dataRemainingMb / plan.dataTotalMb : 0;
  const showLowBalance = plan != null && ratio < 0.15;

  const actions: QuickAction[] = [
    {
      icon: 'wifi',
      titleKey: 'connect',
      subKey: 'connectSub',
      onPress: () => navigation.navigate('CustomerTabs', { screen: 'Connect' }),
    },
    {
      icon: 'cart',
      titleKey: 'packages',
      subKey: 'packagesSub',
      onPress: () => navigation.navigate('Packages'),
    },
    {
      icon: 'key',
      titleKey: 'myCode',
      subKey: 'myCodeSub',
      onPress: () => navigation.navigate('AccessCode'),
    },
    {
      icon: 'headset',
      titleKey: 'support',
      subKey: 'supportSub',
      onPress: () => navigation.navigate('Support'),
    },
  ];

  const firstName = user?.fullName.split(' ')[0] ?? '';

  return (
    <Screen
      scroll
      tabBarInset
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          // The platform spinner is suppressed so only the NetLink loader shows.
          // Android cannot restyle it, so it is pushed off-screen instead.
          tintColor="transparent"
          colors={['transparent']}
          progressBackgroundColor="transparent"
          progressViewOffset={-1000}
        />
      }
      header={
        <View>
          <View style={[styles.topBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Logo size={44} withTagline />
            <Pressable
              style={styles.bell}
              hitSlop={8}
              onPress={() => navigation.navigate('Notifications')}
              accessibilityRole="button"
              accessibilityLabel={`${t('profile.notifications')}${unreadCount > 0 ? `, ${unreadCount}` : ''}`}
            >
              <Ionicons name="notifications-outline" size={26} color={colors.text.primary} />
              {unreadCount > 0 ? (
                <View style={styles.badge}>
                  <Text variant="micro" color="onBrand" style={styles.badgeText}>
                    {unreadCount > 9 ? '9+' : String(unreadCount)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          </View>

          {/* Overlays the top of the content rather than taking layout space,
              so nothing shifts while refreshing. */}
          {refreshing ? (
            <View pointerEvents="none" style={styles.refreshing}>
              <LogoLoader size={44} />
            </View>
          ) : null}
        </View>
      }
    >

      <View style={[styles.greetRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={styles.avatar}>
          <Text variant="h3">{firstName.charAt(0)}</Text>
        </View>
        <View style={styles.greetText}>
          <Text variant="body" color="secondary">
            {t(`home.${greetingKey()}`)}
          </Text>
          <Text variant="h1">{firstName}</Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate('Transactions')}
          accessibilityRole="button"
          accessibilityLabel={t('activity.transactions')}
          style={styles.walletButton}
        >
          <Ionicons name="card-outline" size={22} color={colors.text.primary} />
        </Pressable>
      </View>

      {active.isPending ? (
        // Layout-shaped placeholder: the balance card is the tallest thing on
        // the screen, and collapsing it would make everything below jump.
        <View style={styles.balanceUnit}>
          <Skeleton height={196} borderRadius={radius.xl} />
        </View>
      ) : plan ? (
        <View style={styles.balanceUnit}>
          {/* Painted first so the card draws over it — Android ignores zIndex here. */}
          <Pressable
            onPress={() => navigation.navigate('Packages')}
            accessibilityRole="button"
            accessibilityLabel={t('home.buyPackage')}
            style={styles.buyButton}
          >
            <LinearGradient
              colors={[...colors.brand.gradient]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0.6 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.buyContent}>
              <Ionicons name="add-circle-outline" size={24} color={colors.text.onBrand} />
              {/* "Top up" once they hold a code: buying adds to the balance
                  they already have rather than starting something separate. */}
              <Text variant="h3" color="onBrand">
                {t('home.topUp')}
              </Text>
            </View>
          </Pressable>

          <BalanceCard plan={plan} onPressCode={() => navigation.navigate('AccessCode')} />
        </View>
      ) : (
        <Card style={styles.emptyCard}>
          <EmptyState
            icon="wifi-outline"
            title={t('home.noPlanTitle')}
            message={t('home.noPlanMessage')}
            actionLabel={t('home.buyPackage')}
            onAction={() => navigation.navigate('Packages')}
          />

          {/*
            The other half of this moment, and it was missing.

            Somebody handed a voucher in a shop, or sent a gift code on
            WhatsApp, has ALREADY PAID. They open the app, land here, and the
            only thing offered is a shop. To reach "add a code" they had to
            guess their way through Home, My Code, My codes and a scroll —
            four screens, for the one action they opened the app to do.

            Quieter than the buy button on purpose: most people arriving here
            really do need to buy something, and this is for the ones who do
            not.
          */}
          <Pressable
            onPress={() => navigation.navigate('AddCode')}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.haveCode}
          >
            <Text variant="captionStrong" color="brand" align="center">
              {t('home.haveACode')}
            </Text>
          </Pressable>
        </Card>
      )}

      {showLowBalance ? (
        <Pressable onPress={() => navigation.navigate('Packages')} style={styles.warning}>
          <Ionicons name="alert-circle" size={20} color={colors.status.warning} />
          <Text variant="caption" style={styles.warningText}>
            {t('home.lowBalance', { percent: Math.round(ratio * 100) })}
          </Text>
          <Text variant="captionStrong" color="brand">
            {t('home.renewNow')}
          </Text>
        </Pressable>
      ) : null}

      {/* The caption sits under the box, not in it.
          Inside, the longest one ("احصل على مساعدة") wrapped to two lines in a
          quarter-width tile, and because the row stretches its children all
          four boxes grew to match — a tall, mostly empty slab for one word of
          help text. Outside, the box is icon plus title and nothing else, so
          its height no longer depends on the longest translation. The caption
          is still read out with the button via accessibilityLabel. */}
      <View style={styles.grid}>
        {actions.map((a) => (
          <View key={a.titleKey} style={styles.tileCell}>
            <Card
              onPress={a.onPress}
              style={styles.tile}
              padded={false}
              accessibilityLabel={`${t(`home.${a.titleKey}`)}, ${t(`home.${a.subKey}`)}`}
            >
              <View style={styles.tileInner}>
                <Ionicons name={a.icon} size={28} color={colors.text.primary} />
                <Text variant="captionStrong" align="center" numberOfLines={1}>
                  {t(`home.${a.titleKey}`)}
                </Text>
              </View>
            </Card>
            <Text variant="micro" color="tertiary" align="center" numberOfLines={2}>
              {t(`home.${a.subKey}`)}
            </Text>
          </View>
        ))}
      </View>

      <View style={[styles.sectionHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Text variant="h2">{t('home.recentActivity')}</Text>
        <Pressable
          onPress={() => navigation.navigate('Transactions')}
          hitSlop={8}
          accessibilityRole="button"
          style={[styles.seeAll, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
        >
          <Text variant="captionStrong" color="brand">
            {t('common.seeAll')}
          </Text>
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={16}
            color={colors.brand.flame}
          />
        </Pressable>
      </View>

      <View style={styles.activityList}>
        {activity.isPending ? (
          <>
            <Skeleton height={64} borderRadius={radius.lg} />
            <Skeleton height={64} borderRadius={radius.lg} />
          </>
        ) : activity.isError ? (
          <Card>
            <ErrorState onRetry={() => void activity.refetch()} retrying={activity.isFetching} />
          </Card>
        ) : transactions.length === 0 ? (
          <Card>
            <EmptyState
              icon="receipt-outline"
              title={t('activity.noTransactions')}
              message={t('home.noPlanMessage')}
            />
          </Card>
        ) : (
          transactions.map((tx) => (
            <ActivityRow
              key={tx.id}
              tx={tx}
              onPress={() => navigation.navigate('TransactionDetail', { tx })}
            />
          ))
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  // Bare icon — no chip behind it. Size keeps the 44dp touch target.
  bell: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.brand.ember,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg.base,
  },
  badgeText: { lineHeight: 14 },
  refreshing: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -spacing.xxl,
    alignItems: 'center',
  },
  greetRow: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    borderWidth: 2,
    borderColor: colors.brand.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetText: { flex: 1, gap: 2 },
  walletButton: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The slab is inset and anchored to the bottom; the card overlaps its top half.
  balanceUnit: { marginTop: spacing.xs, paddingBottom: 56 },
  buyButton: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    bottom: 0,
    height: 104,
    borderRadius: radius.xl,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  buyContent: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  emptyCard: { paddingVertical: spacing.sm },
  haveCode: { paddingTop: spacing.xs, paddingBottom: spacing.sm },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.tint.warning,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.md,
  },
  warningText: { flex: 1 },
  grid: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.lg,
  },
  // The cell is the flex child of the row; the box inside it is only as tall
  // as its own content. Captions of different lengths therefore no longer
  // change the box height, only the cell's.
  tileCell: { flex: 1, gap: spacing.xxs },
  tile: { borderRadius: radius.lg },
  tileBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.brand.ember,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBadgeText: { lineHeight: 14 },
  // No `flex: 1`: the box is sized by its contents now rather than stretched
  // to the tallest tile in the row.
  tileInner: {
    alignItems: 'center',
    gap: spacing.xxs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xxs,
  },
  sectionHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xxl,
    marginBottom: spacing.sm,
  },
  seeAll: { alignItems: 'center', gap: 2 },
  activityList: { gap: spacing.xs },
});
