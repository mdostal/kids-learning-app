import { describe, expect, it } from 'vitest';
import { FRAME_EDGES, findTears, guideCompare, isBlank, motion, realTears } from '../../scripts/frame-checks.mjs';
import { decodePng, encodePng } from '../../scripts/png.mjs';
import { MAP_SHEET } from '../../src/core/layout';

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

describe("C1: the picture map's own frame", () => {
  const at = (y: number, rows = 1, kind: 'edge' | 'band' = 'edge') => ({ kind, y: y * 2, rows, coverage: 0.92 });

  it('knows where the frame meets the paper', () => {
    expect(FRAME_EDGES.map).toEqual([MAP_SHEET.paper.top, MAP_SHEET.paper.bottom]);
  });

  it('lets that edge through on the map, and nothing else', () => {
    const top = MAP_SHEET.paper.top;
    expect(realTears([at(top), at(MAP_SHEET.paper.bottom)], 'map', 2)).toEqual([]);
    for (const [step, tear] of [
      ['home', at(top)], // the same line on another screen
      ['map', at(top - 2)], // near it
      ['map', at(top + 40)], // on the land
      ['map', at(top, 8)], // thick
      ['map', at(top, 4, 'band')],
    ] as const) expect(realTears([tear], step, 2), `${step} ${JSON.stringify(tear)}`).toEqual([tear]);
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

describe('C4: the guide matches the test bed', () => {
  const pattern = (x: number, y: number): [number, number, number] => (((x >> 2) + (y >> 2)) % 2 ? [240, 200, 90] : [40, 30, 20]);
  const inGuide = (x: number, y: number) => (x - 40) ** 2 + (y - 40) ** 2 < 30 ** 2;
  /** The reference: the guide drawn on a transparent background, as the test bed renders it. */
  const ref = frame(80, 80, pattern);
  for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) if (!inGuide(x, y)) ref.data[(y * 80 + x) * 4 + 3] = 0;
  /** An app crop: the same guide moved by (dx, dy) over a map, drawn by `px`. */
  const app = (dx: number, dy: number, px = pattern) => frame(80, 80, (x, y) => (inGuide(x - dx, y - dy) ? px(x - dx, y - dy) : [60, 140, 70]));

  it('the same guide a pixel or two off, over any map, matches', () => {
    const r = guideCompare(ref, app(2, -1));
    expect(r.diff).toBe(0);
    expect(r.offset).toEqual([2, -1]);
    expect(r.sharp).toBeCloseTo(1, 5);
  });

  it('a soft (upscaled) guide loses detail and an off-model one differs', () => {
    const soft = guideCompare(ref, app(0, 0, (x, y) => (((x >> 4) + (y >> 4)) % 2 ? [240, 200, 90] : [40, 30, 20])));
    expect(soft.sharp).toBeLessThan(0.4);
    const offModel = guideCompare(ref, app(0, 0, () => [200, 60, 60]));
    expect(offModel.diff).toBeGreaterThan(11);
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
