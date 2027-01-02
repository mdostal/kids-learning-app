import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import LEDA from '../../content/voice/leda.json';
import { LINES } from '../../src/content';
import { critterSpots } from '../../src/core/activities/finds/everywhere';
import { gameSignKey, LANTERN_ASSETS, signKey } from '../../src/core/lantern/assets';
import { BEACH_HUTS } from '../../src/core/lantern/beachHuts';
import { CULTURAL_TOWNS, tileBlocksGap } from '../../src/core/lantern/culturalTowns';
import { toSegment } from '../../src/core/lantern/devMapOps';
import { doorSpot, findSpot, gameNode, HOME_DOORS, HOME_GAME_SIGN, HOME_MAP, HOME_PLAYS, HOME_SPOTS, HOME_START, livesAtDoor, restNode, SPOT_CRITTERS, spotFor, spotNode, toScreen, TRAIL_EDGES, TRAIL_NODES, trailBetween, trailNode, type HomePlay, type Pt, type TrailNode, type Visitor } from '../../src/core/lantern/homeMap';
import { insideOutline, PAINTED_BLOCKERS } from '../../src/core/lantern/paintedGround';
import { movedOut, placeGames, roomGames, signActivities, signDoors, signRooms, signSkill, signStars, spotForActivity } from '../../src/core/lantern/signRooms';
import { inBlock, OPEN_BLOCK } from '../../src/core/lantern/tileBlocks';
import { blockCells, HOME_TILE_ID, sharpLimit, tileAt, tileId, tilePlan, tilesTouching, WORLD_BOUNDS } from '../../src/core/lantern/worldMap';
import { LIGHTHOUSE, pickAt, SEWING_BARN, WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET } from '../../src/core/layout';
import { archway, Navigator, type Place } from '../../src/core/navigation';
import { textHash, withVoicePack } from '../../src/core/voicePack';
import { allActivities, findWorld, SceneKey, WORLDS, zonesOf } from '../../src/core/worlds';
import { SKILL_LABEL } from '../../src/scenes/skillLabel';
import before from './homeMap-before-east.json' with { type: 'json' };
import { overlaps, tappables, type Box } from './homeMapBoxes';

/*
 * The coast opens (ow-18, .pHive/epics/open-world/docs/east-design.md): two more columns of tiles with the oasis, the
 * crossing over the stones, Word Beach and the south bank. The six word games of Picture Pond move to the beach huts.
 * The size of the block is in openSouth.test.ts and worldMap.test.ts, the pins on the picture map in signRooms.test.ts
 * and mapSlide.test.ts, and what needs a browser in tests/e2e/open-east.spec.ts.
 */

const WALKS: Visitor = { painted: true, locked: false };
const LOCKED: Visitor = { painted: true, locked: true };
const FLAT: Visitor = { painted: false, locked: false };
const SIX = ['blend-it', 'first-sound', 'missing-letter', 'picture-word', 'rhyme-time', 'syllable-clap'];

const letters = findWorld('letters')!;
const pond = zonesOf(letters).find((z) => z.id === 'picture-pond')!;
const pondAt = zonesOf(letters).indexOf(pond);
const ids = (list: readonly { id: string }[]): string[] => list.map((a) => a.id);
const inEast = (p: Pt): boolean => tileAt(p).col >= 2;
const nodeIds = Object.keys(TRAIL_NODES) as TrailNode[];
/** Of the coast: the islands east of it came later (ow-22). */
const eastNodes = nodeIds.filter((id) => inEast(TRAIL_NODES[id]) && tileAt(TRAIL_NODES[id]).col <= 3);
const huts = HOME_DOORS.filter((d) => d.placeId === 'letters');
const sign = findSpot('huts')!;
const nodeOf = (d: (typeof huts)[number]): TrailNode => gameNode({ node: spotNode(sign) } as HomePlay, d);
const S = HOME_GAME_SIGN;
const disc = (d: { at: Pt }): Box => ({ ...toScreen(d.at), width: S.touch, height: S.touch });

