import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '../../theme';

export interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  /** `raised` sits on top of another card. */
  tone?: 'surface' | 'raised';
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

export function Card({
  children,
  onPress,
  tone = 'surface',
  padded = true,
  style,
  accessibilityLabel,
  testID,
}: CardProps) {
  const boxStyle = [
    styles.base,
    tone === 'raised' ? styles.raised : styles.surface,
    padded && styles.padded,
    style,
  ];

  if (!onPress) {
    return (
      <View style={boxStyle} testID={testID}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [...boxStyle, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    overflow: 'hidden',
  },
  surface: { backgroundColor: colors.bg.surface },
  raised: { backgroundColor: colors.bg.raised },
  padded: { padding: spacing.md },
  pressed: { opacity: 0.7 },
});
