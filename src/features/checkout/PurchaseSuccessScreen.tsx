import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { colors, monoDigits, radius, spacing } from '../../theme';
import { Button, Card, Screen, SuccessCelebration, Text } from '../../shared/ui';
import { useCard, useOrder } from '../../shared/data';
import { formatDataLabel } from '../../shared/utils/format';
import type { RootStackParamList } from '../../app/navigation/types';

export function PurchaseSuccessScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'PurchaseSuccess'>>();
  const [copied, setCopied] = useState(false);

  const { data: order } = useOrder(params.orderId);

  /**
   * The order carries a card id, not the card.
   *
   * This read `order?.cards[0]`, and the server sends `cardId` — a string —
   * so `cards` was undefined and indexing it threw on the one screen a
   * customer reaches immediately after paying. The optional chain is on
   * `order`, which does not help once the order has loaded.
   *
   * One extra request for the code itself. GET /cards/{id} is cheap, cached by
   * the same query client, and the alternative is the server embedding a card
   * in every order response — a decision worth making on its own rather than
   * because this screen needed a string.
   */
  const { data: card } = useCard(order?.cardId ?? '');

  const code = card?.loginId ?? '';
  /** A top-up replaces the code, and the customer has to be told here. */
  const replaced = order?.replacedLoginId;

  const share = () => {
    void Share.share({ message: `${t('voucher.yourCode')}: ${code}` });
  };

  const copy = async () => {
    await Clipboard.setStringAsync(code);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.body}>
        {/*
          Three outcomes, not two.

          A gift is the one case where "here is your new code" is actively
          wrong: the code on this screen is deliberately not the buyer's, it
          was not added to his balance, and the only thing left to do with it
          is send it to the person he bought it for. Telling him it is his
          would be the last chance to explain, spent saying the opposite.
        */}
        <SuccessCelebration
          title={
            order?.isTopUp
              ? t('checkout.topUpTitle')
              : order?.forSomeoneElse
                ? t('checkout.giftSuccessTitle')
                : t('checkout.successTitle')
          }
          message={
            order?.isTopUp
              ? t('checkout.topUpBody')
              : order?.forSomeoneElse
                ? t('checkout.giftSuccessBody')
                : t('checkout.successBody')
          }
        />

        <Animated.View entering={FadeInDown.delay(200)} style={styles.full}>
          <Card style={styles.codeCard} padded={false}>
            <LinearGradient
              colors={['rgba(255,107,44,0.22)', 'transparent']}
              style={StyleSheet.absoluteFill}
            />
            <Pressable onPress={copy} style={styles.codeInner} accessibilityRole="button">
              <Text variant="caption" color="secondary">
                {t('voucher.yourCode')}
              </Text>
              <Text style={[styles.code, monoDigits]} align="center">
                {code}
              </Text>
              <View style={styles.copyHint}>
                <Ionicons
                  name={copied ? 'checkmark-circle' : 'copy-outline'}
                  size={14}
                  color={copied ? colors.status.success : colors.text.tertiary}
                />
                <Text variant="micro" color={copied ? 'success' : 'tertiary'}>
                  {copied ? t('common.copied') : t('voucher.copyCode')}
                </Text>
              </View>
            </Pressable>
          </Card>

          {/* The single most important thing on this screen when topping up:
              the code they have been using has just stopped working. Saying it
              here, next to the new one, is the only place it lands. */}
          {replaced ? (
            <Card style={styles.replacedCard}>
              <View style={styles.replacedRow}>
                <Ionicons name="alert-circle" size={20} color={colors.status.warning} />
                <View style={styles.flex}>
                  <Text variant="captionStrong">{t('checkout.codeReplacedTitle')}</Text>
                  <Text variant="micro" color="secondary">
                    {t('checkout.codeReplacedBody', { old: replaced })}
                  </Text>
                </View>
              </View>
            </Card>
          ) : null}

          <Card style={styles.pkgCard}>
            <View style={styles.pkgRow}>
              <Text variant="caption" color="secondary">
                {t('checkout.package')}
              </Text>
              <Text variant="bodyStrong">{formatDataLabel(params.pkg.dataMb)}</Text>
            </View>
          </Card>
        </Animated.View>
      </View>

      <View style={styles.actions}>
        {/*
          A gift has a different next step, so it gets a different first
          button. "How to connect" is advice for somebody about to use the
          code; the buyer of a gift is not that person, and the one thing he
          has left to do is get the code to the person who is.
        */}
        {order?.forSomeoneElse ? (
          <Button label={t('voucher.shareCode')} onPress={share} disabled={!code} />
        ) : (
          <Button label={t('voucher.howToConnect')} onPress={() => navigation.navigate('HowToConnect')} />
        )}
        <Button
          label={t('common.close')}
          variant="secondary"
          onPress={() => navigation.navigate('CustomerTabs', { screen: 'Home' })}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  full: { alignSelf: 'stretch' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingTop: spacing.xxl },
  codeCard: { marginTop: spacing.xl, overflow: 'hidden' },
  codeInner: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl },
  code: {
    // Smaller than the old six-digit display: a login is `NL847291@free`, and
    // at 40pt that wrapped on a 320dp screen.
    fontSize: 28,
    lineHeight: 38,
    letterSpacing: 2,
    color: colors.text.primary,
    fontWeight: '700',
  },
  copyHint: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  flex: { flex: 1 },
  replacedCard: { marginTop: spacing.sm, backgroundColor: colors.tint.warning },
  replacedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pkgCard: { marginTop: spacing.sm },
  pkgRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { gap: spacing.sm, marginTop: spacing.xxl },
});
