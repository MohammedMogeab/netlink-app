import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { spacing } from '../../theme';
import { Button, Input, Logo, Screen, Text } from '../../shared/ui';
import { isChallenge, useLogin } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { toE164Yemen } from '../../shared/utils/format';

export function SignInScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const login = useLogin();
  const messageFor = useErrorMessage();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSignIn = () => {
    const phone = toE164Yemen(identifier);
    if (!phone) {
      setLocalError(t('errors.invalidPhone'));
      return;
    }
    setLocalError(null);

    login.mutate(
      { phone, password },
      {
        onSuccess: (result) => {
          // A trusted device gets a session outright; anything else has to pass
          // an OTP first. The navigator swaps stacks on its own once the
          // session store holds a user, so there is nothing to do in that case.
          if (isChallenge(result)) {
            navigation.navigate('Auth', {
              screen: 'OtpVerify',
              params: { phone, challengeId: result.challengeId },
            });
          }
        },
      },
    );
  };

  const error = localError ?? messageFor(login.error);

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Logo size={32} />
      </View>

      <Text variant="h1" align="center">
        {t('auth.welcomeBack')}
      </Text>
      <Text variant="caption" color="secondary" align="center" style={styles.subtitle}>
        {t('auth.signInSubtitle')}
      </Text>

      <View style={styles.form}>
        <Input
          icon="call-outline"
          placeholder={t('auth.phone')}
          value={identifier}
          // Clears the previous failure as soon as they start correcting it;
          // leaving it up next to a now-valid number reads as still broken.
          onChangeText={(value) => {
            setIdentifier(value);
            setLocalError(null);
            login.reset();
          }}
          autoCapitalize="none"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
        />
        <Input
          icon="lock-closed-outline"
          placeholder={t('auth.password')}
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            login.reset();
          }}
          secure
          textContentType="password"
        />

        <Pressable
          style={styles.forgot}
          hitSlop={8}
          accessibilityRole="button"
          onPress={() => navigation.navigate('Auth', { screen: 'ForgotPassword' })}
        >
          <Text variant="caption" color="brand">
            {t('auth.forgotPassword')}
          </Text>
        </Pressable>

        {error ? (
          <Text variant="caption" color="danger" align="center">
            {error}
          </Text>
        ) : null}

        <Button label={t('common.signIn')} onPress={handleSignIn} loading={login.isPending} />
      </View>

      {/*
        Three social buttons stood here — Google, Apple and phone — under an
        "or continue with" divider. None of them ever had an onPress.

        Removed rather than wired up. Google sign-in cannot replace anything
        on this screen: the account IS the phone number, because cards, RADIUS
        sessions and supplier contact matching all hang off it. Google gives
        an email and a name, neither of which identifies a NetLink customer,
        so the phone and the SMS code would both still be required. It would
        add a step rather than remove one.

        If the goal is to stop people typing passwords, the cheaper answer is
        already half-built: /v1/auth/otp/verify exists for registration and
        password reset, and extending it to login gives passwordless sign-in
        with no Google account needed, no native module, and no obligation to
        add Sign in with Apple the day an iOS build exists.
      */}

      <View style={styles.footer}>
        <Text variant="caption" color="secondary">
          {t('auth.noAccount')}{' '}
        </Text>
        <Pressable
          hitSlop={8}
          accessibilityRole="button"
          onPress={() => navigation.navigate('Auth', { screen: 'RoleSelect' })}
        >
          <Text variant="captionStrong" color="brand">
            {t('common.signUp')}
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', paddingVertical: spacing.xl },
  subtitle: { marginTop: spacing.xxs, marginBottom: spacing.xl },
  form: { gap: spacing.sm },
  forgot: { alignSelf: 'flex-end', paddingVertical: spacing.xxs },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xxl,
  },
});
