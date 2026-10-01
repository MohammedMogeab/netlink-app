import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '../../theme';
import { Text } from './Text';

export interface BottomSheetProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Pinned below the scrolling content — actions belong here. */
  footer?: React.ReactNode;
  onClose: () => void;
}

/**
 * Sheet anchored to the bottom of the screen.
 *
 * Uses `Modal` rather than a navigation route so it can be opened from
 * anywhere, including tab screens, without adding a route for every sheet.
 */
export function BottomSheet({
  visible,
  title,
  subtitle,
  children,
  footer,
  onClose,
}: BottomSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" />

        <SafeAreaView edges={['bottom']} style={styles.wrap}>
          <View style={styles.sheet}>
            <View style={styles.handle} />

            {title ? (
              <View style={styles.titleBlock}>
                <Text variant="h3" align="center">
                  {title}
                </Text>
                {subtitle ? (
                  <Text variant="caption" color="secondary" align="center">
                    {subtitle}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.body}
              // Must shrink, or tall content pushes the footer off-screen and
              // the primary action ends up clipped.
              style={styles.scroll}
            >
              {children}
            </ScrollView>

            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg.overlay,
  },
  wrap: { maxHeight: '90%', flexShrink: 1 },
  sheet: {
    flexShrink: 1,
    backgroundColor: colors.bg.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.border.medium,
    paddingBottom: spacing.md,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border.medium,
    alignSelf: 'center',
    marginTop: spacing.sm,
  },
  titleBlock: {
    alignItems: 'center',
    gap: 2,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  scroll: { flexShrink: 1 },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.md },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
});
