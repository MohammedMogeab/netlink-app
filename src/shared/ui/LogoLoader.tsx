import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../../theme';
import { RIBBON, RIBBON_H, RIBBON_W, ribbonPoint } from './ribbonPoint';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Transparent variant of the mark, generated from the raster source. */
const MARK = require('../../../assets/brand/logo-mark-alpha.png');

const LENGTH = 1000;
/** Thick enough to fill the ribbon once the logo masks it. */
const FILL_WIDTH = 210;
const DOT = 16;
const TRACK = '#3C3C41';

/**
 * Fraction of the loop spent travelling. The remainder is a quick fade-out of
 * the trail so the next lap starts from an empty mark instead of snapping.
 */
const TRAVEL_END = 0.88;

export interface LogoLoaderProps {
  size?: number;
  /**
   * 0–1 pull progress. While provided the light tracks the pull rather than
   * looping, so the mark fills as the user drags.
   */
  progress?: number;
  /** Run the continuous loop (i.e. a refresh is in flight). */
  spinning?: boolean;
  /** Milliseconds per lap. */
  duration?: number;
}

/**
 * NetLink loading / refresh mark.
 *
 * The logo rests dark grey; everything the travelling dot has passed lights up
 * in the brand gradient, and the whole mark flares once on arrival.
 *
 * Masking is done with MaskedView rather than react-native-svg's <Mask>: an
 * <Image> inside an SVG mask does not composite correctly on Android and
 * renders as a blob.
 */
export function LogoLoader({
  size = 72,
  progress,
  spinning = true,
  duration = 1800,
}: LogoLoaderProps) {
  const lap = useSharedValue(0);
  const driven = progress != null;

  useEffect(() => {
    if (driven || !spinning) {
      cancelAnimation(lap);
      return;
    }
    lap.value = 0;
    lap.value = withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(lap);
  }, [driven, spinning, duration, lap]);

  // Pull progress, or -1 when the loop should drive instead. Passed as a plain
  // number so the worklets below close over a value, not a function — calling
  // helper closures from inside useAnimatedProps breaks dependency tracking and
  // the animation silently freezes.
  const pull = driven ? Math.min(Math.max(progress ?? 0, 0), 1) : -1;

  const trailProps = useAnimatedProps(() => {
    const clock = pull >= 0 ? pull * TRAVEL_END : lap.value;
    const travel = interpolate(clock, [0, TRAVEL_END], [0, 1], 'clamp');
    return {
      strokeDashoffset: LENGTH * (1 - travel),
      // Fades over the tail of the lap so the loop has no visible snap.
      opacity: pull >= 0 ? 1 : interpolate(clock, [TRAVEL_END, 1], [1, 0], 'clamp'),
    };
  });

  const dotProps = useAnimatedProps(() => {
    const clock = pull >= 0 ? pull * TRAVEL_END : lap.value;
    const travel = interpolate(clock, [0, TRAVEL_END], [0, 1], 'clamp');
    const p = ribbonPoint(travel);
    return {
      cx: p.x,
      cy: p.y,
      opacity: interpolate(clock, [0, 0.04, TRAVEL_END - 0.04, TRAVEL_END], [0, 1, 1, 0], 'clamp'),
    };
  });

  const height = size * (RIBBON_H / RIBBON_W);

  return (
    <View style={{ width: size, height }}>
      <MaskedView
        style={StyleSheet.absoluteFill}
        maskElement={
          <View style={styles.maskHost}>
            <Image source={MARK} style={styles.mark} resizeMode="cover" />
          </View>
        }
      >
        {/* Resting state: the road ahead. */}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: TRACK }]} />

        <Svg
          viewBox={`0 0 ${RIBBON_W} ${RIBBON_H}`}
          width="100%"
          height="100%"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id="netlinkLit" x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0" stopColor={colors.brand.ember} />
              <Stop offset="0.5" stopColor={colors.brand.flame} />
              <Stop offset="1" stopColor={colors.brand.gold} />
            </LinearGradient>
          </Defs>

          {/* Everything the dot has passed. Butt caps stop the fill running
              ahead of the dot. */}
          <AnimatedPath
            d={RIBBON}
            fill="none"
            stroke="url(#netlinkLit)"
            strokeWidth={FILL_WIDTH}
            strokeLinecap="butt"
            // @ts-expect-error — react-native-svg types omit pathLength.
            pathLength={LENGTH}
            strokeDasharray={LENGTH}
            animatedProps={trailProps}
          />

          <AnimatedCircle r={DOT} fill="#FFF6EC" animatedProps={dotProps} />
        </Svg>
      </MaskedView>
    </View>
  );
}

const styles = StyleSheet.create({
  // `cover` mirrors the SVG mask's `slice`, which is what lines the artwork
  // up with the authored ribbon path.
  maskHost: { flex: 1, backgroundColor: 'transparent' },
  mark: { width: '100%', height: '100%' },
});
