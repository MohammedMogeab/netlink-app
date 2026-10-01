/**
 * Sampling for the NetLink ribbon centreline.
 *
 * Kept byte-for-byte in step with the brand project
 * (NetLink-brand/src/ribbonPoint.ts) — update both together, or the loader in
 * the app and the rendered brand assets will drift apart.
 *
 * Marked as a worklet so Reanimated can call it on the UI thread.
 */

export interface Pt {
  x: number;
  y: number;
}

/** Cubic segments of the ribbon, in the 400×330 authoring space. */
const SEGMENTS: number[][] = [
  [52, 272, 60, 132, 96, 48, 139, 52],
  [139, 52, 183, 57, 198, 206, 243, 259],
  [243, 259, 289, 313, 339, 206, 347, 60],
];

export const RIBBON_W = 400;
export const RIBBON_H = 330;

/**
 * Point at `t` (0–1) along the whole ribbon.
 *
 * Segments are weighted equally rather than by arc length — they are close
 * enough in length that the light's pace reads as even.
 */
export function ribbonPoint(t: number): Pt {
  'worklet';
  const clamped = ((t % 1) + 1) % 1;
  const scaled = clamped * SEGMENTS.length;
  const index = Math.min(Math.floor(scaled), SEGMENTS.length - 1);
  const local = scaled - index;
  const s = SEGMENTS[index];

  const u = 1 - local;
  const a = u * u * u;
  const b = 3 * u * u * local;
  const c = 3 * u * local * local;
  const d = local * local * local;

  return {
    x: a * s[0] + b * s[2] + c * s[4] + d * s[6],
    y: a * s[1] + b * s[3] + c * s[5] + d * s[7],
  };
}

/** The ribbon centreline as an SVG path string, matching SEGMENTS above. */
export const RIBBON =
  'M 52 272 C 60 132, 96 48, 139 52 C 183 57, 198 206, 243 259 C 289 313, 339 206, 347 60';
