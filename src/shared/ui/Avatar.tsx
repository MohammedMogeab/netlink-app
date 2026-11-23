import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ImageStyle } from 'expo-image';
import { colors, radius } from '../../theme';
import { Text, type TextProps } from './Text';

export type AvatarProps = {
  /** A data URI from GET /me. Absent means fall back to initials. */
  uri?: string;
  /** What to draw when there is no photo. Absent while the profile loads. */
  initials?: string;
  size: number;
  /** Defaults to the brand flame. */
  borderColor?: string;
  /** Scales with `size` at the call site; the initials are not auto-sized. */
  textVariant?: TextProps['variant'];
  style?: StyleProp<ViewStyle>;
};

/**
 * One avatar, used everywhere an avatar is drawn.
 *
 * ─── Why this is a component ─────────────────────────────────────────────
 *
 * It was not, and the photo feature shipped broken because of it. Three
 * screens drew an avatar — Home, Profile and My Account — and uploading the
 * photo happens on My Account, so that is the one that learned to display it.
 * The other two went on rendering the first letter of the name, forever.
 *
 * A customer set his photo, saw it on the screen where he set it, went Home,
 * and found a letter. Nothing was failing to load; those screens had never
 * been told photos exist.
 *
 * Every one of them now asks the same question in the same place, so a fourth
 * screen gets it right by using this rather than by remembering.
 */
export function Avatar({
  uri,
  initials,
  size,
  borderColor = colors.brand.flame,
  textVariant = 'h3',
  style,
}: AvatarProps) {
  const frame = {
    width: size,
    height: size,
    borderRadius: radius.pill,
    borderColor,
  };

  if (uri) {
    return (
      <Image
        source={{ uri }}
        // ViewStyle and ImageStyle disagree about `overflow` and nothing
        // else that matters here; every property a caller passes to an
        // avatar is a layout one both understand.
        style={[styles.base, frame, style] as StyleProp<ImageStyle>}
        contentFit="cover"
        // The URI is a data URI already in memory from GET /me, so there is
        // nothing to fetch and nothing to show while fetching.
        transition={0}
      />
    );
  }

  return (
    <View style={[styles.base, styles.fallback, frame, style]}>
      <Text variant={textVariant}>{initials ?? ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 2,
  },
  fallback: {
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
