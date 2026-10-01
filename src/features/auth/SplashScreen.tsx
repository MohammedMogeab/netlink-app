import { useEffect } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { colors, spacing } from '../../theme';
import { Button, Screen, Text } from '../../shared/ui';
import { useSession } from '../../shared/store/session';

// The alpha variant. `logo-mark.png` has an opaque black field baked in, which
// renders as a black box on a dark background.
const MARK = require('../../../assets/brand/logo-mark-alpha.png');

export function SplashScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const hasSeenOnboarding = useSession((s) => s.hasSeenOnboarding);
  const hydrated = useSession((s) => s.hydrated);

  /**
   * Skip the marketing screens for returning users (FR-AUTH-02).
   *
   * Waits for `hydrated` first: a stored session is restored asynchronously, and
   * jumping to Sign In before that resolves would show the login form to
   * somebody who is already signed in — then yank it away a moment later.
   */
  useEffect(() => {
    if (!hydrated || !hasSeenOnboarding) return;
    navigation.reset({ index: 0, routes: [{ name: 'Auth', params: { screen: 'SignIn' } }] });
  }, [hydrated, hasSeenOnboarding, navigation]);

  return (
    <Screen edges={['top', 'bottom']}>
      <LinearGradient
        colors={['rgba(255,107,44,0.20)', 'transparent']}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.body}>
        <Animated.View entering={FadeIn.duration(600)} style={styles.brand}>
          <Image source={MARK} style={styles.mark} contentFit="contain" />
          <Text variant="h1" align="center" style={styles.wordmark}>
            Net<Text variant="h1" color="brand">Link</Text>
          </Text>
          <Text variant="caption" color="secondary" align="center">
            {t('common.tagline')}
          </Text>
        </Animated.View>
      </View>

      {/* Hidden until the stored session has been checked, so a returning user
          never sees "Get started" flash before their own home screen. */}
      {hydrated ? (
        <Animated.View entering={FadeInDown.delay(300).duration(500)} style={styles.actions}>
          <Button
            label={t('common.getStarted')}
            onPress={() => navigation.navigate('Auth', { screen: 'Onboarding' })}
          />
          <Button
            label={t('common.signIn')}
            variant="secondary"
            onPress={() => navigation.navigate('Auth', { screen: 'SignIn' })}
          />
        </Animated.View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  brand: { alignItems: 'center', gap: spacing.xs },
  mark: { width: 120, height: 120, marginBottom: spacing.md },
  wordmark: { letterSpacing: -1 },
  actions: { gap: spacing.sm, paddingBottom: spacing.xl },
});
