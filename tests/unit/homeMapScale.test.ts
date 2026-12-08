import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOME_MAP, HOME_MAX_TILE_SCALE, HOME_ZOOM } from '../../src/core/lantern/homeMap';
import { blockTiles, PAINTED_BLOCK } from '../../src/core/lantern/worldMap';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';

const ROOT = 'public/assets/lantern';

/** Pixel size of a JPEG or WebP file, read from its header. */
function imageSize(file: string): { width: number; height: number } {
  const b = readFileSync(file);
  if (b[0] === 0xff && b[1] === 0xd8) {
    // JPEG: walk the markers to the first start-of-frame.
    let i = 2;
    while (i < b.length) {
      const marker = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = b.toString('ascii', 12, 16);
    if (chunk === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  }
  throw new Error(`${file}: not a JPEG or WebP`);
}

describe('home map scale (C5)', () => {
  it('is zoomed out from the first 1.45 screen heights', () => {
    expect(HOME_ZOOM).toBeLessThan(1);
    expect((HOME_MAP.image.height * HOME_MAP.scale) / GAME_HEIGHT).toBeCloseTo(1.45 * HOME_ZOOM, 6);
  });

  it('never blows painted tiles up past the allowed scale of their own pixels', () => {
    expect(HOME_MAP.scale).toBeLessThanOrEqual(HOME_MAX_TILE_SCALE);
  });

  it('every painted tile is the painting size, so the map scale is its real scale', () => {
    for (const tile of blockTiles(PAINTED_BLOCK)) {
      const size = imageSize(`${ROOT}/${tile.file}`);
      expect(size, tile.file).toEqual(HOME_MAP.image);
      // Each tile covers one painting-sized cell on screen, whatever its file holds.
      expect((HOME_MAP.image.width * HOME_MAP.scale) / size.width, tile.file).toBeLessThanOrEqual(HOME_MAX_TILE_SCALE);
    }
  });

  it('still fills the screen, so the camera has room to pan', () => {
    expect(HOME_MAP.image.width * HOME_MAP.scale).toBeGreaterThan(GAME_WIDTH);
    expect(HOME_MAP.image.height * HOME_MAP.scale).toBeGreaterThan(GAME_HEIGHT);
  });
});
