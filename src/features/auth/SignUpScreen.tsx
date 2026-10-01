import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { spacing } from '../../theme';
import { Button, Input, Logo, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useSession } from '../../shared/store/session';
import { useRegister } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { toE164Yemen } from '../../shared/utils/format';

export function SignUpScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const pendingRole = useSession((s) => s.pendingRole);
  const register = useRegister();
  const messageFor = useErrorMessage();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const next: Record<string, string> = {};
    if (!fullName.trim()) next.fullName = t('errors.required');
    if (!toE164Yemen(phone)) next.phone = t('errors.invalidPhone');
    if (password.length < 8) next.password = t('errors.passwordTooShort');
    if (password !== confirm) next.confirm = t('errors.passwordMismatch');
    if (pendingRole === 'supplier' && !businessName.trim()) {
      next.businessName = t('errors.required');
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  /**
   * Registration only creates a *pending* account; it does not exist until the
   * OTP is verified (API §3.1), so this navigates rather than signing in.
   */
  const handleSubmit = () => {
    if (!validate()) return;
    const e164 = toE164Yemen(phone) as string;

    register.mutate(
      {
        fullName: fullName.trim(),
        phone: e164,
        password,
        role: pendingRole,
        ...(pendingRole === 'supplier' ? { businessName: businessName.trim() } : {}),
      },
      {
        onSuccess: (challenge) =>
          navigation.navigate('Auth', {
            screen: 'OtpVerify',
            params: { phone: e164, challengeId: challenge.challengeId },
          }),
        // Field-level failures from the server land on the right input.
        onError: (error) => {
          const details = (error as { details?: Record<string, string> }).details;
          if (details) setErrors((prev) => ({ ...prev, ...details }));
        },
      },
    );
  };

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <ScreenHeader title="" showBack />

      <View style={styles.header}>
        <Logo size={32} />
      </View>

      <Text variant="h1" align="center">
        {t('auth.createAccount')}
      </Text>
      <Text variant="caption" color="secondary" align="center" style={styles.subtitle}>
        {t('auth.createSubtitle')}
      </Text>

      <View style={styles.form}>
        <Input
          icon="person-outline"
          placeholder={t('auth.fullName')}
          value={fullName}
          onChangeText={setFullName}
          error={errors.fullName}
          textContentType="name"
        />
        <Input
          icon="call-outline"
          placeholder={t('auth.phone')}
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
        />

        {pendingRole === 'supplier' ? (
          <Input
            icon="briefcase-outline"
            placeholder={t('auth.businessName')}
            value={businessName}
            onChangeText={setBusinessName}
            error={errors.businessName}
          />
        ) : null}

        <Input
          icon="lock-closed-outline"
          placeholder={t('auth.password')}
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secure
          textContentType="newPassword"
        />
        <Input
          icon="lock-closed-outline"
          placeholder={t('auth.confirmPassword')}
          value={confirm}
          onChangeText={setConfirm}
          error={errors.confirm}
          secure
        />

        {register.error ? (
          <Text variant="caption" color="danger" align="center">
            {messageFor(register.error)}
          </Text>
        ) : null}

        <Button
          label={t('auth.createAccount')}
          onPress={handleSubmit}
          loading={register.isPending}
          style={styles.submit}
        />

        <Text variant="micro" color="tertiary" align="center" style={styles.terms}>
          {t('auth.terms')}
        </Text>
      </View>

      <View style={styles.footer}>
        <Text variant="caption" color="secondary">
          {t('auth.haveAccount')}{' '}
        </Text>
        <Pressable
          hitSlop={8}
          accessibilityRole="button"
          onPress={() => navigation.navigate('Auth', { screen: 'SignIn' })}
        >
          <Text variant="captionStrong" color="brand">
            {t('common.signIn')}
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', paddingVertical: spacing.md },
  subtitle: { marginTop: spacing.xxs, marginBottom: spacing.lg },
  form: { gap: spacing.sm },
  submit: { marginTop: spacing.xs },
  terms: { marginTop: spacing.xs, paddingHorizontal: spacing.md },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xl,
  },
});
