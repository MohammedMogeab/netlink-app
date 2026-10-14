import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, monoDigits, radius, spacing } from '../../theme';
import { Button, Card, EmptyState, Skeleton, StatusPill, Text } from '../../shared/ui';
import { useCards } from '../../shared/data';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { formatDate } from '../../shared/utils/format';
import type { ApiCard } from '../../shared/api';

/**
 * Every code this account holds, as a block that can sit on any screen.
 *
 * ─── Why this is not a screen ────────────────────────────────────────────
 *
 * It was one, and then the same list was wanted in two places: on the
 * Activity tab, where it is one tap from anywhere, and on MyCodes, which the
 * كودي screen links to. Two copies of a list that labels which code is a gift
 * would have drifted the first time one of them was edited.
 *
 * ─── What it deliberately leaves out ─────────────────────────────────────
 *
 * The screen chrome and the "add a code" action. Both differ by host — the
 * Activity tab has its own header and no back button — so they belong to
 * whoever renders this, not to the list.
 */
export function CodeList() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const cards = useCards();

  // Replaced and expired cards are left out. A code that cannot be used is
  // not something to copy or share, and a list where most rows are dead is a
  // list nobody reads.
  const usable = (cards.data ?? []).filter(
    (c) => c.status === 'active' || c.status === 'unused',
  );

  if (cards.isPending) {
    return (
      <View style={styles.list}>
        {[0, 1].map((i) => (
          <Skeleton key={i} height={132} borderRadius={radius.xl} />
        ))}
      </View>
    );
  }

  if (usable.length === 0) {
    return (
      <EmptyState
        icon="key-outline"
        title={t('voucher.noCodesYet')}
        message={t('home.noPlanMessage')}
        actionLabel={t('home.buyPackage')}
        onAction={() => navigation.navigate('Packages')}
      />
    );
  }

  return (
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
