import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * The launcher icon, and the shape mistakes that do not look like mistakes.
 *
 * ─── What shipped ────────────────────────────────────────────────────────
 *
 * `android-icon-foreground.png` was 1280×853 — not square — and it was the
 * byte-identical same file as `splash-icon.png` and `favicon.png`. All three
 * were the mark sitting on a black rectangle, filling 86% of the width.
 *
 * Android adaptive icons do not work that way. The foreground is composited
 * over the background layer and then cropped by the launcher into whatever
 * shape it likes — a circle on Pixel, a squircle on Samsung, a rounded square
 * elsewhere. Only the centre 72 of 108 dp is guaranteed to survive.
 *
 * So a 1280×853 foreground is squashed to square, and a mark filling 86% has
 * both ends of the N sliced off by the circle. The icon on the phone was a
 * blob. Nothing failed, nothing warned, and the only way to find out was to
 * install the app and look at a home screen.
 *
 * ─── What these tests can and cannot see ─────────────────────────────────
 *
 * They read the PNG header only, which is a deliberate limit: no new
 * dependency, no image decode, and the three things checked are exactly the
 * three that went wrong — not square, too small, and one file doing three
 * jobs. Whether the mark sits inside the safe zone is a judgement about
 * artwork that a test should not be pretending to make; that was checked once
 * by compositing the layers and applying the launcher masks by hand.
 */

const ASSETS = join(__dirname, '..', '..', '..', 'assets');

/** Width, height and colour type straight out of the PNG's IHDR chunk. */
function pngHeader(file: string) {
  const buf = readFileSync(join(ASSETS, file));

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buf.subarray(0, 8).equals(signature)) {
    throw new Error(`${file} is not a PNG`);
  }
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') {
    throw new Error(`${file} has no IHDR chunk where one must be`);
  }

  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    // 4 and 6 carry an alpha channel; 0, 2 and 3 do not.
    hasAlphaChannel: [4, 6].includes(buf.readUInt8(25)),
    md5: createHash('md5').update(buf).digest('hex'),
  };
}

describe('the Android launcher icon', () => {
  it('has a square foreground', () => {
    // The one that shipped wrong. A non-square foreground is stretched to fit
    // the adaptive canvas, so the mark is distorted before it is even cropped.
    const { width, height } = pngHeader('android-icon-foreground.png');

    expect(width).toBe(height);
  });

  it('has a square background', () => {
    const { width, height } = pngHeader('android-icon-background.png');

    expect(width).toBe(height);
  });

  it('has a foreground big enough for every density', () => {
    // 432px is the adaptive icon's own xxxhdpi size. Below it the launcher
    // upscales, and a soft icon on a cheap phone looks like a cheap app.
    const { width } = pngHeader('android-icon-foreground.png');

    expect(width).toBeGreaterThanOrEqual(432);
  });

  it('keeps an alpha channel on the foreground', () => {
    // A weaker check than it looks, and worth being honest about: the broken
    // file DID have an alpha channel — every pixel was simply opaque, a black
    // rectangle over the background layer. Reading the header cannot tell the
    // difference without decoding the image.
    //
    // It stays because losing the channel entirely (exporting the foreground
    // as RGB) is the easier mistake to make and this catches that one. The
    // all-opaque case is caught by the test below instead: the broken file was
    // shared with favicon.png, and nobody exports a fully opaque foreground on
    // purpose from artwork made for this slot.
    expect(pngHeader('android-icon-foreground.png').hasAlphaChannel).toBe(true);
  });
});

describe('the store icon', () => {
  it('is square and at least 512px', () => {
    // Google Play rejects a store icon below 512×512.
    const { width, height } = pngHeader('icon.png');

    expect(width).toBe(height);
    expect(width).toBeGreaterThanOrEqual(512);
  });
});

describe('one file cannot do three jobs', () => {
  /**
   * These three were md5 `24cc8fed` — the same bytes, three times.
   *
   * That is the tell for the whole class of bug: somebody exported one image
   * and pointed every icon field at it. They have different shapes, different
   * sizes and different crop rules, so one file is wrong for at least two of
   * them by definition.
   */
  it('gives the launcher, the store and the web their own artwork', () => {
    const hashes = ['android-icon-foreground.png', 'icon.png', 'favicon.png'].map(
      (f) => `${f}:${pngHeader(f).md5}`,
    );

    const distinct = new Set(hashes.map((h) => h.split(':')[1]));
    expect(distinct.size).toBe(3);
  });

  it('gives the favicon a square of its own', () => {
    const { width, height } = pngHeader('favicon.png');

    expect(width).toBe(height);
  });
});