describe('the land of the coast can be walked (AC1)', () => {
  it.each(blockCells({ cols: [2, 3], rows: [-1, 2] }).map((c) => [c.col, c.row]))('a trail leads from the plaza onto tile %i,%i, with nothing to find first', (col, row) => {
    const here = eastNodes.filter((id) => tileAt(TRAIL_NODES[id]).col === col && tileAt(TRAIL_NODES[id]).row === row);
    expect(here, `junctions on tile ${col},${row}`).not.toEqual([]);
    for (const id of here) expect(trailBetween(HOME_START, id).at(-1), id).toBe(id);
  });

  it('from Shell Shore to the huts is one walk over the stones, and the only trails that touch the sea are there', () => {
    const path = trailBetween('sands', 'huts');
    expect(path).toEqual(expect.arrayContaining(['coastRock', 'coastStones', 'sandbar', 'huts']));
    expect(path.every((id) => tileAt(TRAIL_NODES[id]).row >= 0)).toBe(true);
  });

  it.each(['the sea', 'lighthouse', 'huts?', 'barn', 'river', 'fence'])('%s: ground no trail crosses', (word) => {
    // Listed is enough: paintedGround.test.ts keeps every trail and junction off every outline.
    expect(PAINTED_BLOCKERS.filter((b) => new RegExp(`\\b${word}\\b`, 'i').test(b.about) && b.outline.some(inEast))).not.toEqual([]);
  });

  it('every junction, sign and game of the land before keeps its id, and a junction its place', () => {
    const lost = Object.entries(before.nodes as Record<string, number[]>).filter(([id, [x, y]]) => {
      const now = TRAIL_NODES[id as TrailNode] as Pt | undefined;
      return !now || Math.hypot(now.x - x!, now.y - y!) > 40;
    });
    expect(lost).toEqual([]);
    expect(HOME_SPOTS.map((s) => s.id)).toEqual(expect.arrayContaining(before.signs));
    expect([...HOME_PLAYS.flatMap((p) => p.games.map((g) => `${p.placeId}/${g.activityId}`)), ...HOME_DOORS.map((d) => `${d.placeId}/${d.activityId}`)]).toEqual(expect.arrayContaining(before.games));
  });

  it('a junction of the coast has a name no version before had, so an older version opens on the plaza', () => {
    for (const id of eastNodes) {
      expect(id).toMatch(/^[A-Za-z][A-Za-z0-9-]{0,31}$/);
      expect(Object.hasOwn(before.nodes, id), `${id} was a junction before`).toBe(false);
      expect(trailNode(id), id).toBe(id);
    }
  });
});

