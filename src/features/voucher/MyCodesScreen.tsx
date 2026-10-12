import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, monoDigits, radius, spacing } from '../../theme';
import { Button, Card, EmptyState, Screen, ScreenHeader, Skeleton, StatusPill, Text } from '../../shared/ui';
import { useCards } from '../../shared/data';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { formatDate } from '../../shared/utils/format';
import type { ApiCard } from '../../shared/api';

/**
 * Every code this account holds.
 *
 * ─── Why this screen had to exist ────────────────────────────────────────
 *
 * It was possible to buy a code and then never see it again. The success
 * screen showed it once; pressing Close was the end. The كودي screen reads
 * GET /cards/active, which returns ONE card, so a customer holding four codes
 * could reach exactly one of them.
 *
 * That is not a hypothetical shape of bug. One staging account has nine cards
 * and 6.5 GB spread across seven codes the owner has no way to read. Those
 * nine came from the top-up flag never being sent — fixed — but buying a code
 * for a brother creates a second card on purpose, and without this screen the
 * buyer loses it the moment the WhatsApp message fails to send.
 *
 * GET /v1/cards has returned every card with its code decrypted since the
 * endpoint was written (cards.Service.List calls reveal on each row), and
 * useCards() has been exported with no callers for just as long. The data was
 * never the missing part.
 */
export function MyCodesScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const cards = useCards();

  // Replaced and expired cards are left out. A code that cannot be used is
  // not something to copy or share, and a list where most rows are dead is a
  // list nobody reads.
  const usable = (cards.data ?? []).filter(
    (c) => c.status === 'active' || c.status === 'unused',
  );

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('voucher.myCodes')} />

      {cards.isPending ? (
        <View style={styles.list}>
          {[0, 1].map((i) => (
            <Skeleton key={i} height={132} borderRadius={radius.xl} />
          ))}
        </View>
      ) : usable.length === 0 ? (
        <EmptyState
          icon="key-outline"
          title={t('voucher.noCodesYet')}
          message={t('home.noPlanMessage')}
          actionLabel={t('home.buyPackage')}
          onAction={() => navigation.navigate('Packages')}
        />
      ) : (
        <>
          <Text variant="caption" color="secondary" style={styles.subtitle}>
            {t('voucher.myCodesSubtitle')}
          </Text>

          <View style={styles.list}>
            {usable.map((card) => (
              <CodeRow key={card.id} card={card} />
            ))}
          </View>
        </>
      )}

      <Button
        label={t('voucher.addCode')}
        variant="secondary"
        icon={<Ionicons name="add-circle-outline" size={20} color={colors.text.primary} />}
        onPress={() => navigation.navigate('AddCode')}
        style={styles.add}
      />
    </Screen>
  );
}

/**
 * One code, and whose it is.
 *
 * The label is the whole reason the server sends `forSomeoneElse`. Four
 * identical rows would leave the customer exactly where he started: holding
 * several codes and unable to tell which one is his own.
 */
function CodeRow({ card }: { card: ApiCard }) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const [copied, setCopied] = useState(false);

  const gift = card.forSomeoneElse === true;

  const copy = async () => {
    await Clipboard.setStringAsync(card.loginId);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const share = () => {
    void Share.share({ message: `${t('voucher.yourCode')}: ${card.loginId}` });
  };

  return (
    <Card style={styles.row}>
      <View style={[styles.rowHead, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <StatusPill
          label={gift ? t('voucher.giftLabel') : t('voucher.mineLabel')}
          tone={gift ? 'neutral' : 'success'}
          icon={gift ? 'gift-outline' : 'person-outline'}
        />
        <View style={styles.flex} />
        <Text variant="micro" color="tertiary">
          {card.status === 'active' ? t('voucher.inUse') : t('voucher.readyToUse')}
        </Text>
      </View>

      <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={t('voucher.copyCode')}>
        <Text style={[styles.code, monoDigits]} align="center">
          {card.loginId}
        </Text>
      </Pressable>

      <View style={[styles.meta, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Text variant="micro" color="tertiary" style={styles.flex}>
          {card.packageName}
        </Text>
        {/* Only once it is running. Validity starts at the first login, not
            at purchase, so an unused card genuinely has no expiry date and
            inventing one would tell the customer his code is rotting in a
            drawer when it is not. */}
        {card.expiresAt ? (
          <Text variant="micro" color="tertiary">
            {formatDate(card.expiresAt)}
          </Text>
        ) : null}
      </View>

      <View style={[styles.actions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Button
          label={copied ? t('common.copied') : t('voucher.copyCode')}
          variant="secondary"
          onPress={copy}
          style={styles.flex}
        />
        <Button
          label={t('voucher.shareCode')}
          variant="secondary"
          onPress={share}
          style={styles.flex}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  subtitle: { marginTop: spacing.md },
  list: { gap: spacing.sm, marginTop: spacing.md },
  row: { gap: spacing.sm },
  rowHead: { alignItems: 'center', gap: spacing.xs },
  code: {
    // Same size as AccessCodeScreen's, which holds `NLAHMED7K4M@free` on one
    // line at 320dp.
    fontSize: 22,
    lineHeight: 32,
    letterSpacing: 1,
    color: colors.text.primary,
    fontWeight: '700',
    paddingVertical: spacing.xs,
  },
  meta: { alignItems: 'center', gap: spacing.xs },
  actions: { gap: spacing.xs, marginTop: spacing.xxs },
  add: { marginTop: spacing.xl },
});
