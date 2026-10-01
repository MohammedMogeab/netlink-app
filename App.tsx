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
  return <RootNavigator />;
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

  useEffect(() => {
    initI18n();
    setI18nReady(true);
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
          </View>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
