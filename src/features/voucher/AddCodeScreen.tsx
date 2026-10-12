import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, spacing } from '../../theme';
import { Button, Card, Input, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useClaimCard } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { useIsRTL } from '../../shared/i18n/useIsRTL';

/**
 * Adding a code somebody else bought.
 *
 * ─── Two cases, one screen ───────────────────────────────────────────────
 *
 * A supplier sells a voucher in a shop and sends the code by SMS. The card
 * belongs to the supplier until the buyer claims it, exactly the way a paper
 * voucher behaves. POST /v1/cards/claim was built for that and has worked
 * since the supplier path existed, with nothing in the app calling it.
 *
 * And a brother abroad buys a package and sends the code home. That one did
 * NOT work until now: Claim refused any card a customer owned, so the person
 * it was bought for could type the code at a portal and could never hold the
 * card. The server now allows it when the buyer said at checkout that the
 * code was for somebody else.
 *
 * ─── What it does not do ─────────────────────────────────────────────────
 *
 * The balances are not merged. store.Cards.Claim explains why at length: a
 * merge kills one of the two codes, and the one it kills may be written on a
 * piece of paper somebody is holding. So both keep working, both appear in
 * "my codes", and the server tells us how many are now held so this screen
 * can say so rather than letting the customer discover it.
 */
export function AddCodeScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const messageFor = useErrorMessage();

  const [code, setCode] = useState('');
  const claim = useClaimCard();
  const [alsoHeld, setAlsoHeld] = useState<number | null>(null);

  const submit = () => {
    const typed = code.trim();
    if (!typed) return;

    claim.mutate(typed, {
      onSuccess: (result) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        // The server counts what this account held BEFORE the transfer, so
        // the claimed card is not in the number. Add it back, because the
        // customer is being told what he holds now.
        const others = result.alsoHeld ?? 0;
        setAlsoHeld(others > 0 ? others + 1 : null);
        setCode('');
      },
    });
  };

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={t('voucher.addCode')} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          // Without this the first tap on the button only dismisses the
          // keyboard, so the customer has to press twice and the first press
          // looks like nothing happened.
          keyboardShouldPersistTaps="handled"
        >
          <Text variant="caption" color="secondary">
            {t('voucher.addCodeBody')}
          </Text>

          <Input
            label={t('voucher.yourCode')}
            icon="key-outline"
            placeholder={t('voucher.addCodePlaceholder')}
            value={code}
            onChangeText={setCode}
            // Codes are shown in capitals everywhere, so the keyboard starts
            // there. It is cosmetic, not a rule: the server normalises case,
            // spaces and the realm — code.Normalize handles all three — so a
            // code typed in lower case off a scrap of paper works too, and
            // autoCorrect is off so nothing "helpfully" rewrites it.
            autoCapitalize="characters"
            autoCorrect={false}
            onSubmitEditing={submit}
            returnKeyType="done"
          />

          {claim.error ? (
            <Text variant="caption" color="danger">
              {messageFor(claim.error)}
            </Text>
          ) : null}

          {claim.isSuccess ? (
            <Card style={styles.done}>
              <View style={[styles.doneRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Ionicons name="checkmark-circle" size={20} color={colors.status.success} />
                <View style={styles.flex}>
                  <Text variant="captionStrong">{t('voucher.addCodeDone')}</Text>
                  {/* Said only when it is true. The balances are deliberately
                      not merged, and a customer who now holds two codes needs
                      to know that before he wonders why his balance did not
                      go up. */}
                  {alsoHeld ? (
                    <Text variant="micro" color="secondary">
                      {t('voucher.addCodeAlsoHeld', { count: alsoHeld })}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Button
                label={t('voucher.seeAllCodes')}
                variant="secondary"
                onPress={() => navigation.navigate('MyCodes')}
                style={styles.seeAll}
              />
            </Card>
          ) : null}

          <Button
            label={t('voucher.addCodeAction')}
            onPress={submit}
            loading={claim.isPending}
            disabled={code.trim().length === 0}
            style={styles.submit}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { paddingTop: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  done: { gap: spacing.sm },
  doneRow: { alignItems: 'center', gap: spacing.sm },
  seeAll: { marginTop: spacing.xxs },
  submit: { marginTop: spacing.lg },
});
