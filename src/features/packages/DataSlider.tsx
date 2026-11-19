import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  type SharedValue,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { colors, radius, spacing } from '../../theme';
import { Text } from '../../shared/ui';
import { formatData } from '../../shared/utils/format';

/**
 * Bar heights, 0–1. Fixed rather than random so the shape is stable across
 * renders — it reads as a distribution, which is the point of the histogram.
 */
const BARS = [
  0.22, 0.3, 0.26, 0.38, 0.34, 0.46, 0.55, 0.48, 0.62, 0.7, 0.66, 0.78, 0.9, 0.84, 1, 0.92, 0.8,
  0.72, 0.64, 0.58, 0.44, 0.36, 0.3, 0.24,
];

const TRACK_H = 4;
const HANDLE = 28;
const BAR_AREA = 76;

export interface DataSliderProps {
  choices: number[];
  value: number;
  onChange: (next: number) => void;

  /**
   * How a value is written on the pill and under the ends of the track.
   *
   * Defaults to formatData because this began as the data picker and that is
   * still what it mostly is. The duration picker is the same control over a
   * different unit, and a second copy of the gesture handling, the spring and
   * the lit-bar maths would be a second place for them to drift.
   */
  format?: (value: number) => { value: string; unit: string };
}

/**
 * Discrete data picker drawn as a histogram with a draggable handle.
 *
 * The handle snaps to the available package sizes rather than sliding freely —
 * the catalogue is a fixed set, so a continuous value would be a lie.
 *
 * Orientation stays low-to-high left-to-right in both languages: that is the
 * convention for magnitude sliders even in RTL layouts.
 */
export function DataSlider({
  choices,
  value,
  onChange,
  format = formatData,
}: DataSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);

  const index = Math.max(choices.indexOf(value), 0);
  const steps = Math.max(choices.length - 1, 1);

  const usable = Math.max(trackWidth - HANDLE, 1);
  const stepWidth = usable / steps;

  // Position of the handle's left edge.
  const x = useSharedValue(0);
  const dragging = useSharedValue(false);
  const startX = useSharedValue(0);

  // Keep the handle in step with external changes and with layout.
  //
  // Must run in an effect, not during render: touching a shared value while
  // React is rendering is unsafe and Reanimated drops or stales the update.
  const target = index * stepWidth;
  useEffect(() => {
    if (dragging.value) return;
    if (Math.abs(x.value - target) < 0.5) return;
    x.value = withSpring(target, { damping: 18, stiffness: 180 });
  }, [target, dragging, x]);

  const commit = (nextIndex: number) => {
    const clamped = Math.min(Math.max(nextIndex, 0), choices.length - 1);
    if (choices[clamped] === value) return;
    void Haptics.selectionAsync();
    onChange(choices[clamped]);
  };

  const pan = Gesture.Pan()
    .onBegin(() => {
      dragging.value = true;
      startX.value = x.value;
    })
    .onUpdate((e) => {
      const next = Math.min(Math.max(startX.value + e.translationX, 0), usable);
      x.value = next;
      runOnJS(commit)(Math.round(next / stepWidth));
    })
    .onFinalize(() => {
      const snapped = Math.round(x.value / stepWidth);
      x.value = withSpring(snapped * stepWidth, { damping: 18, stiffness: 180 });
      dragging.value = false;
    });

  const handleStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { scale: dragging.value ? 1.15 : 1 }],
  }));

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: x.value + HANDLE / 2,
  }));

  // Centre of the handle, used to decide which bars are lit.
  const centre = useDerivedValue(() => x.value + HANDLE / 2);

  const shown = format(value);

  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.pillRow, pillStyle]}>
        <LinearGradient
          colors={[...colors.brand.gradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.pill}
        >
          <Text variant="captionStrong" color="onBrand">
            {shown.value} {shown.unit}
          </Text>
        </LinearGradient>
      </Animated.View>

      <View style={styles.bars} pointerEvents="none">
        {BARS.map((h, i) => (
          <Bar key={i} height={h} index={i} total={BARS.length} centre={centre} width={trackWidth} />
        ))}
      </View>

      <View style={styles.trackArea} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
        <View style={styles.track} />
        <Animated.View style={[styles.fill, fillStyle]}>
          <LinearGradient
            colors={[...colors.brand.gradient]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>

        <GestureDetector gesture={pan}>
          <Animated.View style={[styles.handle, handleStyle]} hitSlop={16} />
        </GestureDetector>
      </View>

      <View style={styles.bounds}>
        <Text variant="micro" color="tertiary">
          {format(choices[0]).value} {format(choices[0]).unit}
        </Text>
        <Text variant="micro" color="tertiary">
          {format(choices[choices.length - 1]).value}{' '}
          {format(choices[choices.length - 1]).unit}
        </Text>
      </View>
    </View>
  );
}

/** One histogram bar. Lights up once the handle passes its centre. */
function Bar({
  height,
  index,
  total,
  centre,
  width,
}: {
  height: number;
  index: number;
  total: number;
  centre: SharedValue<number>;
  width: number;
}) {
  const position = width > 0 ? ((index + 0.5) / total) * width : 0;

  const style = useAnimatedStyle(() => {
    const lit = position <= centre.value;
    return {
      backgroundColor: lit ? colors.brand.flame : colors.bg.elevated,
      opacity: lit ? 1 : 0.7,
    };
  });

  return <Animated.View style={[styles.bar, { height: BAR_AREA * height }, style]} />;
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  pillRow: { width: HANDLE, alignItems: 'center' },
  pill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radius.pill,
    minWidth: 68,
    alignItems: 'center',
  },
  bars: {
    height: BAR_AREA,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  bar: { flex: 1, marginHorizontal: 1.5, borderRadius: radius.pill },
  trackArea: { height: HANDLE, justifyContent: 'center', marginTop: spacing.sm },
  track: {
    height: TRACK_H,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.elevated,
  },
  fill: {
    position: 'absolute',
    left: 0,
    height: TRACK_H,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  handle: {
    position: 'absolute',
    left: 0,
    width: HANDLE,
    height: HANDLE,
    borderRadius: radius.pill,
    backgroundColor: colors.text.primary,
    borderWidth: 3,
    borderColor: colors.brand.flame,
  },
  bounds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xxs },
});
