import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, fontFamily, radius, spacing } from '../../theme';
import { Button, Logo, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useResendOtp, useVerifyOtp } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import type { AuthStackParamList } from '../../app/navigation/types';

const LENGTH = 6;
const RESEND_SECONDS = 60;

/**
 * Phone verification (SRS FR-AUTH-07).
 *
 * A single hidden input backs six visible boxes: it keeps the caret, keyboard
 * and OS autofill behaving normally, which per-box inputs break — and autofill
 * matters here, since Android can deliver the code without the user typing.
 */
export function OtpVerifyScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<AuthStackParamList, 'OtpVerify'>>();
  const inputRef = useRef<TextInput>(null);

  const verifyOtp = useVerifyOtp();
  const resendOtp = useResendOtp();
  const messageFor = useErrorMessage();

  const [code, setCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const verify = (value: string) => {
    verifyOtp.mutate(
      { challengeId: params.challengeId, code: value },
      {
        // On success the session store gains a user and the navigator swaps
        // stacks by itself — nothing to navigate to from here.
        onSuccess: () =>
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
        onError: () => {
          setCode('');
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        },
      },
    );
  };

  const onChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, LENGTH);
    setCode(digits);
    verifyOtp.reset();
    if (digits.length === LENGTH) verify(digits);
  };

  const resend = () => {
    resendOtp.mutate(params.challengeId, {
      onSuccess: (challenge) => setSecondsLeft(challenge.resendAfter || RESEND_SECONDS),
    });
    setSecondsLeft(RESEND_SECONDS);
    setCode('');
    verifyOtp.reset();
  };

  const error = messageFor(verifyOtp.error ?? resendOtp.error);

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <ScreenHeader title="" showBack />

      <View style={styles.header}>
        <Logo size={40} />
      </View>

      <Text variant="h1" align="center">
        {t('auth.verifyPhone')}
      </Text>
      <Text variant="caption" color="secondary" align="center" style={styles.subtitle}>
        {t('auth.verifySubtitle', { phone: params.phone })}
      </Text>

      <Pressable onPress={() => inputRef.current?.focus()} style={styles.boxes}>
        {Array.from({ length: LENGTH }).map((_, i) => {
          const char = code[i];
          const active = i === code.length;
          return (
            <View
              key={i}
              style={[styles.box, active && styles.boxActive, !!error && styles.boxError]}
            >
              <Text variant="h2">{char ?? ''}</Text>
            </View>
          );
        })}
      </Pressable>

      <TextInput
        ref={inputRef}
        value={code}
        onChangeText={onChange}
        keyboardType="number-pad"
        maxLength={LENGTH}
        autoFocus
        // Lets Android's SMS Retriever and iOS one-time-code fill this directly.
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        style={styles.hiddenInput}
      />

      {error ? (
        <Text variant="caption" color="danger" align="center">
          {error}
        </Text>
      ) : null}

      <Button
        label={t('auth.verify')}
        onPress={() => verify(code)}
        loading={verifyOtp.isPending}
        disabled={code.length < LENGTH}
        style={styles.verify}
      />

      <View style={styles.resend}>
        {secondsLeft > 0 ? (
          <Text variant="caption" color="tertiary">
            {t('auth.resendIn', { seconds: secondsLeft })}
          </Text>
        ) : (
          <Pressable onPress={resend} hitSlop={8} accessibilityRole="button">
            <Text variant="captionStrong" color="brand">
              {t('auth.resend')}
            </Text>
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', paddingVertical: spacing.xl },
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.xxl },
  boxes: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  box: {
    width: 48,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: colors.bg.raised,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: { borderColor: colors.brand.flame },
  boxError: { borderColor: colors.status.danger },
  // Off-screen rather than hidden: a display:none input cannot hold focus.
  hiddenInput: {
    position: 'absolute',
    opacity: 0,
    height: 1,
    width: 1,
    fontFamily: fontFamily.regular,
  },
  verify: { marginTop: spacing.md },
  resend: { alignItems: 'center', marginTop: spacing.lg },
});
