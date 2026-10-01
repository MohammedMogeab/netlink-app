import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { colors, spacing } from '../../theme';
import { Card, IconChip, Text } from '../../shared/ui';
import { formatDataLabel, formatMoney, formatTime } from '../../shared/utils/format';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import type { Transaction } from '../../types';

const TYPE_ICON = {
  purchase: 'cart',
  usage: 'wifi',
  topup: 'add-circle',
  refund: 'return-down-back',
} as const;

const STATUS_ICON = {
  completed: 'arrow-down-circle-outline',
  pending: 'time-outline',
  failed: 'close-circle-outline',
} as const;

export function ActivityRow({ tx, onPress }: { tx: Transaction; onPress?: () => void }) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const isUsage = tx.type === 'usage';

  // Usage rows read as a connection event; purchases read as money out.
  const trailingValue = isUsage
    ? tx.dataMb != null
      ? `-${formatDataLabel(Math.abs(tx.dataMb))}`
      : t('connect.statusConnected')
    : formatMoney(tx.amount);

  const statusLabel = isUsage ? t('activity.success') : t('activity.purchased');
  const statusColor = isUsage ? colors.status.success : colors.text.secondary;
  const statusIcon = isUsage ? 'ellipse' : STATUS_ICON[tx.status];

  // Warm tint for money out, green for connection activity, red for failures.
  const tint =
    tx.status === 'failed'
      ? (['transparent', 'rgba(239,68,68,0.22)'] as const)
      : isUsage
        ? (['transparent', 'rgba(34,197,94,0.20)'] as const)
        : (['transparent', 'rgba(240,64,14,0.22)'] as const);

  return (
    <Card onPress={onPress} accessibilityLabel={tx.title} padded={false}>
      <LinearGradient
        colors={[...tint]}
        start={{ x: isRTL ? 1 : 0, y: 0 }}
        end={{ x: isRTL ? 0 : 1, y: 0.4 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <IconChip name={TYPE_ICON[tx.type]} tone={isUsage ? 'success' : 'brand'} size={48} solid />

        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {tx.title}
          </Text>
          <Text variant="caption" color="tertiary">
            {formatTime(tx.createdAt)}
          </Text>
        </View>

        <View style={styles.trailing}>
          <Text variant="bodyStrong" color={isUsage ? 'success' : 'primary'}>
            {trailingValue}
          </Text>
          <View style={[styles.status, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name={statusIcon} size={isUsage ? 10 : 16} color={statusColor} />
            <Text variant="caption" style={{ color: statusColor }}>
              {statusLabel}
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  text: { flex: 1, gap: 2 },
  trailing: { alignItems: 'flex-end', gap: spacing.xxs },
  status: { alignItems: 'center', gap: spacing.xxs },
});
