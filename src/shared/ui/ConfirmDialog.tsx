import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../../theme';
import { Button } from './Button';
import { Text } from './Text';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Renders the confirm action in the danger colour. */
  destructive?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Themed replacement for `Alert.alert`.
 *
 * The platform dialog cannot be styled, so on Android it renders as a white
 * system box that breaks the dark identity completely. This keeps confirmation
 * in the app's own language.
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
  icon,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      // Android's hardware back should dismiss, as it would a native dialog.
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          style={styles.scrim}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel={cancelLabel}
        />

        <View style={styles.dialog}>
          {icon ? (
            <View style={[styles.iconRing, destructive && styles.iconRingDanger]}>
              <Ionicons
                name={icon}
                size={28}
                color={destructive ? colors.status.danger : colors.brand.flame}
              />
            </View>
          ) : null}

          <Text variant="h3" align="center">
            {title}
          </Text>
          <Text variant="caption" color="secondary" align="center" style={styles.message}>
            {message}
          </Text>

          <View style={styles.actions}>
            <Button
              label={confirmLabel}
              variant={destructive ? 'danger' : 'primary'}
              onPress={onConfirm}
            />
            <Button label={cancelLabel} variant="secondary" onPress={onCancel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg.overlay,
  },
  dialog: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.bg.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border.medium,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconRing: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  iconRingDanger: { backgroundColor: colors.tint.danger },
  message: { maxWidth: 300 },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.lg },
});
