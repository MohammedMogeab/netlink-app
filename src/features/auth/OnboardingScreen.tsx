import { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, gutter, radius, spacing } from '../../theme';
import { Button, Screen, Text } from '../../shared/ui';
import { useSettings } from '../../shared/store/settings';
import { useSession } from '../../shared/store/session';

interface Highlight {
  icon: keyof typeof Ionicons.glyphMap;
  key: string;
}

const HIGHLIGHTS: Highlight[] = [
  { icon: 'flash', key: 'highSpeed' },
  { icon: 'shield-checkmark', key: 'secure' },
  { icon: 'globe-outline', key: 'wideCoverage' },
  { icon: 'infinite', key: 'oneAccount' },
];

const PAGES = ['one', 'two', 'three'] as const;

export function OnboardingScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const completeOnboarding = useSession((s) => s.completeOnboarding);
  // Persisted as well as set in memory. The session store is in-memory, so
  // before this the onboarding carousel appeared on EVERY launch.
  const rememberOnboarding = useSettings((s) => s.set);

  const isLast = page === PAGES.length - 1;

  const finish = () => {
    completeOnboarding();
    rememberOnboarding('hasSeenOnboarding', true);
    navigation.navigate('Auth', { screen: 'RoleSelect' });
  };

  const advance = () => {
    if (isLast) {
      finish();
      return;
    }
    scrollRef.current?.scrollTo({ x: width * (page + 1), animated: true });
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  return (
    <Screen padded={false} edges={['top', 'bottom']}>
      <LinearGradient
        colors={['rgba(255,107,44,0.18)', 'transparent']}
        style={StyleSheet.absoluteFill}
      />

      {!isLast ? (
        <Pressable onPress={finish} style={styles.skip} hitSlop={12} accessibilityRole="button">
          <Text variant="captionStrong" color="secondary">
            {t('common.skip')}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.skip} />
      )}

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        style={styles.pager}
      >
        {PAGES.map((pageKey) => (
          <View key={pageKey} style={[styles.page, { width }]}>
            <View style={styles.art}>
              <Ionicons
                name={
                  pageKey === 'one' ? 'earth' : pageKey === 'two' ? 'shield-checkmark' : 'wifi'
                }
                size={96}
                color={colors.brand.flame}
              />
            </View>

            <Text variant="h1" align="center">
              {t(`onboarding.${pageKey}.title`)}
            </Text>
            <Text variant="body" color="secondary" align="center" style={styles.body}>
              {t(`onboarding.${pageKey}.body`)}
            </Text>

            {pageKey === 'two' ? (
              <View style={styles.grid}>
                {HIGHLIGHTS.map((h) => (
                  <View key={h.key} style={styles.tile}>
                    <Ionicons name={h.icon} size={24} color={colors.brand.flame} />
                    <Text variant="captionStrong" align="center">
                      {t(`onboarding.two.${h.key}`)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {PAGES.map((p, i) => (
            <View key={p} style={[styles.dot, i === page && styles.dotActive]} />
          ))}
        </View>
        <Button label={isLast ? t('common.getStarted') : t('common.next')} onPress={advance} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  skip: { alignSelf: 'flex-end', padding: spacing.md, minHeight: 44 },
  pager: { flex: 1 },
  page: {
    paddingHorizontal: gutter,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  art: {
    width: 180,
    height: 180,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  body: { maxWidth: 320 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.lg,
    justifyContent: 'center',
  },
  tile: {
    width: '46%',
    aspectRatio: 1.6,
    borderRadius: radius.lg,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  footer: { paddingHorizontal: gutter, paddingBottom: spacing.xl, gap: spacing.lg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.elevated,
  },
  dotActive: { width: 20, backgroundColor: colors.brand.flame },
});
