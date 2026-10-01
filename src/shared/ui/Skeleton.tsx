import { useEffect } from 'react';
import { StyleSheet, type DimensionValue } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors, radius } from '../../theme';
import { useReducedMotion } from '../hooks/useReducedMotion';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
}

/**
 * Placeholder for network-bound regions. Used instead of a blocking spinner
 * so the user always sees layout immediately (FR-HOME-12).
 */
export function Skeleton({ width = '100%', height = 16, borderRadius = radius.sm }: SkeletonProps) {
  const reduced = useReducedMotion();
  const shimmer = useSharedValue(0.4);

  useEffect(() => {
    if (reduced) return;
    shimmer.value = withRepeat(withTiming(0.8, { duration: 900 }), -1, true);
  }, [reduced, shimmer]);

  const animated = useAnimatedStyle(() => ({ opacity: reduced ? 0.5 : shimmer.value }));

  return <Animated.View style={[styles.block, { width, height, borderRadius }, animated]} />;
}

const styles = StyleSheet.create({
  block: { backgroundColor: colors.bg.elevated },
});
