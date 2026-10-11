import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DarkTheme, type Theme } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';

import { colors } from './src/theme';
import { LockScreen } from './src/features/auth/LockScreen';
import { useAppLock } from './src/shared/auth/useAppLock';
import { useSettings } from './src/shared/store/settings';
import { usePushRegistration } from './src/shared/push/usePush';
import { useSession } from './src/shared/store/session';
import { initI18n } from './src/shared/i18n';
import { RootNavigator } from './src/app/navigation/RootNavigator';
import { queryClient } from './src/shared/data';
import { useSessionBootstrap } from './src/shared/data/useAuth';

void SplashScreen.preventAutoHideAsync();

const navTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg.base,
    card: colors.bg.surface,
    text: colors.text.primary,
    primary: colors.brand.flame,
    border: colors.border.subtle,
  },
};

/**
 * Restores the stored session before the navigator decides which stack to
 * show. Separate component so the hook sits inside the query provider.
 */
function Session() {
  useSessionBootstrap();

  // Registers this phone for push once somebody is signed in — never before,
  // because the permission prompt on first open is the one people deny, and
  // on Android 13+ a denial is close to permanent.
  usePushRegistration();

  return <RootNavigator />;
}

/**
 * Covers the app while the biometric lock is engaged.
 *
 * Its own component so the lock state does not re-render the navigator on
 * every AppState change — switching apps is frequent and remounting the
 * whole tree for it would be visible.
 */
function AppLockGate() {
  const { locked, unlock, checking, unavailable } = useAppLock();
  if (!locked) return null;
  return <LockScreen onRetry={() => void unlock()} checking={checking} unavailable={unavailable} />;
}

export default function App() {
  const [i18nReady, setI18nReady] = useState(false);


  // Loaded for their side effect only — see the note on onLayout below.
  useFonts({
    Inter_400Regular: Inter_400Regular,
    Inter_500Medium: Inter_500Medium,
    Inter_600SemiBold: Inter_600SemiBold,
    Inter_700Bold: Inter_700Bold,
    PlexArabic_400Regular: IBMPlexSansArabic_400Regular,
    PlexArabic_500Medium: IBMPlexSansArabic_500Medium,
    PlexArabic_600SemiBold: IBMPlexSansArabic_600SemiBold,
    PlexArabic_700Bold: IBMPlexSansArabic_700Bold,
  });

  // Preferences first, then the language.
  //
  // The order is the point. initI18n decides the language ONCE — it returns
  // early if i18next is already initialised — so it has to be told the stored
  // choice before it picks, not corrected afterwards. Correcting it afterwards
  // is what a flash of the wrong language looks like.
  //
  // A customer who has never opened Settings has no stored choice, and that is
  // the normal case: initI18n falls back to detectLanguage(), so a handset in
  // the USA opens in English and one in the Gulf opens in Arabic without
  // anybody touching anything.
  //
  // The biometric lock depends on this too — useAppLock waits for `loaded`
  // rather than acting on the default of false, or the app would flash into
  // view before locking.
  useEffect(() => {
    void (async () => {
      await useSettings.getState().load();

      const { language, hasSeenOnboarding } = useSettings.getState();
      initI18n(language ?? undefined);

      // The session store is in-memory and the navigator reads onboarding from
      // it, so the stored value has to be put back or the carousel shows on
      // every launch — which is what it did.
      if (hasSeenOnboarding) useSession.getState().completeOnboarding();

      setI18nReady(true);
    })();
  }, []);

  // Rendering never waits on fonts. A font that fails to load should degrade
  // to the system typeface, not leave the user staring at a blank screen.
  const onLayout = useCallback(() => {
    if (i18nReady) void SplashScreen.hideAsync();
  }, [i18nReady]);

  if (!i18nReady) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <View style={{ flex: 1, backgroundColor: colors.bg.base }} onLayout={onLayout}>
            <StatusBar style="light" />
            <NavigationContainer theme={navTheme}>
              <Session />
            </NavigationContainer>
            {/* Over the navigator, not inside it. A lock you navigate TO can
                be navigated away from — by a deep link, by the Android back
                button, by a stale navigation action still in flight. */}
            <AppLockGate />
          </View>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
