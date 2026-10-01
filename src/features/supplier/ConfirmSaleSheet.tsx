import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { BottomSheet, Button, StatusPill, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { formatDataLabel, formatMoney } from '../../shared/utils/format';
import type { Money } from '../../types';

export interface ConfirmSaleSheetProps {
  visible: boolean;
  /** Bought on demand from the wallet, rather than drawn from stock. */
  isCustom: boolean;
  dataMb: number;
  /** What the supplier pays — wholesale for stock, quoted price for custom. */
  cost: Money;
  /** What the supplier charges the customer. */
  retail: Money;
  walletBalance: Money;
  /** Remaining units of this package after the sale. Stock sales only. */
  stockLeft?: number;
  recipientName: string;
  recipientPhone: string;
  channel: 'sms' | 'whatsapp';
  sending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Last check before a voucher is issued.
 *
 * Shows the money plainly — what leaves the wallet, what the customer pays,
 * and what the supplier keeps — because this is the point where a mistake
 * costs real money and cannot be undone.
 */
export function ConfirmSaleSheet({
  visible,
  isCustom,
  dataMb,
  cost,
  retail,
  walletBalance,
  stockLeft,
  recipientName,
  recipientPhone,
  channel,
  sending,
  onConfirm,
  onClose,
}: ConfirmSaleSheetProps) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();

  const profit: Money = { amount: retail.amount - cost.amount, currency: retail.currency };

  // Stock was paid for when it was bought, so only a custom sale moves money now.
  const walletAfter: Money = {
    amount: isCustom ? walletBalance.amount - cost.amount : walletBalance.amount,
    currency: walletBalance.currency,
  };

  return (
    <BottomSheet
      visible={visible}
      title={t('supplier.confirmSale')}
      subtitle={t('supplier.confirmSaleSub')}
      onClose={onClose}
      footer={
        <>
          <Button
            label={sending ? t('supplier.sending') : t('supplier.confirmSend')}
            icon={<Ionicons name="send" size={20} color={colors.text.onBrand} />}
            onPress={onConfirm}
            loading={sending}
          />
          <Button label={t('common.cancel')} variant="secondary" onPress={onClose} />
        </>
      }
    >
      {/* Headline: the profit, because that is what a reseller is deciding on. */}
      <View style={styles.hero}>
        <LinearGradient
          colors={['rgba(34,197,94,0.20)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.heroInner}>
          <Text variant="caption" color="secondary">
            {t('supplier.yourProfit')}
          </Text>
          <Text variant="h1" color="success">
            +{formatMoney(profit)}
          </Text>
        </View>
      </View>

      <View style={styles.block}>
        <Row
          icon="cube-outline"
          label={t('checkout.package')}
          value={formatDataLabel(dataMb)}
          trailing={
            <StatusPill
              label={isCustom ? t('supplier.boughtNow') : t('supplier.fromStock')}
              tone={isCustom ? 'warning' : 'success'}
              icon={isCustom ? 'flash' : 'cube'}
            />
          }
        />
        <Divider />
        <Row icon="person-outline" label={t('supplier.recipient')} value={recipientName} />
        <Divider />
        <Row icon="call-outline" label={t('auth.phone')} value={recipientPhone} />
        <Divider />
        <Row
          icon={channel === 'whatsapp' ? 'logo-whatsapp' : 'chatbubble-outline'}
          label={t('supplier.deliveredBy')}
          value={t(`supplier.${channel}`)}
        />
      </View>

      <Text variant="micro" color="tertiary" style={styles.groupLabel}>
        {t('supplier.profit')}
      </Text>
      <View style={styles.block}>
        <Row icon="arrow-down-outline" label={t('supplier.youPay')} value={formatMoney(cost)} />
        <Divider />
        <Row
          icon="arrow-up-outline"
          label={t('supplier.customerPays')}
          value={formatMoney(retail)}
        />
        <Divider />
        <Row
          icon="trending-up-outline"
          label={t('supplier.yourProfit')}
          value={`+${formatMoney(profit)}`}
          tone="success"
        />
      </View>

      <Text variant="micro" color="tertiary" style={styles.groupLabel}>
        {t('supplier.wallet')}
      </Text>
      <View style={styles.block}>
        <Row
          icon="wallet-outline"
          label={t('supplier.walletNow')}
          value={formatMoney(walletBalance)}
        />
        <Divider />
        <Row
          icon="wallet"
          label={t('supplier.walletAfter')}
          value={formatMoney(walletAfter)}
          tone={isCustom ? 'warning' : 'primary'}
        />
        {!isCustom && stockLeft != null ? (
          <>
            <Divider />
            <Row
              icon="layers-outline"
              label={t('supplier.stockAfter')}
              value={`×${Math.max(stockLeft - 1, 0)}`}
              tone={stockLeft - 1 <= 0 ? 'warning' : 'primary'}
            />
          </>
        ) : null}
      </View>

      <View style={[styles.note, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Ionicons name="shield-checkmark-outline" size={16} color={colors.text.tertiary} />
        <Text variant="micro" color="tertiary" style={styles.flex}>
          {t('supplier.deliveryNote')}
        </Text>
      </View>
    </BottomSheet>
  );
}

function Row({
  icon,
  label,
  value,
  trailing,
  tone = 'primary',
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  trailing?: React.ReactNode;
  tone?: 'primary' | 'success' | 'warning';
}) {
  const isRTL = useIsRTL();
  return (
    <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <Ionicons name={icon} size={18} color={colors.text.tertiary} />
      <Text variant="caption" color="secondary" style={styles.flex} numberOfLines={1}>
        {label}
      </Text>
      {trailing}
      <Text variant="captionStrong" color={tone} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(34,197,94,0.25)',
  },
  heroInner: { alignItems: 'center', gap: 2, paddingVertical: spacing.lg },
  block: {
    backgroundColor: colors.bg.raised,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm,
  },
  row: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  divider: { height: 1, backgroundColor: colors.border.subtle },
  groupLabel: { marginTop: spacing.lg, marginStart: spacing.xxs },
  note: { alignItems: 'center', gap: spacing.xs, marginTop: spacing.lg },
});
