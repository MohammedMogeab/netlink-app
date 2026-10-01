/**
 * NetLink colour tokens. See docs/SRS.md §5.1.
 * Never use a raw hex in a component — always reference a token here.
 */

export const palette = {
  gold: '#FFB627',
  flame: '#FF6B2C',
  ember: '#F0400E',

  black: '#000000',
  grey950: '#0A0A0A',
  grey900: '#121212',
  grey850: '#1C1C1E',
  grey800: '#242426',
  grey700: '#2E2E30',

  white: '#FFFFFF',
  grey400: '#9E9E9E',
  grey500: '#6B6B6B',

  green: '#22C55E',
  amber: '#F59E0B',
  red: '#EF4444',
  blue: '#3B82F6',
} as const;

export const colors = {
  brand: {
    gold: palette.gold,
    flame: palette.flame,
    ember: palette.ember,
    /** Primary gradient — buttons, balance card, brand mark. */
    gradient: [palette.gold, palette.flame, palette.ember] as const,
    /** Softer two-stop gradient for large fills. */
    gradientSoft: [palette.flame, palette.ember] as const,
  },

  bg: {
    base: palette.black,
    surface: palette.grey900,
    raised: palette.grey850,
    elevated: palette.grey800,
    overlay: 'rgba(0,0,0,0.7)',
  },

  border: {
    subtle: 'rgba(255,255,255,0.08)',
    medium: 'rgba(255,255,255,0.14)',
    brand: palette.flame,
  },

  text: {
    primary: palette.white,
    secondary: palette.grey400,
    tertiary: palette.grey500,
    onBrand: palette.white,
    brand: palette.flame,
  },

  status: {
    success: palette.green,
    warning: palette.amber,
    danger: palette.red,
    info: palette.blue,
  },

  /** Translucent tints for status pills and icon chips. */
  tint: {
    success: 'rgba(34,197,94,0.15)',
    warning: 'rgba(245,158,11,0.15)',
    danger: 'rgba(239,68,68,0.15)',
    info: 'rgba(59,130,246,0.15)',
    brand: 'rgba(255,107,44,0.15)',
  },

  /** Ambient glow behind hero surfaces. Dark theme has no grey shadows. */
  glow: {
    brand: 'rgba(255,107,44,0.24)',
    brandStrong: 'rgba(255,107,44,0.40)',
  },
} as const;

export type Colors = typeof colors;
