import { describe, expect, it } from 'vitest';
import { crop, cropDiff, findTears, isBlank, motion, sharpness } from '../../scripts/frame-checks.mjs';
import { decodePng, encodePng } from '../../scripts/png.mjs';

/*
 * The deploy check's pixel checks (scripts/frame-checks.mjs, PANT-2040). Each must fail on the
 * fault it is for and pass a clean frame, so a deploy check that passes means something.
 */

type Img = { width: number; height: number; data: Uint8ClampedArray };

/** A frame painted by `px(x, y) -> [r, g, b]`. */
function frame(width: number, height: number, px: (x: number, y: number) => [number, number, number]): Img {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = px(x, y);
      data.set([r, g, b, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

/** A stand-in for a painted map: soft hills and blotchy texture, no line straight across. */
function painted(x: number, y: number): [number, number, number] {
  const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
  const hill = 40 * Math.sin(x / 23 + Math.sin(y / 17) * 2) + 30 * Math.cos(y / 31 + x / 41);
  const v = 120 + hill + 25 * Math.abs(n);
  return [v * 0.7, v, v * 0.6];
}

describe('C1: a line or band straight across the screen', () => {
  it('passes a painted frame with nothing across it', () => {
    expect(findTears(frame(320, 220, painted))).toEqual([]);
  });

  it('finds a seam where a texture bled its bottom into its top', () => {
    // The top bar's gradient, dark at its foot, repeated: a hard dark step right across at y=40.
    const img = frame(320, 220, (x, y) => (y >= 40 && y < 42 ? [20, 30, 40] : painted(x, y)));
    const tears = findTears(img);
    expect(tears.length).toBeGreaterThan(0);
    expect(tears[0]!.kind).toBe('edge');
    expect(tears[0]!.y).toBe(40);
  });

  it('finds the white band behind the top bar', () => {
    const img = frame(320, 220, (x, y) => (y < 30 ? [250, 250, 250] : painted(x, y)));
    const tears = findTears(img);
    expect(tears.some((t) => t.kind === 'band' && t.y === 0 && t.rows === 30)).toBe(true);
  });

  it('does not call a screen-filling white fade a band, or a line that stops short a tear', () => {
    expect(findTears(frame(320, 220, () => [255, 255, 255]))).toEqual([]);
    const short = frame(320, 220, (x, y) => (y === 50 && x < 200 ? [0, 0, 0] : painted(x, y)));
    expect(findTears(short).filter((t) => t.kind === 'edge')).toEqual([]);
  });
});

describe('C6: the boot is alive', () => {
  it('a flat frame is blank and a drawn one is not', () => {
    expect(isBlank(frame(64, 64, () => [91, 184, 240]))).toBe(true);
    expect(isBlank(frame(64, 64, painted))).toBe(false);
  });

  it('a moving bar counts as motion and a still frame does not', () => {
    const bar = (w: number) => frame(200, 100, (x, y) => (y > 60 && y < 70 && x < w ? [255, 210, 80] : [91, 184, 240]));
    expect(motion(bar(40), bar(40))).toBe(0);
    expect(motion(bar(40), bar(120))).toBeGreaterThan(0.002);
  });
});

describe('C4: the guide is crisp', () => {
  it('a soft (upscaled) guide scores well below a crisp one, and the same crop does not differ', () => {
    const crisp = frame(80, 80, (x, y) => ((x >> 2) + (y >> 2)) % 2 ? [240, 200, 90] : [40, 30, 20]);
    const soft = frame(80, 80, (x, y) => ((x >> 4) + (y >> 4)) % 2 ? [240, 200, 90] : [40, 30, 20]);
    expect(sharpness(soft)).toBeLessThan(0.5 * sharpness(crisp));
    expect(cropDiff(crisp, crisp)).toBe(0);
    expect(cropDiff(crisp, soft)).toBeGreaterThan(0.1);
    expect(cropDiff(crisp, crop(crisp, { x: 0, y: 0, w: 40, h: 40 }))).toBeNull();
  });
});

describe('PNG round trip', () => {
  it('reads back what it wrote', () => {
    const img = frame(17, 9, painted);
    const back = decodePng(encodePng(img));
    expect(back.width).toBe(17);
    expect(back.height).toBe(9);
    expect(Array.from(back.data)).toEqual(Array.from(img.data));
  });
});
