import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, control, fontFamily, radius, spacing, typography } from '../../theme';
import { useIsRTL } from '../i18n/useIsRTL';
import { Text } from './Text';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  error?: string;
  /** Renders a visibility toggle and masks input. */
  secure?: boolean;
}

export function Input({ label, icon, error, secure = false, ...rest }: InputProps) {
  const isRTL = useIsRTL();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secure);

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="caption" color="secondary" style={styles.label}>
          {label}
        </Text>
      ) : null}

      <View
        style={[
          styles.field,
          { flexDirection: isRTL ? 'row-reverse' : 'row' },
          focused && styles.focused,
          !!error && styles.errored,
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={20}
            color={focused ? colors.brand.flame : colors.text.tertiary}
          />
        ) : null}

        <TextInput
          {...rest}
          secureTextEntry={hidden}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          placeholderTextColor={colors.text.tertiary}
          style={[styles.input, { textAlign: isRTL ? 'right' : 'left' }]}
        />

        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            hitSlop={12}
            onPress={() => setHidden((v) => !v)}
          >
            <Ionicons
              name={hidden ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={colors.text.tertiary}
            />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text variant="micro" color="danger" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { marginStart: spacing.xxs },
  field: {
    height: control.height,
    borderRadius: radius.md,
    backgroundColor: colors.bg.raised,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  focused: { borderColor: colors.brand.flame },
  errored: { borderColor: colors.status.danger },
  input: {
    flex: 1,
    color: colors.text.primary,
    fontSize: typography.body.fontSize,
    fontFamily: fontFamily.regular,
    padding: 0,
  },
  error: { marginStart: spacing.xxs },
});
