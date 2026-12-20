import { describe, expect, it } from 'vitest';
import { critterSpots } from '../../src/core/activities/finds/everywhere';
import { critterSpotIds } from '../../src/core/lantern/devMapBaseline';
import { ALL_HIDDEN, HOME_GAME_SIGN, HOME_MAP, HOME_PLAYS, HOME_SPOTS, SPOT_CRITTERS, spotCritterNode, toScreen, TRAIL_NODES, walkableEdges, type Pt } from '../../src/core/lantern/homeMap';
import { findTile, tileAt } from '../../src/core/lantern/worldMap';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { WORLDS } from '../../src/core/worlds';
import { critterBox, overlaps, tappables, toyBoxes, treeBoxes } from './homeMapBoxes';

/** Shy critters on the home map (founder, triage t-038): every place has one, each where a child can see and tap it. */

const s = HOME_MAP.scale;

function segDist(p: Pt, a: Pt, b: Pt): number {
  const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2));
  return Math.hypot(p.x - (a.x + (b.x - a.x) * t), p.y - (a.y + (b.y - a.y) * t));
}

describe('shy critters on the home map', () => {
  const all = critterSpots(WORLDS);

  it('every place with a signpost has a critter to find on the map', () => {
    for (const spot of HOME_SPOTS) {
      if (!spot.placeId) continue; // the Dress-up House is a room, not a place with zones
      const play = HOME_PLAYS.find((p) => p.placeId === spot.placeId);
      const count = (play?.critters.length ?? 0) + SPOT_CRITTERS.filter((c) => c.placeId === spot.placeId).length;
      expect(count, spot.placeId).toBeGreaterThan(0);
    }
  });

  it('are the places own peek-a-boo critters, each once', () => {
    expect(new Set(SPOT_CRITTERS.map((c) => c.id)).size).toBe(SPOT_CRITTERS.length);
    for (const c of SPOT_CRITTERS) {
      const spot = all.find((a) => a.id === c.id);
      expect(spot, c.id).toBeDefined();
      expect(spot!.worldId, c.id).toBe(c.placeId);
      // A place played on the map keeps its critters in HOME_PLAYS.
      expect(HOME_PLAYS.some((p) => p.placeId === c.placeId), c.id).toBe(false);
    }
    // Dev Mode knows them (it moves them like the other critters, and the bake writes them back).
    for (const c of SPOT_CRITTERS) expect(critterSpotIds()[c.id]).toEqual(c.at);
  });

  it('stand on a painted tile of the launch world', () => {
    for (const c of SPOT_CRITTERS) {
      const cell = tileAt(c.at);
      expect(findTile(cell.col, cell.row), `${c.id} tile`).toBeDefined();
    }
  });

  it('are in view of the junction the guide walks to, under the top bar', () => {
    for (const c of SPOT_CRITTERS) {
      const node = toScreen(TRAIL_NODES[spotCritterNode(c)]);
      const box = critterBox(c.at);
      expect(Math.abs(box.x - node.x) + box.width / 2, `${c.id} across`).toBeLessThan(GAME_WIDTH / 2 - 20);
      // The top bar takes 118 px of the screen; the guide is kept in the middle.
      expect(node.y - box.y + box.height / 2, `${c.id} up`).toBeLessThan(GAME_HEIGHT / 2 - 118);
      expect(box.y - node.y + box.height / 2, `${c.id} down`).toBeLessThan(GAME_HEIGHT / 2 - 20);
    }
  });

  it('keep off the trails', () => {
    const half = HOME_GAME_SIGN.critterTouch / 2 / s;
    for (const c of SPOT_CRITTERS) {
      for (const [a, b] of walkableEdges(ALL_HIDDEN)) {
        expect(segDist(c.at, TRAIL_NODES[a], TRAIL_NODES[b]), `${c.id} on trail ${a}-${b}`).toBeGreaterThanOrEqual(half);
      }
    }
  });

  it('do not overlap signs, games, houses, things, treasures, wildlife, sled toys, friends, toys or each other', () => {
    const rest = [...tappables(), ...toyBoxes()];
    const bad: string[] = [];
    for (const c of SPOT_CRITTERS) {
      for (const [name, box] of rest) if (overlaps(critterBox(c.at), box)) bad.push(`${c.id} over ${name}`);
    }
    for (const [i, a] of SPOT_CRITTERS.entries()) {
      for (const b of SPOT_CRITTERS.slice(i + 1)) if (overlaps(critterBox(a.at), critterBox(b.at))) bad.push(`${a.id} over ${b.id}`);
    }
    expect(bad).toEqual([]);
  });

  it('are not hidden behind a village tree', () => {
    const bad: string[] = [];
    for (const c of SPOT_CRITTERS) {
      const pic = { ...toScreen(c.at), width: HOME_GAME_SIGN.critter, height: HOME_GAME_SIGN.critter };
      // A critter standing in front of a tree's foot is drawn over it; behind, the tree covers it.
      for (const t of treeBoxes()) if (overlaps(pic, t) && pic.y < t.foot) bad.push(`${c.id} behind ${t.id}`);
    }
    expect(bad).toEqual([]);
  });
});