describe('the sign and the doors of Word Beach (AC2, AC5)', () => {
  it('is an open-air sign: the six games of Picture Pond stand there, and there is no room behind it', () => {
    expect(sign.placeId).toBeUndefined();
    expect(signRooms(sign)).toEqual([]);
    expect(ids(signDoors(sign).map((d) => d.game)).sort()).toEqual(SIX);
    expect(ids(pond.activities).sort()).toEqual(SIX);
    for (const d of huts) expect(doorSpot(d)?.id).toBe('huts');
  });

  it('has its picture and its greeting in the recorded voice, and never asks "go in?"', () => {
    expect(signSkill(sign)).toBe('Hearing and building words');
    const asset = LANTERN_ASSETS.find((a) => a.key === signKey('huts'));
    expect(existsSync(`public/assets/lantern/${asset!.file}`)).toBe(true);
    const line = LINES.get('lantern.here.huts');
    expect(line?.text).toBe('Word Beach! Every little hut has a word game. Tap one!');
    expect(LINES.has('lantern.ask.huts')).toBe(false);
    const clip = textHash(line!.text);
    expect(withVoicePack(LINES, LEDA, 'x/').get('lantern.here.huts')?.audio).toBe(`x/${clip}.ogg`);
    expect(existsSync(`public/audio/voice/leda/${clip}.ogg`)).toBe(true);
  });

  it('each game has its round picture and its painted thing, a hut or the deck chair', () => {
    expect(Object.keys(BEACH_HUTS).sort()).toEqual(SIX);
    for (const d of huts) {
      const asset = LANTERN_ASSETS.find((a) => a.key === gameSignKey(d.activityId));
      expect(asset, d.activityId).toBeDefined();
      expect(existsSync(`public/assets/lantern/${asset!.file}`), asset!.file).toBe(true);
      expect(d.thing.outline, d.activityId).toEqual(BEACH_HUTS[d.activityId as keyof typeof BEACH_HUTS]);
    }
  });

  it('the round signs stand 180 px apart on the screen or more, each big enough for a finger', () => {
    expect(S.touch).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    for (const [i, a] of huts.entries()) {
      for (const b of huts.slice(i + 1)) expect(Math.hypot(toScreen(a.at).x - toScreen(b.at).x, toScreen(a.at).y - toScreen(b.at).y), `${a.activityId} and ${b.activityId}`).toBeGreaterThanOrEqual(180);
      for (const [name, box] of tappables().filter(([n]) => !n.startsWith('thing '))) expect(overlaps(disc(a), box), `${a.activityId} over ${name}`).toBe(false);
    }
  });

  it('the round sign nearest to the foot of a hut\'s steps is its own (ow-20: the frog of the striped hut stood before the green door)', () => {
    for (const d of huts) {
      const foot = d.thing.outline![0]!; // every outline begins at the near corner of the lowest step
      const nearest = [...huts].sort((a, b) => Math.hypot(a.at.x - foot.x, a.at.y - foot.y) - Math.hypot(b.at.x - foot.x, b.at.y - foot.y))[0]!;
      expect(nearest.activityId).toBe(d.activityId);
      expect(Math.hypot(d.at.x - foot.x, d.at.y - foot.y), d.activityId).toBeLessThan(110);
    }
  });

  it('the middle of each hut and its steps are its own: no round sign and no other hut lies on them', () => {
    for (const d of huts) {
      const outline = d.thing.outline!;
      // The hut in front has what two outlines share, so a point a child aims at belongs to one hut only.
      const middle = { x: d.thing.x, y: d.thing.y };
      expect(insideOutline(middle, outline), d.activityId).toBe(true);
      for (const o of huts) {
        if (o !== d) expect(insideOutline(middle, o.thing.outline!), `${d.activityId} and ${o.activityId}`).toBe(false);
        expect(Math.hypot(toScreen(o.at).x - toScreen(middle).x, toScreen(o.at).y - toScreen(middle).y), `${o.activityId}'s sign on ${d.activityId}`).toBeGreaterThan(S.touch / 2);
      }
    }
  });

  it('the guide plays beside the sign, off everything painted, and wakes at the sign next time', () => {
    for (const d of huts) {
      expect(PAINTED_BLOCKERS.filter((b) => insideOutline(d.stand, b.outline)).map((b) => b.id), d.activityId).toEqual([]);
      const [stand, own] = [toScreen(d.stand), toScreen(d.at)];
      expect(Math.hypot(stand.x - own.x, stand.y - own.y), d.activityId).toBeLessThanOrEqual(170);
      expect(TRAIL_EDGES.some((e) => e.includes(nodeOf(d))), d.activityId).toBe(true);
      expect(trailBetween(HOME_START, restNode(d.stand)).length, d.activityId).toBeGreaterThan(1);
    }
  });

  it('from the junction a game is played at, its round sign is on the screen under the top bar', () => {
    for (const d of huts) {
      const at = toScreen(TRAIL_NODES[nodeOf(d)]);
      const right = (WORLD_BOUNDS.x + WORLD_BOUNDS.width) * HOME_MAP.scale;
      const cam = { x: Math.min(right - GAME_WIDTH, at.x - GAME_WIDTH / 2), y: at.y - GAME_HEIGHT / 2 };
      const b = disc(d);
      expect(b.x - b.width / 2 - cam.x, `${d.activityId} left`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width / 2 - cam.x, `${d.activityId} right`).toBeLessThanOrEqual(GAME_WIDTH);
      expect(b.y - b.height / 2 - cam.y, `${d.activityId} top`).toBeGreaterThanOrEqual(118);
      expect(b.y + b.height / 2 - cam.y, `${d.activityId} bottom`).toBeLessThanOrEqual(GAME_HEIGHT);
    }
  });
});

