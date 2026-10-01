import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, monoDigits, radius, spacing } from '../../theme';
import { Button, Card, Screen, Text } from '../../shared/ui';
import { useCancelOrder, useOrder, usePaymentMethods } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import type { RootStackParamList } from '../../app/navigation/types';

/**
 * Follows an order until it settles.
 *
 * Wallet payments in Yemen are out of band: the customer dials a USSD code or
 * approves in the provider's app, and we learn the outcome by asking. So this
 * screen polls, shows the instruction the server sent, and only leaves on a
 * terminal status. `useOrder` stops polling by itself once one arrives.
 */
export function PaymentProcessingScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'PaymentProcessing'>>();
  const messageFor = useErrorMessage();

  const { data: order, error } = useOrder(params.orderId, { poll: true });
  const cancel = useCancelOrder();
  const methods = usePaymentMethods();
  const method = (methods.data ?? []).find((m) => m.id === params.methodId);

  const status = order?.status;

  useEffect(() => {
    if (status !== 'fulfilled') return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Reset rather than push: the payment screen must not be reachable with the
    // back gesture once the money has moved.
    navigation.reset({
      index: 1,
      routes: [
        { name: 'CustomerTabs' },
        { name: 'PurchaseSuccess', params: { pkg: params.pkg, orderId: params.orderId } },
      ],
    });
  }, [status, navigation, params.pkg, params.orderId]);

  const failed = status === 'failed' || status === 'cancelled';

  const copyUssd = async () => {
    if (!order?.payment?.ussdCode) return;
    await Clipboard.setStringAsync(order.payment.ussdCode);
    void Haptics.selectionAsync();
  };

  if (failed || error) {
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={styles.body}>
          <View style={[styles.spinner, styles.failedIcon]}>
            <Ionicons name="close-circle" size={56} color={colors.status.danger} />
          </View>

          <Text variant="h2" align="center">
            {t('checkout.failedTitle')}
          </Text>
          <Text variant="caption" color="secondary" align="center" style={styles.body2}>
            {messageFor(error) ?? order?.failureMessage ?? t('checkout.failedBody')}
          </Text>
        </View>

        <View style={styles.actions}>
          <Button label={t('common.retry')} onPress={() => navigation.goBack()} />
          <Button
            label={t('common.close')}
            variant="secondary"
            onPress={() => navigation.navigate('CustomerTabs', { screen: 'Home' })}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.body}>
        <View style={styles.spinner}>
          <ActivityIndicator size="large" color={colors.brand.flame} />
        </View>

        <Text variant="h2" align="center">
          {t('checkout.processing')}
        </Text>
        <Text variant="caption" color="secondary" align="center" style={styles.body2}>
          {order?.payment?.text ?? t('checkout.processingBody')}
        </Text>

        {/* The dial string the provider expects. Shown large and copyable —
            people read it off the screen into the dialler. */}
        {order?.payment?.ussdCode ? (
          <Pressable onPress={copyUssd} style={styles.ussd} accessibilityRole="button">
            <Text variant="h2" style={monoDigits}>
              {order.payment.ussdCode}
            </Text>
            <View style={styles.copyHint}>
              <Ionicons name="copy-outline" size={14} color={colors.text.tertiary} />
              <Text variant="micro" color="tertiary">
                {t('common.copy')}
              </Text>
            </View>
          </Pressable>
        ) : null}

        {method?.requiresExternalStep ? (
          <Card style={styles.hint}>
            <View style={styles.hintRow}>
              <Ionicons name="information-circle" size={20} color={colors.status.info} />
              <Text variant="caption" color="secondary" style={styles.flex}>
                {t('checkout.confirmInApp', { provider: method.displayName })}
              </Text>
            </View>
          </Card>
        ) : null}
      </View>

      <Button
        label={t('common.cancel')}
        variant="secondary"
        loading={cancel.isPending}
        onPress={() =>
          cancel.mutate(params.orderId, { onSuccess: () => navigation.goBack() })
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  spinner: {
    width: 96,
    height: 96,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  failedIcon: { backgroundColor: colors.tint.danger },
  body2: { maxWidth: 300 },
  ussd: {
    alignItems: 'center',
    gap: spacing.xxs,
    marginTop: spacing.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.bg.raised,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  copyHint: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  hint: { marginTop: spacing.xl, alignSelf: 'stretch' },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  actions: { gap: spacing.sm },
});
