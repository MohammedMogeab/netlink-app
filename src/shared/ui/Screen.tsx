import { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { colors, gutter, radius, spacing } from '../../theme';
import { useIsRTL } from '../i18n/useIsRTL';

export interface ScreenProps {
  children: React.ReactNode;
  /** Pinned above the scroll area — stays put while content scrolls under it. */
  header?: React.ReactNode;
  scroll?: boolean;
  /** Turn off to lay out edge-to-edge content yourself. */
  padded?: boolean;
  edges?: readonly Edge[];
  /** Extra bottom space so content clears the floating tab bar. */
  tabBarInset?: boolean;
  refreshControl?: React.ComponentProps<typeof ScrollView>['refreshControl'];
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Height of the floating tab bar plus its inset, so content clears it fully. */
export const TAB_BAR_CLEARANCE = 128;

/** Hide the hint once the user is this close to the end. */
const NEAR_BOTTOM = 80;

export function Screen({
  children,
  header,
  scroll = false,
  padded = true,
  edges = ['top'],
  tabBarInset = false,
  refreshControl,
  contentStyle,
  testID,
}: ScreenProps) {
  const isRTL = useIsRTL();
  const scrollRef = useRef<ScrollView>(null);
  const [viewportH, setViewportH] = useState(0);
  const [contentH, setContentH] = useState(0);
  const [offset, setOffset] = useState(0);

  const inner: StyleProp<ViewStyle> = [
    padded && { paddingHorizontal: gutter },
    tabBarInset && { paddingBottom: TAB_BAR_CLEARANCE },
    contentStyle,
  ];

  const hasMoreBelow = contentH - viewportH - offset > NEAR_BOTTOM;

  const scrollDown = () => {
    scrollRef.current?.scrollTo({ y: offset + viewportH * 0.8, animated: true });
  };

  return (
    <SafeAreaView style={styles.root} edges={edges} testID={testID}>
      {header ? (
        <View style={[styles.header, padded && { paddingHorizontal: gutter }]}>{header}</View>
      ) : null}

      {scroll ? (
        <View style={styles.flex} onLayout={(e: LayoutChangeEvent) => setViewportH(e.nativeEvent.layout.height)}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[styles.scrollContent, inner]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={refreshControl}
            scrollEventThrottle={32}
            onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) =>
              setOffset(e.nativeEvent.contentOffset.y)
            }
            onContentSizeChange={(_, h) => setContentH(h)}
          >
            {children}
          </ScrollView>

          {hasMoreBelow ? (
            <Animated.View
              entering={FadeIn.duration(180)}
              exiting={FadeOut.duration(180)}
              style={[
                styles.hint,
                { bottom: tabBarInset ? TAB_BAR_CLEARANCE - spacing.xxl : spacing.xs },
              ]}
            >
              <Pressable
                onPress={scrollDown}
                accessibilityRole="button"
                accessibilityLabel="Scroll down"
                hitSlop={8}
                style={styles.hintButton}
              >
                <Ionicons name="chevron-down" size={20} color={colors.brand.flame} />
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      ) : (
        <View style={[styles.flex, inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg.base },
  header: { backgroundColor: colors.bg.base },
  flex: { flex: 1 },
  scrollContent: { paddingBottom: spacing.xxl, flexGrow: 1 },
  // Centred so it lands in the gap between cards rather than over a value.
  hint: { position: 'absolute', alignSelf: 'center' },
  hintButton: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.elevated,
    borderWidth: 1,
    borderColor: colors.border.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
