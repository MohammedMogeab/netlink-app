import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { spacing } from '../../theme';
import { Button, Input, Logo, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useForgotPassword } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { toE164Yemen } from '../../shared/utils/format';

/** Step one of password recovery: identify the account by phone (SRS FR-AUTH-11). */
export function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const forgot = useForgotPassword();
  const messageFor = useErrorMessage();

  const [phone, setPhone] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  /**
   * The server answers identically whether or not the number is registered, so
   * this always advances — telling the caller which numbers exist would be an
   * account-enumeration hole (API §3.6).
   */
  const submit = () => {
    const normalised = toE164Yemen(phone);
    if (!normalised) {
      setLocalError(t('errors.invalidPhone'));
      return;
    }
    setLocalError(null);

    forgot.mutate(normalised, {
      onSuccess: (challenge) =>
        navigation.navigate('Auth', {
          screen: 'ResetPassword',
          params: { phone: normalised, challengeId: challenge.challengeId },
        }),
    });
  };

  const error = localError ?? messageFor(forgot.error);
  const submitting = forgot.isPending;

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <ScreenHeader title="" showBack />

      <View style={styles.header}>
        <Logo size={40} />
      </View>

      <Text variant="h1" align="center">
        {t('auth.forgotTitle')}
      </Text>
      <Text variant="caption" color="secondary" align="center" style={styles.subtitle}>
        {t('auth.forgotSubtitle')}
      </Text>

      <Input
        icon="call-outline"
        placeholder={t('auth.phone')}
        value={phone}
        onChangeText={(v) => {
          setPhone(v);
          setLocalError(null);
          forgot.reset();
        }}
        error={error ?? undefined}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoFocus
      />

      <Button label={t('auth.sendCode')} onPress={submit} loading={submitting} style={styles.submit} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', paddingVertical: spacing.xl },
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.xxl },
  submit: { marginTop: spacing.lg },
});
