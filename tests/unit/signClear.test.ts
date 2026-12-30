import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { behindSign, clearOfSigns, GUIDE_BODY, HOME_SPOTS, spotNode, toScreen, TRAIL_NODES, type SignBox } from '../../src/core/lantern/homeMap';

/**
 * Verify 12-20 (c2-sign-letters-ERROR.png): back out of the Writing cabin the guide stood right behind
 * the Writing signpost, its junction a step above the post. The guide comes out beside a sign that
 * would hide it (HomeScene.standClear).
 */

/** The signposts as the home map draws them: 166 px tall, as wide as each picture's own shape (WebP header). */
const SIGN_HEIGHT = 166;
const signs: (SignBox & { id: string })[] = HOME_SPOTS.map((spot) => {
  const webp = readFileSync(join(__dirname, `../../public/assets/lantern/signs/${spot.id}.webp`));
  // A see-through WebP opens with a VP8X chunk: width - 1 and height - 1, three bytes each, from byte 24.
  expect(webp.toString('latin1', 12, 16)).toBe('VP8X');
  const aspect = (webp.readUIntLE(24, 3) + 1) / (webp.readUIntLE(27, 3) + 1);
  const foot = toScreen(spot.sign);
  return { id: spot.id, x: foot.x, y: foot.y, half: (SIGN_HEIGHT * aspect) / 2, height: SIGN_HEIGHT };
});

describe('the guide stands clear of the signposts', () => {
  it('a sign hides the guide only when it stands in front (lower on screen), reaches over its feet and overlaps it', () => {
    const sign = { x: 0, y: 100, half: 50, height: 166 };
    expect(behindSign({ x: 0, y: 30 }, sign)).toBe(true);
    expect(behindSign({ x: 0, y: 120 }, sign), 'in front of the sign').toBe(false);
    expect(behindSign({ x: 0, y: -80 }, sign), 'well above the board').toBe(false);
    expect(behindSign({ x: 50 + GUIDE_BODY.half, y: 30 }, sign), 'beside it').toBe(false);
    expect(behindSign({ x: 50 + GUIDE_BODY.half - 20, y: 30 }, sign), 'half behind it').toBe(true);
  });

  it('steps beside the sign, to the side with the less painted ground under its feet, else the side it leans to', () => {
    const sign = { x: 0, y: 100, half: 50, height: 166 };
    const gap = 50 + GUIDE_BODY.half;
    expect(clearOfSigns({ x: 200, y: 30 }, [sign])).toEqual({ x: 200, y: 30 });
    expect(clearOfSigns({ x: -5, y: 30 }, [sign])).toEqual({ x: -gap, y: 30 });
    expect(clearOfSigns({ x: 5, y: 30 }, [sign])).toEqual({ x: gap, y: 30 });
    expect(clearOfSigns({ x: -5, y: 30 }, [sign], (q) => (q.x < 0 ? 3 : 0))).toEqual({ x: gap, y: 30 });
    // A side another sign hides is never used; with both hidden the guide stays put.
    const right = { x: gap + 10, y: 100, half: 50, height: 166 };
    expect(clearOfSigns({ x: 5, y: 30 }, [sign, right])).toEqual({ x: -gap, y: 30 });
    const left = { x: -gap - 10, y: 100, half: 50, height: 166 };
    expect(clearOfSigns({ x: 5, y: 30 }, [sign, right, left])).toEqual({ x: 5, y: 30 });
  });

  it('the Writing junction is behind its sign, and from every place the guide comes out in full view', () => {
    const at = (id: string) => toScreen(TRAIL_NODES[spotNode(HOME_SPOTS.find((s) => s.id === id)!)]);
    expect(signs.filter((s) => behindSign(at('writing'), s)).map((s) => s.id)).toEqual(['writing']);
    for (const spot of HOME_SPOTS) {
      const out = clearOfSigns(at(spot.id), signs);
      expect(signs.filter((s) => behindSign(out, s)).map((s) => s.id), spot.id).toEqual([]);
      // A step aside, never a trip across the map.
      expect(Math.hypot(out.x - at(spot.id).x, out.y - at(spot.id).y), spot.id).toBeLessThan(260);
    }
  });
});
