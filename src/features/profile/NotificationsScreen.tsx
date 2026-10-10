import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Card, EmptyState,
  ErrorState, IconChip, Screen, ScreenHeader, Skeleton, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '../../shared/data';
import { formatDate, formatTime } from '../../shared/utils/format';
import type { AppNotification, NotificationType } from '../../types';

const META: Record<
  NotificationType,
  { icon: keyof typeof Ionicons.glyphMap; tone: 'brand' | 'warning' | 'danger' | 'info' | 'success' }
> = {
  purchase: { icon: 'cart', tone: 'brand' },
  lowBalance: { icon: 'battery-half', tone: 'warning' },
  expiry: { icon: 'alarm', tone: 'danger' },
  promo: { icon: 'pricetag', tone: 'info' },
  system: { icon: 'information-circle', tone: 'success' },
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Notification centre (SRS FR-NOT-04). */
export function NotificationsScreen() {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const query = useNotifications();
  const markAllRead = useMarkAllNotificationsRead();
  const markRead = useMarkNotificationRead();

  const items = query.data ?? [];
  const hasUnread = items.some((n) => !n.read);

  const { today, earlier } = useMemo(() => {
    const cutoff = Date.now() - DAY_MS;
    return {
      today: items.filter((n) => new Date(n.createdAt).getTime() >= cutoff),
      earlier: items.filter((n) => new Date(n.createdAt).getTime() < cutoff),
    };
  }, [items]);

  // Both are optimistic in the hook, so the row greys out on tap rather than
  // after a round trip.
  const markAll = () => markAllRead.mutate();
  const markOne = (id: string) => markRead.mutate(id);

  if (query.isPending) {
    return (
      <Screen scroll edges={['top']}>
        <ScreenHeader title={t('profile.notifications')} />
        <View style={styles.list}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={76} borderRadius={radius.lg} />
          ))}
        </View>
      </Screen>
    );
  }

  // Before the empty state, not after. A failed read used to fall straight
  // through to "no notifications", which is a claim about the customer's data
  // made on the strength of a request that never succeeded.
  if (query.isError) {
    return (
      <Screen scroll edges={['top']}>
        <ScreenHeader title={t('profile.notifications')} />
        <ErrorState onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </Screen>
    );
  }

  if (items.length === 0) {
    return (
      <Screen scroll edges={['top']}>
        <ScreenHeader title={t('profile.notifications')} />
        <EmptyState
          icon="notifications-off-outline"
          title={t('notifications.empty')}
          message={t('notifications.emptyBody')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader
        title={t('profile.notifications')}
        right={
          hasUnread ? (
            <Pressable onPress={markAll} hitSlop={8} accessibilityRole="button">
              <Ionicons name="checkmark-done" size={22} color={colors.brand.flame} />
            </Pressable>
          ) : undefined
        }
      />

      {today.length > 0 ? (
        <>
          <Text variant="micro" color="tertiary" style={styles.groupLabel}>
            {t('notifications.today')}
          </Text>
          <View style={styles.list}>
            {today.map((n) => (
              <NotificationRow key={n.id} item={n} onPress={() => markOne(n.id)} />
            ))}
          </View>
        </>
      ) : null}

      {earlier.length > 0 ? (
        <>
          <Text variant="micro" color="tertiary" style={styles.groupLabel}>
            {t('notifications.earlier')}
          </Text>
          <View style={styles.list}>
            {earlier.map((n) => (
              <NotificationRow key={n.id} item={n} onPress={() => markOne(n.id)} />
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

function NotificationRow({ item, onPress }: { item: AppNotification; onPress: () => void }) {
  const isRTL = useIsRTL();
  const meta = META[item.type];

  return (
    <Card onPress={onPress} accessibilityLabel={item.title} style={!item.read ? styles.unread : undefined}>
      <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <IconChip name={meta.icon} tone={meta.tone} solid={!item.read} />

        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {item.title}
          </Text>
          <Text variant="caption" color="secondary" numberOfLines={2}>
            {item.body}
          </Text>
          <Text variant="micro" color="tertiary">
            {formatTime(item.createdAt)} · {formatDate(item.createdAt)}
          </Text>
        </View>

        {/* Unread marker, so state is not carried by colour alone. */}
        {!item.read ? <View style={styles.dot} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  groupLabel: { marginTop: spacing.lg, marginBottom: spacing.xs, marginStart: spacing.xxs },
  list: { gap: spacing.xs },
  unread: { borderColor: colors.border.medium },
  row: { alignItems: 'flex-start', gap: spacing.sm },
  text: { flex: 1, gap: 2 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.brand.flame,
    marginTop: spacing.xs,
  },
});
