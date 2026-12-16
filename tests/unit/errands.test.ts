import { describe, expect, it } from 'vitest';
import { line } from '../../src/content';
import { AMBIENT_CREATURES } from '../../src/core/lantern/ambientCreatures';
import {
  ERRAND_DUSK,
  ERRAND_IDS,
  ERRAND_LINES,
  ERRAND_TRIGGERS,
  ERRANDS,
  errandsMark,
  errandStepDone,
  findErrand,
  FIREFLY_ERRAND,
  isErrandId,
  lanternGlow,
  nextErrandStep,
} from '../../src/core/lantern/errands';
import { TRAIL_EDGES, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { findTile, inBlock, LAUNCH_BLOCK, tileAt } from '../../src/core/lantern/worldMap';
import { Progress } from '../../src/core/progress';
import type { KeyValueStore } from '../../src/core/sound';

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

describe('lantern errands data (PANT-2651)', () => {
  it('every errand has a unique id, a painted launch tile, spots on that tile with 64 px targets, and steps', () => {
    expect(ERRANDS.length).toBeGreaterThan(0);
    expect(new Set(ERRAND_IDS).size).toBe(ERRAND_IDS.length);
    expect(isErrandId('no-such-errand')).toBe(false);
    expect(findErrand('no-such-errand')).toBeUndefined();
    for (const errand of ERRANDS) {
      expect(findErrand(errand.id)).toBe(errand);
      expect(inBlock(LAUNCH_BLOCK, errand.tile.col, errand.tile.row), `${errand.id} tile`).toBe(true);
      expect(findTile(errand.tile.col, errand.tile.row), `${errand.id} tile`).toBeDefined();
      expect(new Set(errand.spots.map((s) => s.id)).size).toBe(errand.spots.length);
      const tiles = [errand.tile, ...(errand.moreTiles ?? [])];
      for (const t of tiles) expect(findTile(t.col, t.row), `${errand.id} tile ${t.col},${t.row}`).toBeDefined();
      for (const spot of errand.spots) {
        expect(tiles, `${errand.id}/${spot.id} tile`).toContainEqual(tileAt(spot.at));
        if (spot.node) expect(Object.hasOwn(TRAIL_NODES, spot.node), `${errand.id}/${spot.id} node`).toBe(true);
        expect(spot.touch, `${errand.id}/${spot.id} touch`).toBeGreaterThanOrEqual(64);
      }
      expect(errand.steps.length).toBeGreaterThan(0);
    }
  });

  it('every step names a real spot kind, critter, or junction, and every unlocked edge joins real junctions', () => {
    for (const errand of ERRANDS) {
      const kinds = new Set(errand.spots.map((s) => s.kind));
      for (const [i, step] of errand.steps.entries()) {
        const label = `${errand.id} step ${i + 1}`;
        expect(ERRAND_TRIGGERS, label).toContain(step.trigger);
        if (step.trigger === 'tapSpot') expect(kinds.has(step.spot ?? ''), `${label} spot ${step.spot}`).toBe(true);
        if (step.trigger === 'tapCritter') expect(AMBIENT_CREATURES.map((c) => c.id), label).toContain(step.spot);
        if (step.trigger === 'reachNode') expect(Object.hasOwn(TRAIL_NODES, step.node ?? ''), `${label} node`).toBe(true);
      }
      // A kind tapped n times needs n spots of that kind (each one is used up).
      for (const kind of kinds) {
        const taps = errand.steps.filter((s) => s.trigger === 'tapSpot' && s.spot === kind).length;
        expect(errand.spots.filter((s) => s.kind === kind).length, `${errand.id} ${kind}`).toBeGreaterThanOrEqual(taps);
      }
      for (const [a, b] of errand.unlocksEdges ?? []) {
        expect(Object.hasOwn(TRAIL_NODES, a) && Object.hasOwn(TRAIL_NODES, b), `${errand.id} edge ${a}-${b}`).toBe(true);
        expect(TRAIL_EDGES.some(([x, y]) => (x === a && y === b) || (x === b && y === a)), `${a}-${b} is new`).toBe(false);
      }
    }
  });

  it('every errand line exists in the line catalog and is 8 words or fewer', () => {
    expect(ERRAND_LINES).toContain('lantern.dusk.goodnight');
    for (const id of ERRAND_LINES) {
      const text = line(id);
      expect(text.length, id).toBeGreaterThan(0);
      expect(text.trim().split(/\s+/).length, `${id}: "${text}"`).toBeLessThanOrEqual(8);
    }
  });

  it('the firefly walk needs dusk, three fireflies, then the hedgehog', () => {
    const [f1, f2, f3, hog] = FIREFLY_ERRAND.steps;
    expect(nextErrandStep(FIREFLY_ERRAND, undefined)).toBe(f1);
    expect(nextErrandStep(FIREFLY_ERRAND, { step: 3, done: false })).toBe(hog);
    expect(nextErrandStep(FIREFLY_ERRAND, { step: 4, done: true })).toBeUndefined();
    const dusk = ERRAND_DUSK;
    expect(errandStepDone(f1!, { trigger: 'tapSpot', spot: 'firefly', dusk })).toBe(true);
    expect(errandStepDone(f1!, { trigger: 'tapSpot', spot: 'firefly', dusk: 0.5 })).toBe(false);
    expect(errandStepDone(f2!, { trigger: 'tapSpot', spot: 'hedgehog', dusk })).toBe(false);
    expect(errandStepDone(f3!, { trigger: 'tapSpot', spot: 'firefly', dusk: 1 })).toBe(true);
    expect(errandStepDone(hog!, { trigger: 'tapSpot', spot: 'hedgehog', dusk: 1 })).toBe(true);
    expect(errandStepDone(hog!, { trigger: 'tapCritter', spot: 'hedgehog', dusk: 1 })).toBe(false);
    expect([0, 1, 2, 3, 4].map(lanternGlow)).toEqual([0.12, 0.3, 0.6, 1, 1]);
  });

  it('writes the errands hook as id:step, with :done once finished', () => {
    expect(errandsMark(undefined)).toBe('');
    expect(errandsMark({ 'firefly-lantern': { step: 2, done: false } })).toBe('firefly-lantern:2');
    expect(errandsMark({ 'firefly-lantern': { step: 4, done: true } })).toBe('firefly-lantern:done');
    expect(errandsMark({ 'firefly-lantern': { step: 1, done: true } })).toBe('firefly-lantern:1:done');
  });
});

describe('Progress errand persistence (PANT-2651)', () => {
  it('saves the step per child, earns the keepsake once, replays, survives reload, and resets', () => {
    const store = memoryStore();
    const p = new Progress(store);
    expect(p.errandProgress('firefly-lantern')).toBeUndefined();
    expect(p.errandKeepsakes).toEqual([]);
    for (let i = 1; i <= 3; i++) {
      expect(p.advanceErrand('firefly-lantern')).toBe(false);
      expect(p.errandProgress('firefly-lantern')).toEqual({ step: i, done: false });
    }
    // A step reached is kept even if the child leaves (or the dial turns back to day).
    expect(new Progress(store).errandProgress('firefly-lantern')).toEqual({ step: 3, done: false });
    expect(p.advanceErrand('firefly-lantern')).toBe(true);
    expect(p.errandKeepsakes).toEqual(['firefly-lantern']);
    expect(p.advanceErrand('firefly-lantern')).toBe(false);
    expect(p.advanceErrand('unknown')).toBe(false);

    const reloaded = new Progress(store);
    expect(reloaded.errandProgress('firefly-lantern')).toEqual({ step: 4, done: true });
    reloaded.replayErrand('firefly-lantern');
    expect(reloaded.errandProgress('firefly-lantern')).toEqual({ step: 0, done: true });
    expect(reloaded.errandKeepsakes).toEqual(['firefly-lantern']);
    for (let i = 1; i <= 4; i++) expect(reloaded.advanceErrand('firefly-lantern')).toBe(false);
    expect(reloaded.errands).toEqual({ 'firefly-lantern': { step: 4, done: true } });

    reloaded.reset();
    expect(reloaded.errandProgress('firefly-lantern')).toBeUndefined();
    expect(reloaded.errandKeepsakes).toEqual([]);
  });

  it('drops unknown errands and out-of-range steps when loading', () => {
    const store = memoryStore();
    store.setItem(
      'kla.progress',
      JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], errands: { 'firefly-lantern': { step: 9 }, nope: { step: 1 }, 'tea-picnic': { step: 1 }, 'lantern-shortcut': { step: 7 } } }] }),
    );
    const p = new Progress(store);
    // A step past the end is dropped, and with nothing done the record goes too.
    expect(p.errandProgress('firefly-lantern')).toBeUndefined();
    expect(p.errandProgress('nope')).toBeUndefined();
    // A known errand part-way through is kept.
    expect(p.errandProgress('tea-picnic')).toEqual({ step: 1, done: false });
    expect(p.errandProgress('lantern-shortcut')).toBeUndefined();
  });
});
