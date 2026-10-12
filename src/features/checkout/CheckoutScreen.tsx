import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button, Card, IconChip, Screen, ScreenHeader, Skeleton, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useActivePlan, useCreateOrder, usePaymentMethods } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { formatDataLabel, formatMoney } from '../../shared/utils/format';
import { toOrderRequest } from './topUpChoice';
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

  /**
   * The card this purchase would be added to, if the customer wants that.
   *
   * GET /v1/cards/active and the server's CardForTopUp pick by the same rule —
   * `status IN ('active','unused')`, active first, then newest — so what is
   * previewed here is what gets topped up. They cannot disagree.
   *
   * A quote order is excluded: a custom package is a thing the customer
   * designed, with its own code they chose, and folding it into an existing
   * card would throw that code away.
   */
  const { plan } = useActivePlan();
  const canTopUp = !params.quoteId && plan != null;

  /**
   * Default: add to the balance they already have.
   *
   * This whole screen could send topUp before today and never did — the field
   * was missing from CreateOrderRequest, so every purchase silently started a
   * separate card. One test account ended up with nine codes and 6.5 GB spread
   * across seven of them, none reachable without logging out and back in.
   *
   * So the default is the thing the Home button already promises, and a
   * separate code is one tap away for the real case that needs it: buying for
   * somebody else.
   */
  const [topUp, setTopUp] = useState(true);
  const addingToBalance = canTopUp && topUp;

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
        : toOrderRequest({
            packageId: pkg.id,
            paymentMethod: methodId,
            addingToBalance,
            // Only when the choice was actually offered and declined. A
            // first-time customer never sees these two rows, and his card is
            // his own.
            forSomeoneElse: canTopUp && !topUp,
            cardId: plan?.id ?? null,
          }),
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

      {/*
        Only when there is really a card to add to. A customer buying their
        first package has no choice to make, and showing one would be asking
        a question with one answer.
      */}
      {canTopUp && plan ? (
        <>
          <Text variant="h3" style={styles.sectionTitle}>
            {t('checkout.whereTo')}
          </Text>

          <View style={styles.methods}>
            <ChoiceRow
              selected={topUp}
              onSelect={() => setTopUp(true)}
              icon="add-circle-outline"
              title={t('checkout.addToBalance')}
              detail={t('checkout.addToBalanceDetail', {
                have: formatDataLabel(plan.dataRemainingMb),
                bought: formatDataLabel(pkg.dataMb),
                total: formatDataLabel(plan.dataRemainingMb + pkg.dataMb),
              })}
              // Said here, before paying, and not afterwards. A top-up
              // retires the old card, so a code the customer has written down
              // stops working the moment this goes through — and if they are
              // connected, they are cut off about a minute later. That is a
              // fine trade to accept knowingly and a terrible surprise to
              // discover standing in a shop.
              warning={t('checkout.codeWillChange')}
            />

            <ChoiceRow
              selected={!topUp}
              onSelect={() => setTopUp(false)}
              icon="duplicate-outline"
              title={t('checkout.separateCode')}
              detail={t('checkout.separateCodeDetail')}
              // Not a warning — a consequence worth knowing, and the reason
              // the row is worth choosing. A gift code can be claimed into
              // the other person's own app, so they see the balance and get
              // the low-balance warning themselves instead of asking the
              // buyer every time. Shown on the selected row only, like the
              // top-up warning above, so the screen says one thing at a time.
              warning={t('checkout.separateCodeClaimable')}
              warningTone="info"
            />
          </View>
        </>
      ) : null}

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

/**
 * One of the two answers to "where should this data go".
 *
 * Shaped like MethodRow on purpose — same card, same radio on the same side —
 * because they are the same kind of question asked twice on one screen, and
 * two different-looking pickers would read as two different kinds of thing.
 */
function ChoiceRow({
  selected,
  onSelect,
  icon,
  title,
  detail,
  warning,
  warningTone = 'warning',
}: {
  selected: boolean;
  onSelect: () => void;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  warning?: string;
  /**
   * Both rows have something to say once chosen, and they are not the same
   * kind of thing. One is a cost — your code stops working. The other is a
   * capability — they can hold this in their own app. Drawing both in amber
   * would teach the customer to read past the amber one that matters.
   */
  warningTone?: 'warning' | 'info';
}) {
  const isRTL = useIsRTL();
  const noteColor = warningTone === 'info' ? colors.text.secondary : colors.status.warning;

  return (
    <Card
      onPress={onSelect}
      accessibilityLabel={title}
      style={selected ? styles.methodSelected : undefined}
    >
      <View style={[styles.methodRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Ionicons name={icon} size={22} color={colors.text.secondary} />
        <View style={styles.flex}>
          <Text variant="body" align={isRTL ? 'right' : 'left'}>
            {title}
          </Text>
          <Text variant="micro" color="tertiary" align={isRTL ? 'right' : 'left'}>
            {detail}
          </Text>
          {/* Only on the selected row. A warning about a consequence the
              customer has not chosen is noise, and noise is what makes the
              real warning invisible. */}
          {warning && selected ? (
            <View
              style={[styles.warningRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons
                name={warningTone === 'info' ? 'information-circle' : 'alert-circle'}
                size={13}
                color={noteColor}
              />
              <Text
                variant="micro"
                color={warningTone === 'info' ? 'secondary' : 'warning'}
                style={styles.flex}
              >
                {warning}
              </Text>
            </View>
          ) : null}
        </View>
        <Ionicons
          name={selected ? 'radio-button-on' : 'radio-button-off'}
          size={22}
          color={selected ? colors.brand.flame : colors.text.tertiary}
        />
      </View>
    </Card>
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
  warningRow: { alignItems: 'center', gap: spacing.xxs, marginTop: spacing.xxs },
  payError: { marginTop: spacing.lg },
  payButton: { marginTop: spacing.xxl },
});
