/** Spacing, radius and motion tokens. See docs/SRS.md §5.3 and §5.5. */

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 48,
} as const;

/** Horizontal screen gutter used by every screen container. */
export const gutter = spacing.lg;

export const radius = {
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const control = {
  /** Standard button and input height — also the a11y minimum target. */
  height: 56,
  heightSm: 44,
  iconButton: 44,
} as const;

export const duration = {
  micro: 150,
  standard: 250,
  screen: 350,
} as const;

export const easing = [0.4, 0, 0.2, 1] as const;
