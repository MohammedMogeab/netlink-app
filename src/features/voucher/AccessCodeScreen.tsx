import { useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, monoDigits, radius, spacing } from '../../theme';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusPill,
  Text,
} from '../../shared/ui';
import { rememberCode, useActivePlan, useLastKnownCode, useRotateCode } from '../../shared/data';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { formatDataLabel, formatDate } from '../../shared/utils/format';

/**
 * The customer's own access code.
 *
 * Usually the only one. Topping up adds to the balance and issues a
 * replacement rather than a second card, so there is one thing to remember.
 * There is no password either — the code is the whole credential, which is
 * why it carries a server-generated random suffix.
 *
 * "Usually" is doing real work there, and it used to say "always". An account
 * can hold more than one card: a code bought for somebody else, and a voucher
 * claimed from a supplier. GET /cards/active returns exactly one by design,
 * so the others are not on this screen and cannot be — hence the link to
 * MyCodes, which was the only way to reach them at all.
 */
export function AccessCodeScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const messageFor = useErrorMessage();

  const { plan, card, isPending } = useActivePlan();
  const rotate = useRotateCode();
  const [confirmingRotate, setConfirmingRotate] = useState(false);
  const [copied, setCopied] = useState(false);

  /**
   * The code is needed at precisely the moment there is no connectivity —
   * standing at a captive portal with no data left — so the last known value is
   * kept on the device and used until the network answers.
   */
  const cachedCode = useLastKnownCode();
  const code = card?.loginId ?? cachedCode ?? '';

  /**
   * Keep it, every time this screen sees a real one.
   *
   * It used to be written only by claiming a voucher and by rotating a code,
   * which meant that for a customer who did neither — most of them — nothing
   * was ever stored, and the offline promise in the comment above was not
   * kept. He opened this screen at a portal with no data and saw nothing.
   *
   * Here is the right place because it is the one screen that has the code in
   * hand and is also the screen he opens when he needs it.
   */
  useEffect(() => {
    if (card?.loginId && card.loginId !== cachedCode) {
      void rememberCode(card);
    }
  }, [card, cachedCode]);

  const copy = async () => {
    await Clipboard.setStringAsync(code);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const share = () => {
    void Share.share({ message: `${t('voucher.yourCode')}: ${code}` });
  };

  if (isPending && !cachedCode) {
    return (
      <Screen scroll edges={['top']}>
        <ScreenHeader title={t('voucher.title')} />
        <Skeleton height={260} borderRadius={radius.xl} />
      </Screen>
    );
  }

  if (!card && !cachedCode) {
    return (
      <Screen edges={['top']}>
        <ScreenHeader title={t('voucher.title')} />
        <EmptyState
          icon="key-outline"
          title={t('voucher.noCodeYet')}
          message={t('home.noPlanMessage')}
          actionLabel={t('home.buyPackage')}
          onAction={() => navigation.navigate('Packages')}
        />
        {/* Somebody handed a code has nothing to buy. Without this the empty
            state is a dead end for exactly the people a gift is sent to. */}
        <Button
          label={t('voucher.addCode')}
          variant="secondary"
          icon={<Ionicons name="add-circle-outline" size={20} color={colors.text.primary} />}
          onPress={() => navigation.navigate('AddCode')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('voucher.title')} />

      <Card style={styles.codeCard} padded={false}>
        <LinearGradient
          colors={['rgba(255,107,44,0.22)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.codeInner}>
          <Text variant="caption" color="secondary">
            {t('voucher.yourCode')}
          </Text>

          <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={t('voucher.copyCode')}>
            <Text style={[styles.code, monoDigits]} align="center">
              {code}
            </Text>
          </Pressable>

          {/* Wrapped because StatusPill pins itself to flex-start. */}
          <View>
            <StatusPill
              label={copied ? t('common.copied') : t('voucher.noPasswordNeeded')}
              tone="success"
              icon={copied ? 'checkmark-circle' : 'shield-checkmark'}
            />
          </View>

          <View style={styles.offlineNote}>
            <Ionicons name="cloud-offline-outline" size={14} color={colors.text.tertiary} />
            <Text variant="micro" color="tertiary">
              {t('voucher.savedOffline')}
            </Text>
          </View>
        </View>
      </Card>

      <Text variant="caption" color="secondary" align="center" style={styles.instructions}>
        {t('voucher.instructions')}
      </Text>

      <View style={styles.actions}>
        <Button
          label={copied ? t('common.copied') : t('voucher.copyCode')}
          icon={<Ionicons name="copy-outline" size={20} color={colors.text.onBrand} />}
          onPress={copy}
        />
        <Button
          label={t('voucher.shareCode')}
          variant="secondary"
          icon={<Ionicons name="share-outline" size={20} color={colors.text.primary} />}
          onPress={share}
        />
      </View>

      <Card style={styles.details}>
        <DetailRow
          label={t('packages.dataVolume')}
          value={plan ? formatDataLabel(plan.dataRemainingMb) : '—'}
        />
        <View style={styles.separator} />
        <DetailRow label={t('home.validUntil')} value={plan ? formatDate(plan.validUntil) : '—'} />
      </Card>

      {/* The only recovery from a leaked code. Worth surfacing plainly, because
          one session per card means a stranger using it keeps the owner off. */}
      <Card style={styles.rotateCard}>
        <View style={[styles.rotateRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="refresh-circle-outline" size={22} color={colors.text.secondary} />
          <View style={styles.flex}>
            <Text variant="captionStrong">{t('voucher.rotateTitle')}</Text>
            <Text variant="micro" color="tertiary">
              {t('voucher.rotateBody')}
            </Text>
          </View>
        </View>
        {rotate.error ? (
          <Text variant="micro" color="danger" style={styles.rotateError}>
            {messageFor(rotate.error)}
          </Text>
        ) : null}
        <Button
          label={t('voucher.rotateAction')}
          variant="secondary"
          loading={rotate.isPending}
          onPress={() => setConfirmingRotate(true)}
          style={styles.rotateButton}
        />
      </Card>

      {/*
        The way out of the one-card view.

        This screen reads GET /cards/active, which returns a single card by
        design. A customer who bought a code for his brother, or claimed a
        voucher, holds more than one — and before this link the others were
        unreachable: shown once on the success screen and never again.
      */}
      <Button
        label={t('voucher.myCodes')}
        variant="secondary"
        icon={<Ionicons name="albums-outline" size={20} color={colors.text.primary} />}
        onPress={() => navigation.navigate('MyCodes')}
        style={styles.howTo}
      />

      <Button
        label={t('voucher.howToConnect')}
        variant="secondary"
        icon={<Ionicons name="information-circle-outline" size={20} color={colors.text.primary} />}
        onPress={() => navigation.navigate('HowToConnect')}
        style={styles.howTo}
      />

      <ConfirmDialog
        visible={confirmingRotate}
        icon="refresh-circle-outline"
        title={t('voucher.rotateTitle')}
        message={t('voucher.rotateConfirm')}
        confirmLabel={t('voucher.rotateAction')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmingRotate(false)}
        onConfirm={() => {
          setConfirmingRotate(false);
          if (card) rotate.mutate(card.id);
        }}
      />
    </Screen>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  codeCard: { marginTop: spacing.md, overflow: 'hidden' },
  codeInner: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  code: {
    // A code is `NLAHMED7K4M@free` — long, so this stays small enough to hold
    // one line at 320dp.
    fontSize: 26,
    lineHeight: 36,
    letterSpacing: 1,
    color: colors.text.primary,
    fontWeight: '700',
  },
  offlineNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    marginTop: spacing.xs,
  },
  instructions: { marginTop: spacing.md, paddingHorizontal: spacing.md },
  actions: { gap: spacing.sm, marginTop: spacing.lg },
  details: { marginTop: spacing.lg, gap: spacing.sm },
  detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  separator: { height: 1, backgroundColor: colors.border.subtle },
  rotateCard: { marginTop: spacing.lg, gap: spacing.sm },
  rotateRow: { alignItems: 'center', gap: spacing.sm },
  rotateError: { marginTop: spacing.xxs },
  rotateButton: { marginTop: spacing.xxs },
  howTo: { marginTop: spacing.lg },
});
