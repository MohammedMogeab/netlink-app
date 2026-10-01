import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button, Input, Logo, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useResetPassword } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import type { AuthStackParamList } from '../../app/navigation/types';

const MIN_LENGTH = 8;

/** Rough strength signal — deliberately not a security control, just guidance. */
function scorePassword(value: string): 0 | 1 | 2 | 3 {
  if (value.length < MIN_LENGTH) return 0;
  let score = 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  return Math.min(score, 3) as 0 | 1 | 2 | 3;
}

export function ResetPasswordScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const { params } = useRoute<RouteProp<AuthStackParamList, 'ResetPassword'>>();

  const reset = useResetPassword();
  const messageFor = useErrorMessage();

  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const score = useMemo(() => scorePassword(password), [password]);
  const strengthLabel = [t('auth.weak'), t('auth.weak'), t('auth.fair'), t('auth.strong')][score];
  const strengthColor = [
    colors.status.danger,
    colors.status.danger,
    colors.status.warning,
    colors.status.success,
  ][score];

  const submit = () => {
    const next: Record<string, string> = {};
    if (code.trim().length !== 6) next.code = t('errors.invalidCode');
    if (password.length < MIN_LENGTH) next.password = t('errors.passwordTooShort');
    if (password !== confirm) next.confirm = t('errors.passwordMismatch');
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    reset.mutate(
      { challengeId: params.challengeId, code: code.trim(), newPassword: password },
      {
        // Every refresh token is revoked server-side, so returning to Sign In
        // is the only correct destination.
        onSuccess: () =>
          navigation.reset({ index: 0, routes: [{ name: 'Auth', params: { screen: 'SignIn' } }] }),
      },
    );
  };

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <ScreenHeader title="" showBack />

      <View style={styles.header}>
        <Logo size={40} />
      </View>

      <Text variant="h1" align="center">
        {t('auth.resetTitle')}
      </Text>
      <Text variant="caption" color="secondary" align="center" style={styles.subtitle}>
        {t('auth.codeSentTo', { phone: params.phone })}
      </Text>

      <View style={styles.form}>
        <Input
          icon="keypad-outline"
          placeholder={t('auth.enterCode')}
          value={code}
          onChangeText={(v) => {
            setCode(v.replace(/\D/g, '').slice(0, 6));
            setErrors((e) => ({ ...e, code: '' }));
          }}
          error={errors.code || undefined}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          autoFocus
        />

        <Input
          icon="lock-closed-outline"
          placeholder={t('auth.newPassword')}
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            setErrors((e) => ({ ...e, password: '' }));
          }}
          error={errors.password || undefined}
          secure
          textContentType="newPassword"
        />

        {password.length > 0 ? (
          <View style={styles.strength}>
            <View style={[styles.meter, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {[1, 2, 3].map((step) => (
                <View
                  key={step}
                  style={[
                    styles.meterBar,
                    { backgroundColor: score >= step ? strengthColor : colors.bg.elevated },
                  ]}
                />
              ))}
            </View>
            <Text variant="micro" style={{ color: strengthColor }}>
              {t('auth.strength')}: {strengthLabel}
            </Text>
          </View>
        ) : null}

        <Input
          icon="lock-closed-outline"
          placeholder={t('auth.confirmPassword')}
          value={confirm}
          onChangeText={(v) => {
            setConfirm(v);
            setErrors((e) => ({ ...e, confirm: '' }));
          }}
          error={errors.confirm || undefined}
          secure
        />

        {reset.error ? (
          <Text variant="caption" color="danger" align="center">
            {messageFor(reset.error)}
          </Text>
        ) : null}

        <Button
          label={t('auth.updatePassword')}
          onPress={submit}
          loading={reset.isPending}
          style={styles.submit}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', paddingVertical: spacing.xl },
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.xl },
  form: { gap: spacing.sm },
  strength: { gap: spacing.xxs, paddingHorizontal: spacing.xxs },
  meter: { gap: spacing.xxs },
  meterBar: { flex: 1, height: 4, borderRadius: radius.pill },
  submit: { marginTop: spacing.md },
});
