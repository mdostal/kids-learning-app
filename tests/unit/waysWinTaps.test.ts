import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { guideTouchBox, PAINTED_PLACES, standingSpots, waysOf, type PaintedPlace } from '../../src/core/lantern/places';
import { covers } from '../../src/core/walk';

/*
 * A way out is never lost under the guide (ow-04 review, finding 2). Two rules:
 * the guide lets a tap on a way out through (src/scenes/lantern/WorldScene.ts), in every painted room;
 * and the guide does not come to rest over the middle of one, so a child also sees it.
 */

/** Every spot the guide rests on from which it covers the middle of a way out (not the way's own spot: from there it goes out). */
const covered = (place: PaintedPlace): string[] =>
  waysOf(place).flatMap((way) =>
    standingSpots(place)
      .filter((spot) => spot.name !== way.name && covers(guideTouchBox(place, spot.at), way.at))
      .map((spot) => `${place.id}: ${way.name} from ${spot.name}`),
  );

describe('the guide and the ways out', () => {
  it('from no spot the guide rests on does it cover the middle of a way out, in any room', () => {
    expect(PAINTED_PLACES.flatMap(covered)).toEqual([]);
  });

  it.each(PAINTED_PLACES.filter((p) => p.wayOutside).map((p) => [p.id, p] as const))('%s: no spot has the guide over any part of the archway outside', (_id, place) => {
    const { x, y, width, height } = place.wayOutside!;
    const over = standingSpots(place).filter(({ name, at }) => {
      if (name === 'way back') return false; // from there it goes out
      const g = guideTouchBox(place, at);
      return g.x < x + width / 2 && g.x + g.width > x - width / 2 && g.y < y + height / 2 && g.y + g.height > y - height / 2;
    });
    expect(over.map((s) => s.name)).toEqual([]);
  });

  it('a painted room puts every way out before the guide and the friend who follows', () => {
    // Phaser needs a browser: what the tap does is in tests/e2e/sign-rooms.spec.ts. This holds that the rule is used.
    const scene = readFileSync('src/scenes/lantern/WorldScene.ts', 'utf8');
    expect(scene).toContain('this.waysFirst(hero)');
    expect(scene).toContain('this.waysFirst(buddy)');
  });
});