describe('the one rule: Picture Pond has moved out for a child who walks (AC3)', () => {
  it('for a child who can walk there; not for one locked in, nor in the flat look', () => {
    for (const id of SIX) {
      expect(livesAtDoor('letters', id, WALKS)?.activityId, id).toBe(id);
      for (const who of [LOCKED, FLAT]) expect(livesAtDoor('letters', id, who), id).toBeUndefined();
    }
    expect(movedOut('letters', pond, WALKS)?.id).toBe('huts');
    for (const who of [LOCKED, FLAT]) {
      expect(movedOut('letters', pond, who)).toBeUndefined();
      expect(ids(roomGames('letters', pond, who))).toEqual(ids(pond.activities));
    }
  });

  it('no other room has moved out, but Number Pier later (ow-22)', () => {
    const out = WORLDS.flatMap((w) => zonesOf(w).filter((z) => movedOut(w.id, z, WALKS)).map((z) => `${w.id}/${z.id}`));
    expect([...out].sort()).toEqual(['letters/picture-pond', 'numbers/number-pier']);
  });

  it('the schoolhouse leads to the Word Tree alone, and a locked child still walks on to Picture Pond', () => {
    const words = findSpot('words')!;
    expect(ids(signRooms(words))).toEqual(['word-tree']);
    expect(ids(signRooms(words, LOCKED))).toEqual(['picture-pond', 'word-tree']);
    const treeAt = zonesOf(letters).findIndex((z) => z.id === 'word-tree');
    const towards = treeAt > pondAt ? 'back' : 'next';
    expect(archway('letters', treeAt, towards, null)).toEqual({ to: 'map', sign: 'words' });
    expect(archway('letters', treeAt, towards, { kind: 'world', worldId: 'letters' })).toEqual({ to: 'room', zone: pondAt });
    expect(archway('letters', treeAt, towards, null, false)).toEqual({ to: 'room', zone: pondAt });
  });

  it('each star is counted once: at the sign a child finds the game', () => {
    const all = { isDone: () => true, starsIn: () => allActivities(letters).length };
    expect(signStars(sign, all, WALKS)).toBe(6);
    const mine = HOME_SPOTS.filter((s) => s.placeId === 'letters');
    for (const s of mine) expect(signStars(s, all, WALKS), s.id).toBe(signActivities(s, WALKS).length);
    expect(mine.reduce((n, s) => n + signStars(s, all, WALKS), 0) + 6).toBe(allActivities(letters).length);
    expect(placeGames(letters, WALKS).some((a) => SIX.includes(a.id))).toBe(false);
    expect(placeGames(letters, LOCKED)).toEqual(allActivities(letters));
  });
});

