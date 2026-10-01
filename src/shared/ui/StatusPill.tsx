import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../../theme';
import { Text } from './Text';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'brand' | 'neutral';

export interface StatusPillProps {
  label: string;
  tone?: StatusTone;
  /** Paired with colour so status is never conveyed by colour alone (NFR-A11Y-05). */
  icon?: keyof typeof Ionicons.glyphMap;
}

const TONE_FILL: Record<StatusTone, string> = {
  success: colors.tint.success,
  warning: colors.tint.warning,
  danger: colors.tint.danger,
  info: colors.tint.info,
  brand: colors.tint.brand,
  neutral: colors.bg.raised,
};

const TONE_TEXT: Record<StatusTone, string> = {
  success: colors.status.success,
  warning: colors.status.warning,
  danger: colors.status.danger,
  info: colors.status.info,
  brand: colors.brand.flame,
  neutral: colors.text.secondary,
};

export function StatusPill({ label, tone = 'neutral', icon }: StatusPillProps) {
  return (
    <View style={[styles.pill, { backgroundColor: TONE_FILL[tone] }]}>
      {icon ? <Ionicons name={icon} size={12} color={TONE_TEXT[tone]} /> : null}
      <Text variant="micro" style={{ color: TONE_TEXT[tone] }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
});
