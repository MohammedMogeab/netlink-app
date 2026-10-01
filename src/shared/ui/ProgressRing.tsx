import { View, StyleSheet } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { colors } from '../../theme';
import { Text } from './Text';

export interface ProgressRingProps {
  /** 0–1. Values outside the range are clamped. */
  progress: number;
  size?: number;
  thickness?: number;
  label?: string;
  tone?: 'brand' | 'warning' | 'danger';
}

const TRACK = 'rgba(255,255,255,0.10)';

export function ProgressRing({
  progress,
  size = 76,
  thickness = 6,
  label,
  tone = 'brand',
}: ProgressRingProps) {
  const clamped = Math.min(Math.max(progress, 0), 1);
  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;
  const center = size / 2;

  const solid = tone === 'brand' ? undefined : colors.status[tone];

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="ringGradient" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.brand.gold} />
            <Stop offset="1" stopColor={colors.brand.ember} />
          </LinearGradient>
        </Defs>
        <Circle cx={center} cy={center} r={r} stroke={TRACK} strokeWidth={thickness} fill="none" />
        <Circle
          cx={center}
          cy={center}
          r={r}
          stroke={solid ?? 'url(#ringGradient)'}
          strokeWidth={thickness}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>
      {label ? (
        <View style={[StyleSheet.absoluteFill, styles.labelBox]}>
          <Text variant="captionStrong" align="center">
            {label}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  labelBox: { alignItems: 'center', justifyContent: 'center' },
});
