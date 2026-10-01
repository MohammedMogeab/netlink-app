import { useEffect } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { colors, radius, spacing } from '../../theme';
import { Button } from './Button';
import { Text } from './Text';
import { useReducedMotion } from '../hooks/useReducedMotion';

const MARK = require('../../../assets/brand/logo-mark-alpha.png');

const PARTICLE_COUNT = 28;
const BURST_MS = 1800;

const CONFETTI_COLORS = [
  colors.brand.gold,
  colors.brand.flame,
  colors.brand.ember,
  colors.status.success,
  colors.text.primary,
];

interface Particle {
  angle: number;
  distance: number;
  spin: number;
  delay: number;
  size: number;
  color: string;
  round: boolean;
}

/**
 * Deterministic per index, so the burst looks scattered but never re-randomises
 * mid-animation or differs between renders.
 */
function makeParticles(count: number): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const golden = i * 2.399963; // golden-angle spread avoids clumping
    const jitter = ((i * 37) % 11) / 11;
    return {
      angle: golden + jitter,
      distance: 120 + ((i * 53) % 90),
      spin: (i % 2 === 0 ? 1 : -1) * (180 + ((i * 71) % 360)),
      delay: (i % 6) * 40,
      size: 7 + ((i * 13) % 7),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      round: i % 3 === 0,
    };
  });
}

const PARTICLES = makeParticles(PARTICLE_COUNT);

export interface SuccessCelebrationProps {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

/**
 * Celebratory success state: a confetti burst behind the NetLink mark.
 *
 * Built with Reanimated rather than a rendered video — it has to adapt to any
 * screen size, and a two-second moment should not ship as a media file.
 */
export function SuccessCelebration({
  title,
  message,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: SuccessCelebrationProps) {
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();

  const burst = useSharedValue(0);
  const pop = useSharedValue(0);
  const glow = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      burst.value = 1;
      pop.value = 1;
      glow.value = 0.6;
      return;
    }

    pop.value = withSpring(1, { damping: 11, mass: 0.7, stiffness: 140 });
    burst.value = withTiming(1, {
      duration: BURST_MS,
      easing: Easing.out(Easing.cubic),
    });
    // One warm pulse behind the mark as it lands.
    glow.value = withSequence(
      withTiming(1, { duration: 320 }),
      withTiming(0.55, { duration: 900 }),
    );
  }, [reduced, burst, pop, glow]);

  const markStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(pop.value, [0, 1], [0.4, 1]) }],
    opacity: interpolate(pop.value, [0, 0.4, 1], [0, 1, 1]),
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value,
    transform: [{ scale: interpolate(glow.value, [0, 1], [0.8, 1.15]) }],
  }));

  return (
    <View style={styles.root}>
      <View style={styles.stage} pointerEvents="none">
        <Animated.View style={[styles.glowWrap, glowStyle]} pointerEvents="none">
          {/* Concentric rings fake a radial falloff; a linear gradient clipped
              to a circle reads as a hard dome instead of a glow. */}
          <View style={[styles.glowRing, styles.glowOuter]} />
          <View style={[styles.glowRing, styles.glowMid]} />
          <View style={[styles.glowRing, styles.glowInner]} />
        </Animated.View>

        {!reduced
          ? PARTICLES.map((p, i) => (
              <Confetti key={i} particle={p} progress={burst} maxSpread={width * 0.45} />
            ))
          : null}

        <Animated.View style={[styles.markWrap, markStyle]}>
          <Image source={MARK} style={styles.mark} contentFit="contain" />
        </Animated.View>
      </View>

      <Animated.View entering={reduced ? undefined : FadeInDown.delay(260).duration(420)}>
        <Text variant="h2" align="center">
          {title}
        </Text>
        {message ? (
          <Text variant="caption" color="secondary" align="center" style={styles.message}>
            {message}
          </Text>
        ) : null}
      </Animated.View>

      {actionLabel && onAction ? (
        <Animated.View
          entering={reduced ? undefined : FadeInDown.delay(400).duration(420)}
          style={styles.actions}
        >
          <Button label={actionLabel} onPress={onAction} />
          {secondaryLabel && onSecondary ? (
            <Button label={secondaryLabel} variant="secondary" onPress={onSecondary} />
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** One confetti piece. All pieces share a single driver for cheapness. */
function Confetti({
  particle,
  progress,
  maxSpread,
}: {
  particle: Particle;
  progress: SharedValue<number>;
  maxSpread: number;
}) {
  const style = useAnimatedStyle(() => {
    // Delay is folded into the driver so every piece shares one animation.
    // Dividing by the *remaining* time is what guarantees a delayed piece still
    // reaches 1 — otherwise it stops short and freezes visible mid-flight.
    const span = BURST_MS - particle.delay;
    const local = Math.min(
      Math.max((progress.value * BURST_MS - particle.delay) / span, 0),
      1,
    );

    const travel = Math.min(particle.distance, maxSpread);
    const x = Math.cos(particle.angle) * travel * local;
    // Outward, then gravity pulls it down — reads as a real burst.
    const y = Math.sin(particle.angle) * travel * local + 260 * local * local;

    return {
      opacity: interpolate(local, [0, 0.12, 0.75, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: x },
        { translateY: y },
        { rotate: `${particle.spin * local}deg` },
        { scale: interpolate(local, [0, 0.2, 1], [0.4, 1, 0.8]) },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.confetti,
        {
          width: particle.size,
          height: particle.round ? particle.size : particle.size * 1.8,
          borderRadius: particle.round ? particle.size : 2,
          backgroundColor: particle.color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', paddingVertical: spacing.xxl },
  stage: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  glowRing: { position: 'absolute', borderRadius: radius.pill },
  glowOuter: {
    width: 220,
    height: 220,
    backgroundColor: 'rgba(255,107,44,0.08)',
  },
  glowMid: {
    width: 168,
    height: 168,
    backgroundColor: 'rgba(255,107,44,0.12)',
  },
  glowInner: {
    width: 120,
    height: 120,
    backgroundColor: 'rgba(255,107,44,0.18)',
  },
  markWrap: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center' },
  mark: { width: '100%', height: '100%' },
  confetti: { position: 'absolute' },
  message: { marginTop: spacing.xs, maxWidth: 300 },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.xl },
});
