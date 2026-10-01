import { Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { colors, radius, spacing } from '../../theme';
import { Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';

/** Icon per route, in inactive/active pairs. */
const ICONS: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  Home: ['home-outline', 'home'],
  Connect: ['wifi-outline', 'wifi'],
  Activity: ['document-text-outline', 'document-text'],
  Profile: ['person-outline', 'person'],
  Dashboard: ['grid-outline', 'grid'],
  Sell: ['send-outline', 'send'],
  Wallet: ['wallet-outline', 'wallet'],
};

export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const isRTL = useIsRTL();

  return (
    <View style={[styles.wrap, { bottom: Math.max(insets.bottom, spacing.md) }]}>
      <BlurView intensity={24} tint="dark" style={styles.blur}>
        <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const focused = state.index === index;
            const [inactiveIcon, activeIcon] = ICONS[route.name] ?? ['ellipse-outline', 'ellipse'];
            const label = options.title ?? route.name;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (focused || event.defaultPrevented) return;
              void Haptics.selectionAsync();
              navigation.navigate(route.name);
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                onPress={onPress}
                style={styles.tab}
              >
                <Ionicons
                  name={focused ? activeIcon : inactiveIcon}
                  size={22}
                  color={focused ? colors.text.primary : colors.text.tertiary}
                />
                <Text
                  variant="micro"
                  weight={focused ? 'semibold' : 'medium'}
                  style={{ color: focused ? colors.text.primary : colors.text.tertiary }}
                >
                  {label}
                </Text>
                <View style={[styles.dot, focused && styles.dotActive]} />
              </Pressable>
            );
          })}
        </View>
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    borderRadius: radius.pill,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border.medium,
    // Opaque backing. BlurView composites its own background on Android, so
    // tinting the blur alone still lets scrolling content read through.
    backgroundColor: '#0E0E0E',
  },
  blur: { backgroundColor: 'transparent' },
  row: {
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: spacing.xxs,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: 'transparent',
    marginTop: 2,
  },
  dotActive: { backgroundColor: colors.text.primary },
});
