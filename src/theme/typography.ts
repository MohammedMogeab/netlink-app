import { Platform, type TextStyle } from 'react-native';

/**
 * Type scale. See docs/SRS.md §5.2.
 * Latin: Inter. Arabic: IBM Plex Sans Arabic. Both loaded at startup.
 */

export const fontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/** Arabic faces, selected automatically when the active locale is RTL. */
export const fontFamilyAr = {
  regular: 'PlexArabic_400Regular',
  medium: 'PlexArabic_500Medium',
  semibold: 'PlexArabic_600SemiBold',
  bold: 'PlexArabic_700Bold',
} as const;

export type FontWeightKey = keyof typeof fontFamily;

const scale = {
  display: { fontSize: 48, lineHeight: 52, weight: 'bold' },
  h1: { fontSize: 28, lineHeight: 34, weight: 'bold' },
  h2: { fontSize: 22, lineHeight: 28, weight: 'semibold' },
  h3: { fontSize: 18, lineHeight: 24, weight: 'semibold' },
  body: { fontSize: 16, lineHeight: 24, weight: 'regular' },
  bodyStrong: { fontSize: 16, lineHeight: 24, weight: 'medium' },
  caption: { fontSize: 14, lineHeight: 20, weight: 'regular' },
  captionStrong: { fontSize: 14, lineHeight: 20, weight: 'medium' },
  micro: { fontSize: 12, lineHeight: 16, weight: 'medium' },
} as const satisfies Record<string, { fontSize: number; lineHeight: number; weight: FontWeightKey }>;

export type TypeVariant = keyof typeof scale;

export const typography = scale;

/** Tabular figures so access-code digits and prices don't jitter. */
export const monoDigits: TextStyle = {
  fontVariant: ['tabular-nums'],
  ...Platform.select({
    ios: { fontFamily: 'Menlo' },
    android: { fontFamily: 'monospace' },
    default: {},
  }),
};
