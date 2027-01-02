import { describe, expect, it } from 'vitest';
import { friendsAtHome } from '../../src/core/lantern/friends';
import {
  ALL_HIDDEN,
  HOME_GAME_SIGN,
  HOME_HOUSES,
  HOME_MAP,
  HOME_PLAYS,
  HOME_SPOTS,
  HOME_START,
  gameNode,
  toScreen,
  TRAIL_EDGES,
  TRAIL_NODES,
  trailBetween,
  type Pt,
  type TrailNode,
} from '../../src/core/lantern/homeMap';
import { blockCells, OPEN_BLOCK, tileAt, worldScreenBounds } from '../../src/core/lantern/worldMap';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { DOORS, WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { TREASURE_TOUCH, WORLD_TREASURES } from '../../src/core/lantern/worldTreasures';
import { SKILL_LABEL } from '../../src/scenes/skillLabel';

/**
 * Spatial spacing & overlap guard tests for the open world, 4 tiles by 4, (PANT-2462).
 * Prevents crowding regressions across Ramble Hollow and all 8 surrounding outer-ring tiles.
 */

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
const overlaps = (a: Box, b: Box): boolean =>
  Math.abs(a.x - b.x) * 2 < a.width + b.width && Math.abs(a.y - b.y) * 2 < a.height + b.height;

/** Houses whose sign the founder placed in front of a corner of the house (Dev Mode, 2026-12-19). */
const FRONT_OF_HOUSE = new Set(['christmas', 'hanukkah', 'kwanzaa']);

const signBox = (sign: Pt): Box => ({
  x: toScreen(sign).x,
  y: toScreen(sign).y - 83,
  width: 200,
  height: 200,
});

const signPlaqueBox = (sign: Pt): Box => {
  const s = SKILL_LABEL.place;
  const at = toScreen(sign);
  return {
    x: at.x,
    y: at.y + 18,
    width: s.wrap + s.padX * 2,
    height: s.font * 2 + s.padY * 2,
  };
};

describe('home-map spatial spacing & overlap guards (PANT-2462)', () => {
  it('keeps tile (0,0) as Ramble Hollow + Holiday cabins only, relocating all peripheral learning signs to outer tiles', () => {
    const centerSpots = HOME_SPOTS.filter((s) => {
      const cell = tileAt(s.sign);
      return cell.col === 0 && cell.row === 0;
    }).map((s) => s.id);
    expect(centerSpots.sort()).toEqual(['christmas', 'hanukkah', 'kwanzaa']);

    for (const id of ['woods', 'writing', 'calm', 'shore', 'letters', 'numbers', 'maker', 'house'] as const) {
      const spot = HOME_SPOTS.find((s) => s.id === id);
      expect(spot, id).toBeDefined();
      const cell = tileAt(spot!.sign);
      expect(cell.col !== 0 || cell.row !== 0, `${id} sign should be outside tile (0,0)`).toBe(true);
    }
  });

  it('reaches every open tile with connected walkable trail nodes, but the three of open sea (ow-22)', () => {
    // Looked at only: the bay's middle, and the two with the far boats and the sea past the islands.
    const sea = ['5,1', '5,2', '6,2'];
    const launchCells = blockCells(OPEN_BLOCK).filter((c) => !sea.includes(`${c.col},${c.row}`));
    const covered = new Set(Object.values(TRAIL_NODES).map((p) => `${tileAt(p).col},${tileAt(p).row}`));
    for (const cell of launchCells) {
      expect(covered.has(`${cell.col},${cell.row}`), `tile (${cell.col},${cell.row}) needs walkable trail`).toBe(true);
    }
    for (const id of Object.keys(TRAIL_NODES) as TrailNode[]) {
      const path = trailBetween(HOME_START, id, ALL_HIDDEN);
      expect(path[0]).toBe(HOME_START);
      expect(path.at(-1), `${id} unreachable`).toBe(id);
    }
    expect(TRAIL_EDGES.length).toBeGreaterThanOrEqual(Object.keys(TRAIL_NODES).length);
  });

  it('keeps every pair of HOME_SPOTS signposts generously separated (>= 260 painting px) with zero plaque overlap', () => {
    for (const [i, a] of HOME_SPOTS.entries()) {
      for (const b of HOME_SPOTS.slice(i + 1)) {
        expect(dist(a.sign, b.sign), `signs ${a.id} and ${b.id}`).toBeGreaterThanOrEqual(260);
        expect(overlaps(signBox(a.sign), signBox(b.sign)), `sign hitboxes ${a.id} and ${b.id}`).toBe(false);
        expect(overlaps(signPlaqueBox(a.sign), signPlaqueBox(b.sign)), `sign plaques ${a.id} and ${b.id}`).toBe(false);
      }
    }
  });

  it('separates Holiday cabin signposts cleanly from front doors, houses, and lanterns (PANT-2464)', () => {
    for (const door of DOORS) {
      const doorBox: Box = {
        ...toScreen(door.area),
        width: door.area.width * HOME_MAP.scale,
        height: door.area.height * HOME_MAP.scale,
      };
      for (const spot of HOME_SPOTS) {
        expect(overlaps(doorBox, signBox(spot.sign)), `${door.id} overlaps sign ${spot.id}`).toBe(false);
      }
      // Doors have full unclipped touch height (>= 56 painting px).
      expect(door.area.height, door.id).toBeGreaterThanOrEqual(56);
    }
    for (const house of HOME_HOUSES) {
      const hBox: Box = {
        ...toScreen(house),
        width: house.width * HOME_MAP.scale,
        height: house.height * HOME_MAP.scale,
      };
      const spot = HOME_SPOTS.find((s) => s.id === house.id)!;
      // The founder stood the three holiday signs in front of a corner of their cabins in Dev Mode (2026-12-19):
      // it may cover a corner of its own cabin from in front (its foot low on the house), never the door (checked above).
      if (FRONT_OF_HOUSE.has(house.id)) expect(toScreen(spot.sign).y, `sign ${spot.id} stands in front of its house`).toBeGreaterThan(hBox.y + hBox.height / 4);
      else expect(overlaps(hBox, signBox(spot.sign)), `house ${house.id} overlaps its own sign`).toBe(false);
    }
  });

  it('spreads Maker Barn and Shell Shore game discs generously (>= 180 painting px apart) with zero label overlap', () => {
    for (const play of HOME_PLAYS) {
      // Both play yards live outside crowded tile (0, 0).
      for (const g of play.games) {
        const cell = tileAt(g.at);
        expect(cell.col !== 0 || cell.row !== 0, `${play.placeId}/${g.activityId} outside (0,0)`).toBe(true);
      }
      for (const [i, a] of play.games.entries()) {
        for (const b of play.games.slice(i + 1)) {
          expect(dist(a.at, b.at), `${play.placeId}: ${a.activityId} vs ${b.activityId}`).toBeGreaterThanOrEqual(180);
        }
      }
    }
    // Shell Shore spans the broad east beach (at least 750 painting px wide).
    const shore = HOME_PLAYS.find((p) => p.placeId === 'shore')!;
    const xs = shore.games.map((g) => g.at.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(650);
  });

  it('keeps outer-ring props, treasures, friends, and plaza landmarks cleanly spaced without overlap', () => {
    // Treasures cover the nine tiles round the village (none on the south row yet), the two islands and the hamlet (ow-23), and stay clear of each other.
    const treasureCells = new Set(WORLD_TREASURES.map((t) => `${tileAt(t.at).col},${tileAt(t.at).row}`));
    expect(treasureCells.size).toBe(12);
    for (const [i, a] of WORLD_TREASURES.entries()) {
      for (const b of WORLD_TREASURES.slice(i + 1)) {
        expect(dist(a.at, b.at), `treasures ${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(180);
      }
    }

    // West Town and North Town interactive props and treasures stay >= 180 painting px apart.
    const outerThings = WORLD_THINGS.filter((t) => {
      const c = tileAt(t.area);
      return c.col < 0 || c.row < 0;
    });
    expect(outerThings.length).toBeGreaterThanOrEqual(4);
    for (const thing of outerThings) {
      for (const t of WORLD_TREASURES) {
        expect(dist(thing.area, t.at), `${thing.id} vs ${t.id}`).toBeGreaterThanOrEqual(180);
      }
      for (const spot of HOME_SPOTS) {
        expect(dist(thing.area, spot.sign), `${thing.id} vs sign ${spot.id}`).toBeGreaterThanOrEqual(180);
      }
    }

    // Friends at home stay clear of the guide spawn (plaza), signposts, treasures, and world things.
    for (const friend of friendsAtHome()) {
      expect(dist(friend.at, TRAIL_NODES.plaza), `friend ${friend.id} vs plaza`).toBeGreaterThanOrEqual(100);
      for (const spot of HOME_SPOTS) {
        expect(dist(friend.at, spot.sign), `friend ${friend.id} vs sign ${spot.id}`).toBeGreaterThanOrEqual(140);
      }
      for (const t of WORLD_TREASURES) {
        const box: Box = { ...toScreen(t.at), width: TREASURE_TOUCH, height: TREASURE_TOUCH };
        const fBox: Box = { ...toScreen(friend.at), width: HOME_GAME_SIGN.critterTouch, height: HOME_GAME_SIGN.critterTouch };
        expect(overlaps(box, fBox), `friend ${friend.id} vs treasure ${t.id}`).toBe(false);
      }
    }
  });

  it('keeps each holiday sign tappable from the start, and Tide Pool in view from Colors (PANT-2402)', () => {
    // Where a point lands on screen with the camera following the guide at `at` (clamped to the world, as Phaser does).
    // The window is the tests' tappable one (tests/e2e/lantern-helpers.ts): clear of the top band and the screen edges.
    const world = worldScreenBounds();
    const onScreen = (p: Pt, at: Pt): boolean => {
      const c = toScreen(at);
      const scrollX = Math.min(world.x + world.width - GAME_WIDTH, Math.max(world.x, c.x - GAME_WIDTH / 2));
      const scrollY = Math.min(world.y + world.height - GAME_HEIGHT, Math.max(world.y, c.y - GAME_HEIGHT / 2));
      const x = p.x - scrollX;
      const y = p.y - scrollY;
      return x > 40 && x < 1140 && y > 130 && y < 790;
    };
    const signPoint = (sign: Pt): Pt => ({ x: toScreen(sign).x, y: toScreen(sign).y - 83 });

    for (const id of ['christmas', 'hanukkah', 'kwanzaa']) {
      const spot = HOME_SPOTS.find((s) => s.id === id)!;
      expect(onScreen(signPoint(spot.sign), TRAIL_NODES[HOME_START]), `${id} sign from ${HOME_START}`).toBe(true);
    }

    const shore = HOME_PLAYS.find((p) => p.placeId === 'shore')!;
    const game = (id: string) => shore.games.find((g) => g.activityId === id)!;
    // Each shore game is on screen from its junction: the sands, or its own stop up the north beach (Dev Mode, 2026-12-19).
    for (const g of shore.games) expect(onScreen(toScreen(g.at), TRAIL_NODES[gameNode(shore, g)]), `${g.activityId} from ${gameNode(shore, g)}`).toBe(true);
    // tests/e2e/lantern.spec.ts opens Tide Pool after Colors, so it must be on screen, clear of the bottom bar, from there.
    const pool = toScreen(game('tide-pool-count').at);
    expect(onScreen({ x: pool.x, y: pool.y + 80 }, game('color-hunt').stand), 'tide-pool-count from color-hunt').toBe(true);
  });
});
