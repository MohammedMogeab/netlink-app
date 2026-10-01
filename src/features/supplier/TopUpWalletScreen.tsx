import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, control, fontFamily, radius, spacing, typography } from '../../theme';
import { Button, Card, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { usePaymentMethods, useTopUpWallet, useWallet } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { formatMoney } from '../../shared/utils/format';
import type { Money, PaymentMethod } from '../../types';

/** Preset top-up amounts, in whole units of the wallet currency. */
const PRESETS = [5000, 10000, 25000, 50000];

const KIND_ICON = {
  wallet: 'phone-portrait-outline',
  card: 'card-outline',
  balance: 'wallet-outline',
  bank: 'business-outline',
  cash: 'cash-outline',
} as const;

/**
 * Adds real money to the supplier's wallet (SRS FR-WAL-02).
 *
 * Unblocks the rest of the reseller flow: without a funded wallet a supplier
 * cannot buy inventory, so nothing else they can do matters.
 */
export function TopUpWalletScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();

  const { data: wallet } = useWallet();
  const allMethods = usePaymentMethods();
  const topUp = useTopUpWallet();
  const messageFor = useErrorMessage();

  const [amountMajor, setAmountMajor] = useState(PRESETS[1]);
  const [custom, setCustom] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const walletBalance = wallet?.balance ?? { amount: 0, currency: 'YER' as const };
  const currency = walletBalance.currency;
  const amount: Money = { amount: amountMajor * 100, currency };
  const after: Money = { amount: walletBalance.amount + amount.amount, currency };

  // Top-ups fund the wallet, so paying *from* the wallet makes no sense.
  const methods = (allMethods.data ?? []).filter((m) => m.enabled && m.kind !== 'balance');
  const methodId = selectedId ?? methods[0]?.id ?? null;

  const pickPreset = (value: number) => {
    setAmountMajor(value);
    setCustom('');
  };

  const onCustom = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 7);
    setCustom(digits);
    setAmountMajor(digits ? Number(digits) : 0);
  };

  /**
   * The wallet is credited only when the provider confirms, which is why this
   * returns and closes rather than claiming success: the balance updates on
   * its own once the top-up order settles.
   */
  const submit = () => {
    if (!methodId) return;
    topUp.mutate(
      { amount, paymentMethodId: methodId },
      { onSuccess: () => navigation.goBack() },
    );
  };

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('supplier.topUpTitle')} />

      <Card style={styles.balanceCard} padded={false}>
        <LinearGradient
          colors={['rgba(255,107,44,0.26)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.balanceInner}>
          <Text variant="caption" color="secondary">
            {t('supplier.currentBalance')}
          </Text>
          <Text variant="h1">{formatMoney(walletBalance)}</Text>
        </View>
      </Card>

      <Text variant="captionStrong" color="secondary" style={styles.label}>
        {t('supplier.chooseAmount')}
      </Text>
      <View style={styles.presets}>
        {PRESETS.map((value) => {
          const active = !custom && value === amountMajor;
          return (
            <Pressable
              key={value}
              onPress={() => pickPreset(value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={[styles.preset, active && styles.presetActive]}
            >
              <Text variant="bodyStrong" color={active ? 'onBrand' : 'secondary'}>
                {formatMoney({ amount: value * 100, currency })}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.customField, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Ionicons name="create-outline" size={20} color={colors.text.tertiary} />
        <TextInput
          value={custom}
          onChangeText={onCustom}
          keyboardType="number-pad"
          placeholder={t('supplier.otherAmount')}
          placeholderTextColor={colors.text.tertiary}
          style={[styles.customInput, { textAlign: isRTL ? 'right' : 'left' }]}
        />
        <Text variant="caption" color="tertiary">
          {currency}
        </Text>
      </View>

      <Text variant="captionStrong" color="secondary" style={styles.label}>
        {t('checkout.choosePayment')}
      </Text>
      <View style={styles.methods}>
        {methods.map((m) => (
          <MethodRow
            key={m.id}
            method={m}
            selected={methodId === m.id}
            onSelect={() => setSelectedId(m.id)}
          />
        ))}
      </View>

      <Card style={styles.summary}>
        <View style={[styles.summaryRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Text variant="caption" color="secondary">
            {t('supplier.afterTopUp')}
          </Text>
          <Text variant="h3" color="success">
            {formatMoney(after)}
          </Text>
        </View>
      </Card>

      {topUp.error ? (
        <Text variant="caption" color="danger" align="center" style={styles.label}>
          {messageFor(topUp.error)}
        </Text>
      ) : null}

      <Button
        label={t('supplier.topUpNow', { amount: formatMoney(amount) })}
        onPress={submit}
        loading={topUp.isPending}
        disabled={amountMajor <= 0 || !methodId}
        style={styles.submit}
      />
    </Screen>
  );
}

function MethodRow({
  method,
  selected,
  onSelect,
}: {
  method: PaymentMethod;
  selected: boolean;
  onSelect: () => void;
}) {
  const isRTL = useIsRTL();
  return (
    <Card
      onPress={onSelect}
      accessibilityLabel={method.displayName}
      style={selected ? styles.methodSelected : undefined}
    >
      <View style={[styles.methodRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Ionicons name={KIND_ICON[method.kind]} size={22} color={colors.text.secondary} />
        <Text variant="body" style={styles.flex}>
          {method.displayName}
        </Text>
        <Ionicons
          name={selected ? 'radio-button-on' : 'radio-button-off'}
          size={22}
          color={selected ? colors.brand.flame : colors.text.tertiary}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  balanceCard: { marginTop: spacing.md, overflow: 'hidden' },
  balanceInner: { alignItems: 'center', gap: spacing.xxs, paddingVertical: spacing.lg },
  label: { marginTop: spacing.lg, marginBottom: spacing.sm, marginStart: spacing.xxs },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  preset: {
    flexGrow: 1,
    minWidth: '46%',
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
  },
  presetActive: { backgroundColor: colors.brand.flame, borderColor: colors.brand.flame },
  customField: {
    marginTop: spacing.xs,
    height: control.height,
    borderRadius: radius.md,
    backgroundColor: colors.bg.raised,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  customInput: {
    flex: 1,
    color: colors.text.primary,
    fontSize: typography.body.fontSize,
    fontFamily: fontFamily.regular,
    padding: 0,
  },
  methods: { gap: spacing.xs },
  methodRow: { alignItems: 'center', gap: spacing.sm },
  methodSelected: { borderColor: colors.brand.flame },
  summary: { marginTop: spacing.lg },
  summaryRow: { alignItems: 'center', justifyContent: 'space-between' },
  submit: { marginTop: spacing.lg },
});
