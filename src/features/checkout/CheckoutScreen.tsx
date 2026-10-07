import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button, Card, IconChip, Screen, ScreenHeader, Skeleton, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useCreateOrder, usePaymentMethods } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { formatDataLabel, formatMoney } from '../../shared/utils/format';
import type { RootStackParamList } from '../../app/navigation/types';
import type { PaymentMethod } from '../../types';

const KIND_ICON = {
  wallet: 'phone-portrait-outline',
  card: 'card-outline',
  balance: 'wallet-outline',
  bank: 'business-outline',
  cash: 'cash-outline',
} as const;

export function CheckoutScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Checkout'>>();
  const pkg = params.pkg;

  const methods = usePaymentMethods();
  const createOrder = useCreateOrder();
  const messageFor = useErrorMessage();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const available = (methods.data ?? []).filter((m) => m.enabled);
  // Falls back to the first enabled provider, since which providers are live is
  // a server-side decision that can change between launches.
  const methodId = selectedId ?? available[0]?.id ?? null;

  const wallets = available.filter((m) => m.kind === 'wallet');
  const others = available.filter((m) => m.kind !== 'wallet');

  const pay = () => {
    if (!methodId) return;
    createOrder.mutate(
      // paymentMethod, not paymentMethodId: the server reads `paymentMethod`
      // (internal/api/order_handlers.go). Sending the other name meant the
      // order was created with an empty payment method and no error anywhere.
      params.quoteId
        ? { quoteId: params.quoteId, paymentMethod: methodId }
        : { packageId: pkg.id, paymentMethod: methodId },
      {
        onSuccess: (order) =>
          navigation.navigate('PaymentProcessing', { pkg, methodId, orderId: order.id }),
      },
    );
  };

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('checkout.title')} />

      <Card style={styles.summary}>
        <Text variant="captionStrong" color="secondary">
          {t('checkout.orderSummary')}
        </Text>

        <View style={[styles.summaryRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <IconChip name="cube" tone="brand" solid />
          <View style={styles.flex}>
            <Text variant="bodyStrong">{formatDataLabel(pkg.dataMb)}</Text>
            <Text variant="micro" color="tertiary">
              {pkg.validityDays === 1
                ? t('packages.validForDay')
                : t('packages.validFor', { days: pkg.validityDays })}
            </Text>
          </View>
          <Text variant="bodyStrong">{formatMoney(pkg.price)}</Text>
        </View>

        <View style={styles.separator} />

        <View style={[styles.totalRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Text variant="body" color="secondary">
            {t('checkout.total')}
          </Text>
          <Text variant="h2" color="brand">
            {formatMoney(pkg.price)}
          </Text>
        </View>

        <View style={[styles.coverage, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="checkmark-circle" size={16} color={colors.status.success} />
          <Text variant="micro" color="secondary" style={styles.flex}>
            {t('packages.coverage')}
          </Text>
        </View>
      </Card>

      <Text variant="h3" style={styles.sectionTitle}>
        {t('checkout.choosePayment')}
      </Text>

      <Text variant="micro" color="tertiary" style={styles.groupLabel}>
        {t('checkout.walletsLocal')}
      </Text>
      <View style={styles.methods}>
        {methods.isPending
          ? [0, 1, 2].map((i) => <Skeleton key={i} height={64} borderRadius={radius.lg} />)
          : wallets.map((m) => (
              <MethodRow
                key={m.id}
                method={m}
                selected={methodId === m.id}
                onSelect={() => setSelectedId(m.id)}
              />
            ))}
      </View>

      <Text variant="micro" color="tertiary" style={styles.groupLabel}>
        {t('checkout.otherMethods')}
      </Text>
      <View style={styles.methods}>
        {others.map((m) => (
          <MethodRow
            key={m.id}
            method={m}
            selected={methodId === m.id}
            onSelect={() => setSelectedId(m.id)}
          />
        ))}
      </View>

      {createOrder.error ? (
        <Text variant="caption" color="danger" align="center" style={styles.payError}>
          {messageFor(createOrder.error)}
        </Text>
      ) : null}

      <Button
        label={t('checkout.pay', { amount: formatMoney(pkg.price) })}
        onPress={pay}
        loading={createOrder.isPending}
        disabled={!methodId}
        style={styles.payButton}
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
  summary: { marginTop: spacing.md, gap: spacing.sm },
  summaryRow: { alignItems: 'center', gap: spacing.sm },
  separator: { height: 1, backgroundColor: colors.border.subtle },
  totalRow: { alignItems: 'center', justifyContent: 'space-between' },
  coverage: { alignItems: 'center', gap: spacing.xxs, marginTop: spacing.xxs },
  sectionTitle: { marginTop: spacing.xl },
  groupLabel: { marginTop: spacing.md, marginBottom: spacing.xs, marginStart: spacing.xxs },
  methods: { gap: spacing.xs },
  methodRow: { alignItems: 'center', gap: spacing.sm },
  methodSelected: { borderColor: colors.brand.flame, borderRadius: radius.xl },
  payError: { marginTop: spacing.lg },
  payButton: { marginTop: spacing.xxl },
});
