import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, monoDigits, spacing } from '../../theme';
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
      </Card>

      <ReferenceCard reference={tx.id.toUpperCase()} />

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

/**
 * The transaction reference, which is a 36-character UUID.
 *
 * ─── Why it is not a DetailRow ───────────────────────────────────────────
 *
 * It was one, and a DetailRow is three columns: icon, label with flex:1, and
 * a value with no flex at all. That shape is right for "14 Oct 2026" and
 * wrong for a UUID — the value refused to shrink, so the label was squeezed
 * to nothing and disappeared off the row, and the id wrapped to a second line
 * with one stray character on it.
 *
 * So the customer saw an unlabelled string, broken across two lines, in the
 * middle of a receipt. Nothing failed; it just looked like a bug, which it
 * was.
 *
 * ─── Why it is not truncated instead ─────────────────────────────────────
 *
 * Ellipsising to one line would have been the smaller change. But this is the
 * number somebody reads out to support when a payment goes wrong, and half of
 * it is no use to anybody. It gets a full-width block of its own, in the
 * monospace face so the characters are unambiguous, and a tap copies it —
 * because nobody types a UUID by hand correctly.
 */
function ReferenceCard({ reference }: { reference: string }) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await Clipboard.setStringAsync(reference);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card style={styles.reference}>
      <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={t('activity.reference')}>
        <View style={[styles.referenceHead, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="receipt-outline" size={18} color={colors.text.tertiary} />
          <Text variant="caption" color="secondary" style={styles.flex}>
            {t('activity.reference')}
          </Text>
          <Ionicons
            name={copied ? 'checkmark-circle' : 'copy-outline'}
            size={18}
            color={copied ? colors.status.success : colors.text.tertiary}
          />
        </View>

        {/* Always left-to-right. A reference is an identifier, not prose, and
            mirroring it in Arabic would show the customer a different string
            from the one support is reading back to them. */}
        <Text
          variant="caption"
          style={[styles.referenceValue, monoDigits]}
          align="left"
          selectable
        >
          {reference}
        </Text>
      </Pressable>
    </Card>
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
  reference: { marginTop: spacing.md, gap: spacing.xs },
  referenceHead: { alignItems: 'center', gap: spacing.sm },
  referenceValue: { letterSpacing: 0.5, lineHeight: 20 },
  share: { marginTop: spacing.xl },
});