describe('every way to a word game leads to the beach (AC4)', () => {
  const nav = (who: Visitor): { n: Navigator; started: Place[] } => {
    const started: Place[] = [];
    const n = new Navigator((p) => started.push(p), undefined, (w, a) => livesAtDoor(w, a, who) !== undefined);
    n.enterWorld('numbers');
    n.arrived();
    started.length = 0;
    return { n, started };
  };

  it('today\'s path, the sticker book and the big map show the sign of the huts; a locked child\'s room is the schoolhouse\'s', () => {
    for (const id of SIX) {
      expect(spotForActivity('letters', id, WALKS)?.id, id).toBe('huts');
      expect(spotForActivity('letters', id, LOCKED)?.id, id).toBe(spotFor('letters', 'picture-pond')!.id);
    }
  });

  it('a game asked for from a room opens over the map at the huts; for a locked child in Picture Pond', () => {
    for (const id of SIX) {
      const a = nav(WALKS);
      expect(a.n.openActivity('letters', id, true), id).toBe(true);
      expect(a.started).toEqual([{ scene: SceneKey.Hub, at: 'huts', openActivity: { worldId: 'letters', activityId: id } }]);
      const b = nav(LOCKED);
      expect(b.n.openActivity('letters', id), id).toBe(true);
      expect(b.started).toEqual([{ scene: SceneKey.World, worldId: 'letters', zone: pondAt, open: id }]);
    }
  });

  it('the critter of Picture Pond is the same find, on the sand by the huts', () => {
    const c = SPOT_CRITTERS.find((x) => x.id === 'critter-letters-picture-pond')!;
    expect(critterSpots(WORLDS).map((x) => x.id)).toContain(c.id);
    expect(tileAt(c.at)).toEqual({ col: 3, row: 1 });
    expect(c.node && Math.hypot(TRAIL_NODES[c.node].x - c.at.x, TRAIL_NODES[c.node].y - c.at.y)).toBeLessThan(200);
    expect(PAINTED_BLOCKERS.filter((b) => insideOutline(c.at, b.outline))).toEqual([]);
  });
});

describe('the lighthouse and the sewing barn answer a knock (AC6)', () => {
  it('wherever the house is touched its nearest window lights, and not while it is lit', () => {
    expect([LIGHTHOUSE.tap, SEWING_BARN.tap]).toEqual(['knock', 'knock']);
    expect(pickAt(LIGHTHOUSE, { x: 4640, y: 0 }, new Set())?.id).toBe('upper-window');
    expect(pickAt(LIGHTHOUSE, { x: 4640, y: 230 }, new Set())?.id).toBe('lower-window');
    for (const at of [{ x: 4400, y: 1950 }, { x: 4800, y: 1750 }]) {
      expect(insideOutline(at, SEWING_BARN.outline!)).toBe(true);
      expect(pickAt(SEWING_BARN, at, new Set())?.id).toBe('loft-window');
    }
    expect(pickAt(SEWING_BARN, { x: 4577, y: 1914 }, new Set(['loft-window']))).toBeUndefined();
  });

  it('each window lights along its own painted glass, inside the house (ow-20)', () => {
    for (const t of [LIGHTHOUSE, SEWING_BARN]) {
      for (const part of t.parts) {
        expect(part.pane, part.id).toHaveLength(4);
        for (const p of part.pane!) expect(insideOutline(p, t.outline!), `${part.id} ${p.x},${p.y}`).toBe(true);
        expect(insideOutline(part.at, part.pane!), part.id).toBe(true);
      }
    }
  });

  it('nobody can walk to either: the nearest trail stays off it', () => {
    for (const t of [LIGHTHOUSE, SEWING_BARN]) {
      expect(WORLD_THINGS).toContain(t);
      for (const part of t.parts) {
        const near = Math.min(...TRAIL_EDGES.map(([a, b]) => toSegment(part.at, TRAIL_NODES[a], TRAIL_NODES[b]).d));
        expect(near, `${t.id}/${part.id}`).toBeGreaterThan(100);
      }
    }
  });
});

