import { describe, expect, it } from 'vitest';
import { AMBIENT_CREATURES } from '../../src/core/lantern/ambientCreatures';
import { PAINTED_CRITTERS } from '../../src/core/lantern/assets';
import { HOME_PLAYS, HOME_SPOTS, type Pt } from '../../src/core/lantern/homeMap';
import { findTile, tileAt } from '../../src/core/lantern/worldMap';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

describe('ambient creatures of the open world', () => {
  it('populates every tile of the 3x3 launch world and the orchard in the west (ow-12) with unique, painted critters', () => {
    const ids = new Set(AMBIENT_CREATURES.map((c) => c.id));
    expect(ids.size).toBe(AMBIENT_CREATURES.length);
    const tiles = new Set<string>();
    for (const c of AMBIENT_CREATURES) {
      expect(PAINTED_CRITTERS).toContain(c.art);
      const cell = tileAt(c.at);
      expect(findTile(cell.col, cell.row), `${c.id} on launch tile`).toBeDefined();
      tiles.add(`${cell.col},${cell.row}`);
    }
    for (const col of [-1, 0, 1]) for (const row of [-1, 0, 1]) expect(tiles).toContain(`${col},${row}`);
    expect(tiles.size).toBe(10);
    expect(tiles.has('-2,1') || tiles.has('-2,2'), 'one in the orchard').toBe(true);
  });

  it('keeps ambient creatures cleanly separated from signposts, game discs, and each other', () => {
    for (const [i, a] of AMBIENT_CREATURES.entries()) {
      for (const b of AMBIENT_CREATURES.slice(i + 1)) {
        expect(dist(a.at, b.at), `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(160);
      }
      for (const spot of HOME_SPOTS) {
        expect(dist(a.at, spot.sign), `${a.id} vs sign ${spot.id}`).toBeGreaterThanOrEqual(120);
      }
      for (const thing of WORLD_THINGS) {
        for (const part of thing.parts) {
          expect(dist(a.at, part.at), `${a.id} vs ${thing.id}/${part.id}`).toBeGreaterThanOrEqual(90);
        }
      }
      for (const play of HOME_PLAYS) {
        for (const g of play.games) {
          expect(dist(a.at, g.at), `${a.id} vs game ${g.activityId}`).toBeGreaterThanOrEqual(120);
        }
      }
    }
  });
});
