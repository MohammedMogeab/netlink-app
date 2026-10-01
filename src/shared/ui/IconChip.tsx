import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '../../theme';
import type { StatusTone } from './StatusPill';

export interface IconChipProps {
  name: keyof typeof Ionicons.glyphMap;
  tone?: StatusTone;
  size?: number;
  /** Solid fill instead of a translucent tint. */
  solid?: boolean;
}

const TINT: Record<StatusTone, string> = {
  success: colors.tint.success,
  warning: colors.tint.warning,
  danger: colors.tint.danger,
  info: colors.tint.info,
  brand: colors.tint.brand,
  neutral: colors.bg.elevated,
};

const SOLID: Record<StatusTone, string> = {
  success: colors.status.success,
  warning: colors.status.warning,
  danger: colors.status.danger,
  info: colors.status.info,
  brand: colors.brand.flame,
  neutral: colors.bg.elevated,
};

export function IconChip({ name, tone = 'brand', size = 44, solid = false }: IconChipProps) {
  return (
    <View
      style={[
        styles.chip,
        {
          width: size,
          height: size,
          borderRadius: radius.pill,
          backgroundColor: solid ? SOLID[tone] : TINT[tone],
        },
      ]}
    >
      <Ionicons
        name={name}
        size={size * 0.45}
        color={solid ? colors.text.onBrand : SOLID[tone]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { alignItems: 'center', justifyContent: 'center' },
});
