import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { colors, control, radius, spacing } from '../../theme';
import { useIsRTL } from '../i18n/useIsRTL';
import { Text } from './Text';

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Hide the back control on root screens. */
  showBack?: boolean;
  right?: React.ReactNode;
}

export function ScreenHeader({ title, subtitle, showBack = true, right }: ScreenHeaderProps) {
  const navigation = useNavigation();
  const isRTL = useIsRTL();

  return (
    <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      {showBack && navigation.canGoBack() ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
          onPress={navigation.goBack}
          style={styles.backButton}
        >
          <Ionicons
            name={isRTL ? 'chevron-forward' : 'chevron-back'}
            size={22}
            color={colors.text.primary}
          />
        </Pressable>
      ) : (
        <View style={styles.spacer} />
      )}

      <View style={styles.titleBox}>
        <Text variant="h3" align="center" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="micro" color="secondary" align="center" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.spacer}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  backButton: {
    width: control.iconButton,
    height: control.iconButton,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spacer: {
    width: control.iconButton,
    height: control.iconButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBox: { flex: 1 },
});