describe('memory (AC8)', () => {
  it('over every trail there and back at most 16 normal tiles are held, at most three sharp ones above twelve, and the coast\'s eight are all seen', () => {
    const [w, h] = [GAME_WIDTH / HOME_MAP.scale, GAME_HEIGHT / HOME_MAP.scale];
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
    const B = WORLD_BOUNDS;
    const along = (line: readonly Pt[]): Pt[] =>
      line.slice(1).flatMap((b, i) => {
        const a = line[i]!;
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 20));
        return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
      });
    const shown = new Set<string>([HOME_TILE_ID]);
    const seen = new Set<string>();
    let most = 0;
    let inAll = 0;
    const stand = (at: Pt): void => {
      const plan = tilePlan(at, shown);
      for (const t of plan.load) shown.add(t.id);
      const held = shown.size;
      const view = { x: clamp(at.x - w / 2, B.x, B.x + B.width - w), y: clamp(at.y - h / 2, B.y, B.y + B.height - h), width: w, height: h };
      most = Math.max(most, held);
      inAll = Math.max(inAll, held + 4 * Math.min(tilesTouching(view, 120).length, sharpLimit(held)));
      for (const id of plan.drop) shown.delete(id);
      for (const id of shown) seen.add(id);
    };
    for (const id of nodeIds) {
      const there = trailBetween(HOME_START, id).map((n) => TRAIL_NODES[n] as Pt);
      if (there.length < 2) continue;
      for (const at of [...along(there), ...along([...there].reverse())]) stand(at);
    }
    expect(blockCells({ cols: [2, 3], rows: [-1, 2] }).map((c) => tileId(c.col, c.row)).filter((id) => !seen.has(id))).toEqual([]);
    expect(most).toBeLessThanOrEqual(16);
    expect(inAll).toBeLessThanOrEqual(12 + 4 * 4);
  });
});

describe('the far towns (AC9)', () => {
  it.each(CULTURAL_TOWNS.map((t) => t.id))('%s keeps one clear tile from the open land, and its way out starts on it', (id) => {
    const town = CULTURAL_TOWNS.find((t) => t.id === id)!;
    expect(tileBlocksGap(town.boundary, OPEN_BLOCK)).toBeGreaterThanOrEqual(1);
    const cell = tileAt(town.launchGate);
    expect(inBlock(OPEN_BLOCK, cell.col, cell.row)).toBe(true);
  });
});

describe('what is written about the limits (AC10)', () => {
  it('the limit of the install is the founder\'s, and as it was', () => {
    expect(readFileSync('scripts/budget.mjs', 'utf8')).toMatch(/maxBytes:\s*55\s*\*/);
  });
});

describe('the label of Word Beach with the words on signs', () => {
  it('stands clear of the round signs, of their labels and of the guide, however wide the tablet’s font draws them', () => {
    // Two lines of words, each twice as high as its letters, in the widest box. Labels closer than 8 px are moved apart.
    const largest = (k: 'place' | 'homeGame', at: Pt): Box => {
      const box = { width: SKILL_LABEL[k].wrap + 2 * SKILL_LABEL[k].padX, height: 4 * SKILL_LABEL[k].font + 2 * SKILL_LABEL[k].padY };
      return { x: at.x, y: at.y + box.height / 2, ...box };
    };
    const guide = (at: Pt): Box => ({ x: toScreen(at).x, y: toScreen(at).y - 70, width: 110, height: 150 });
    expect(sign.labelUnder).toBe(true);
    const foot = toScreen(sign.sign);
    const label = largest('place', { x: foot.x, y: foot.y + 12 });
    const near = { ...label, width: label.width + 16, height: label.height + 16 };
    for (const d of huts) {
      expect(overlaps(near, disc(d)), d.activityId).toBe(false);
      expect(overlaps(near, largest('homeGame', { x: toScreen(d.at).x, y: toScreen(d.at).y + S.size / 2 + 6 })), `label of ${d.activityId}`).toBe(false);
      expect(overlaps(label, guide(d.stand)), `the guide at ${d.activityId}`).toBe(false);
    }
    expect(overlaps(label, guide(TRAIL_NODES[spotNode(sign)])), 'the guide as he greets').toBe(false);
  });

  it('and the guide at any of the huts’ signs does not stand before the big sign (ow-20: after Rhymes he covered it)', () => {
    const board = toScreen(sign.sign);
    for (const d of huts) {
      const foot = toScreen(d.stand);
      expect(overlaps({ x: foot.x, y: foot.y - 70, width: 110, height: 150 }, { x: board.x, y: board.y - 83, width: 200, height: 200 }), d.activityId).toBe(false);
    }
  });
});
