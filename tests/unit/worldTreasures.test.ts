import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOME_GAME_SIGN, HOME_HOUSES, HOME_MAP, HOME_PLAYS, HOME_SPOTS, nearestTrailPoint, toScreen, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { findTile, inBlock, LAUNCH_BLOCK, tileAt } from '../../src/core/lantern/worldMap';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { findTreasure, isTreasureId, TREASURE_IDS, TREASURE_KINDS, TREASURE_TOUCH, WORLD_TREASURES } from '../../src/core/lantern/worldTreasures';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET } from '../../src/core/layout';

/** W12 (PANT-1781): coins, rings and stars lie across the walkable world, reachable and tappable. */

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const treasureBox = (at: Pt): Box => ({ ...toScreen(at), width: TREASURE_TOUCH, height: TREASURE_TOUCH });
const overlaps = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) * 2 < a.width + b.width && Math.abs(a.y - b.y) * 2 < a.height + b.height;
const inside = (p: Pt, box: Box): boolean => Math.abs(p.x - box.x) <= box.width / 2 && Math.abs(p.y - box.y) <= box.height / 2;

describe('world treasures (W12)', () => {
  it('have unique ids, a known kind and a real trail junction', () => {
    expect(new Set(TREASURE_IDS).size).toBe(WORLD_TREASURES.length);
    for (const t of WORLD_TREASURES) {
      expect(TREASURE_KINDS, t.id).toContain(t.kind);
      expect(Object.hasOwn(TRAIL_NODES, t.node), `${t.id} node`).toBe(true);
      expect(isTreasureId(t.id)).toBe(true);
      expect(findTreasure(t.id)).toBe(t);
    }
    expect(isTreasureId('not-a-treasure')).toBe(false);
  });

  it('offer every kind to pick up across the world', () => {
    for (const kind of TREASURE_KINDS) {
      expect(WORLD_TREASURES.filter((t) => t.kind === kind).length, kind).toBeGreaterThanOrEqual(3);
    }
    // Spread over more than one tile, not all in one corner.
    const cells = new Set(WORLD_TREASURES.map((t) => `${tileAt(t.at).col},${tileAt(t.at).row}`));
    expect(cells.size).toBeGreaterThanOrEqual(3);
  });

  it('lie on painted tiles a child can walk to at launch', () => {
    for (const t of WORLD_TREASURES) {
      const cell = tileAt(t.at);
      expect(inBlock(LAUNCH_BLOCK, cell.col, cell.row), `${t.id} at ${t.at.x},${t.at.y}`).toBe(true);
      const tile = findTile(cell.col, cell.row);
      expect(tile, `${t.id} tile`).toBeDefined();
      expect(existsSync(`public/assets/lantern/${tile!.file}`), tile!.file).toBe(true);
    }
  });

  it('keep the last step from an open trail within 40 map pixels before any secret paths are found', () => {
    for (const t of WORLD_TREASURES) {
      const trail = toScreen(nearestTrailPoint(t.at));
      const at = toScreen(t.at);
      expect(Math.hypot(at.x - trail.x, at.y - trail.y), t.id).toBeLessThanOrEqual(40);
    }
  });

  it('are in view while the guide stands on their junction, without covering it', () => {
    for (const t of WORLD_TREASURES) {
      const node = toScreen(TRAIL_NODES[t.node]);
      const box = treasureBox(t.at);
      expect(Math.abs(box.x - node.x) + box.width / 2, `${t.id} across`).toBeLessThan(GAME_WIDTH / 2 - 20);
      expect(Math.abs(box.y - node.y) + box.height / 2, `${t.id} down`).toBeLessThan(GAME_HEIGHT / 2 - 20);
      expect(inside(TRAIL_NODES[t.node], { ...t.at, width: TREASURE_TOUCH / HOME_MAP.scale, height: TREASURE_TOUCH / HOME_MAP.scale }), `${t.id} covers its junction`).toBe(false);
    }
  });

  it('are big enough for a small finger to tap', () => {
    expect(TREASURE_TOUCH).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it('do not lie over a signpost, a house, a game sign, a critter or a tappable world thing', () => {
    const others: [string, Box][] = [
      ...HOME_SPOTS.map((s): [string, Box] => [`sign ${s.id}`, { x: toScreen(s.sign).x, y: toScreen(s.sign).y - 83, width: 200, height: 200 }]),
      ...HOME_HOUSES.map((h): [string, Box] => [`house ${h.id}`, { ...toScreen(h), width: h.width * HOME_MAP.scale, height: h.height * HOME_MAP.scale }]),
      ...HOME_PLAYS.flatMap((play) => [
        ...play.games.map((g): [string, Box] => [`game ${g.activityId}`, { ...toScreen(g.at), width: HOME_GAME_SIGN.touch, height: HOME_GAME_SIGN.touch }]),
        ...play.critters.map((c, i): [string, Box] => [`critter ${play.placeId} ${i}`, { ...toScreen(c), width: HOME_GAME_SIGN.critterTouch, height: HOME_GAME_SIGN.critterTouch }]),
      ]),
      ...WORLD_THINGS.map((w): [string, Box] => [`thing ${w.id}`, { ...toScreen(w.area), width: w.area.width * HOME_MAP.scale, height: w.area.height * HOME_MAP.scale }]),
    ];
    for (const t of WORLD_TREASURES) {
      for (const [name, box] of others) expect(overlaps(treasureBox(t.at), box), `${t.id} over ${name}`).toBe(false);
    }
    for (const [i, a] of WORLD_TREASURES.entries()) {
      for (const b of WORLD_TREASURES.slice(i + 1)) expect(overlaps(treasureBox(a.at), treasureBox(b.at)), `${a.id} over ${b.id}`).toBe(false);
    }
  });
});
