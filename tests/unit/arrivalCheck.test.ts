import { describe, expect, it } from 'vitest';
import { LIMITS, mae, probeProblems, ssim } from '../../scripts/arrival-check.mjs';

/**
 * The arrival clip's build check (scripts/arrival-check.mjs, PANT-2665): the stream limits and the
 * last-frame match against landing.webp. Each must fail on the fault it is for.
 */
function image(width: number, height: number, px: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = px(x, y);
      data[i + 3] = 255;
    }
  return { width, height, data };
}

const scene = (x: number, y: number) => (Math.sin(x / 5) * 60 + Math.cos(y / 7) * 60 + 128) | 0;
const good = { codec: 'h264', profile: 'High', level: 40, duration: 2.1, bytes: 1.2 * 1048576 };

describe('arrival clip build check', () => {
  it('passes a clip inside every limit', () => {
    expect(probeProblems(good)).toEqual([]);
  });

  it('fails the wrong codec, profile, level, length or size', () => {
    expect(probeProblems({ ...good, codec: 'hevc' })).toHaveLength(1);
    expect(probeProblems({ ...good, profile: 'Main' })).toHaveLength(1);
    expect(probeProblems({ ...good, level: 41 })).toHaveLength(1);
    expect(probeProblems({ ...good, duration: 3 })).toHaveLength(1);
    expect(probeProblems({ ...good, duration: 1.5 })).toHaveLength(1);
    expect(probeProblems({ ...good, bytes: LIMITS.maxBytes + 1 })).toHaveLength(1);
  });

  it('matches a last frame that is the landing frame plus codec noise', () => {
    const want = image(96, 64, scene);
    const got = image(96, 64, (x, y) => scene(x, y) + ((x + y) % 3) - 1);
    expect(mae(got, want)).toBeLessThanOrEqual(LIMITS.maxMae);
    expect(ssim(got, want)).toBeGreaterThanOrEqual(LIMITS.minSsim);
  });

  it('fails a last frame that is not the landing frame', () => {
    const want = image(96, 64, scene);
    const shifted = image(96, 64, (x, y) => scene(x + 6, y + 4));
    expect(mae(shifted, want)).toBeGreaterThan(LIMITS.maxMae);
    expect(ssim(shifted, want)).toBeLessThan(LIMITS.minSsim);
  });

  it('ignores the 16 px border', () => {
    const want = image(96, 64, scene);
    const edged = image(96, 64, (x, y) => (x < 16 || y < 16 || x >= 80 || y >= 48 ? 0 : scene(x, y)));
    expect(mae(edged, want)).toBe(0);
    expect(ssim(edged, want)).toBeCloseTo(1, 6);
  });
});
