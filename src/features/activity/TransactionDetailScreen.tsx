import { Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, spacing } from '../../theme';
import { Button, Card, IconChip, Screen, ScreenHeader, StatusPill, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { formatDataLabel, formatDate, formatMoney, formatTime } from '../../shared/utils/format';
import type { RootStackParamList } from '../../app/navigation/types';

const STATUS_TONE = { completed: 'success', pending: 'warning', failed: 'danger' } as const;
const STATUS_ICON = {
  completed: 'checkmark-circle',
  pending: 'time',
  failed: 'close-circle',
} as const;

/** Receipt for a single transaction (SRS FR-ACT-06). */
export function TransactionDetailScreen() {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const { params } = useRoute<RouteProp<RootStackParamList, 'TransactionDetail'>>();
  const tx = params.tx;

  const isUsage = tx.type === 'usage';

  const share = () => {
    const lines = [
      tx.title,
      `${t('activity.date')}: ${formatDate(tx.createdAt)} ${formatTime(tx.createdAt)}`,
      `${t('activity.amount')}: ${isUsage && tx.dataMb != null ? formatDataLabel(Math.abs(tx.dataMb)) : formatMoney(tx.amount)}`,
      `${t('activity.reference')}: ${tx.id.toUpperCase()}`,
    ];
    void Share.share({ message: lines.join('\n') });
  };

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('activity.detailTitle')} />

      <Card style={styles.hero}>
        <View style={styles.heroInner}>
          <IconChip
            name={isUsage ? 'wifi' : 'cart'}
            tone={isUsage ? 'success' : 'brand'}
            size={64}
            solid
          />
          <Text variant="h2" align="center">
            {isUsage && tx.dataMb != null
              ? `-${formatDataLabel(Math.abs(tx.dataMb))}`
              : formatMoney(tx.amount)}
          </Text>
          <Text variant="caption" color="secondary" align="center">
            {tx.title}
          </Text>
          <StatusPill
            label={t(`activity.${tx.status}`)}
            tone={STATUS_TONE[tx.status]}
            icon={STATUS_ICON[tx.status]}
          />
        </View>
      </Card>

      <Card style={styles.details}>
        <DetailRow icon="calendar-outline" label={t('activity.date')} value={formatDate(tx.createdAt)} />
        <View style={styles.separator} />
        <DetailRow icon="time-outline" label={t('activity.time')} value={formatTime(tx.createdAt)} />
        <View style={styles.separator} />
        <DetailRow
          icon="card-outline"
          label={t('activity.method')}
          value={isUsage ? t('connect.title') : t('checkout.accountBalance')}
        />
        <View style={styles.separator} />
        <DetailRow icon="receipt-outline" label={t('activity.reference')} value={tx.id.toUpperCase()} />
      </Card>

      <Button
        label={t('activity.shareReceipt')}
        variant="secondary"
        icon={<Ionicons name="share-outline" size={20} color={colors.text.primary} />}
        onPress={share}
        style={styles.share}
      />
    </Screen>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  const isRTL = useIsRTL();
  return (
    <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <Ionicons name={icon} size={20} color={colors.text.tertiary} />
      <Text variant="caption" color="secondary" style={styles.flex}>
        {label}
      </Text>
      <Text variant="captionStrong">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { marginTop: spacing.md },
  heroInner: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg },
  details: { marginTop: spacing.md, gap: spacing.xs },
  row: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxs },
  separator: { height: 1, backgroundColor: colors.border.subtle },
  share: { marginTop: spacing.xl },
});
