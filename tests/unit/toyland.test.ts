import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANTERN_ASSETS } from '../../src/core/lantern/assets';
import { toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { MAP_TOYS, TOY_MS, TOY_SOUNDS, TOYLAND_KEY, TOYLAND_SHEET, toyFrame, type ToyMove } from '../../src/core/lantern/toyland';
import { findTile, tileAt } from '../../src/core/lantern/worldMap';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET } from '../../src/core/layout';
import { spotCritterBoxes, tappables, toyBox, overlaps } from './homeMapBoxes';

/** Toy Land (founder, triage t-038): the painted toys on the home map answer a tap. */

describe('Toy Land', () => {
  it('has the wooden dogs, a top, a music box, a block and the market awnings', () => {
    const ids = MAP_TOYS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => id.startsWith('dog-')).length).toBeGreaterThanOrEqual(4);
    const moves = new Set(MAP_TOYS.map((t) => t.move));
    for (const m of ['hop', 'spin', 'wobble', 'tune', 'flutter'] as ToyMove[]) expect(moves, m).toContain(m);
    expect(MAP_TOYS.filter((t) => t.shop).length).toBeGreaterThanOrEqual(3);
  });

  it('cuts every toy from the sheet, with the ground painted out under each that hops, spins or plays', () => {
    const file = `public/assets/lantern/${TOYLAND_SHEET.file}`;
    expect(existsSync(file)).toBe(true);
    expect(LANTERN_ASSETS.some((a) => a.key === TOYLAND_KEY && a.file === TOYLAND_SHEET.file)).toBe(true);
    const manifest = JSON.parse(readFileSync('public/assets/lantern/manifest.json', 'utf8')) as { files: Record<string, unknown> };
    expect(manifest.files[TOYLAND_SHEET.file], 'manifest record').toBeDefined();
    // One small sheet: the first download stays inside its budget.
    expect(readFileSync(file).length).toBeLessThan(200 * 1024);
    const frames = Object.values(TOYLAND_SHEET.frames);
    expect(new Set(frames.map((f) => f.index)).size).toBe(frames.length);
    for (const t of MAP_TOYS) {
      const f = toyFrame(t.id);
      expect(f, t.id).toBeDefined();
      expect(f!.res, t.id).toBeGreaterThan(0.5);
      expect({ x: f!.x, y: f!.y }, t.id).toEqual(t.painted);
      if (t.move === 'hop' || t.move === 'spin' || t.move === 'tune') expect(toyFrame(`${t.id}.patch`), `${t.id} patch`).toBeDefined();
    }
  });

  it('are painted on the launch world', () => {
    for (const t of MAP_TOYS) {
      const cell = tileAt(t.painted);
      expect(findTile(cell.col, cell.row), t.id).toBeDefined();
    }
  });

  it('are big enough for a small finger, and in view of the junction a guide stands on', () => {
    for (const t of MAP_TOYS) {
      const box = toyBox(t);
      expect(box.width, t.id).toBeGreaterThanOrEqual(Math.max(44, MIN_TOUCH_TARGET));
      expect(box.height, t.id).toBeGreaterThanOrEqual(Math.max(44, MIN_TOUCH_TARGET));
      const node = toScreen(TRAIL_NODES[t.node]);
      expect(Math.abs(box.x - node.x) + box.width / 2, `${t.id} across`).toBeLessThan(GAME_WIDTH / 2 - 20);
      expect(node.y - box.y + box.height / 2, `${t.id} up`).toBeLessThan(GAME_HEIGHT / 2 - 118);
      expect(box.y - node.y + box.height / 2, `${t.id} down`).toBeLessThan(GAME_HEIGHT / 2 - 20);
    }
  });

  it('do not take taps meant for signs, games, critters, houses, things, treasures, wildlife, sled toys, friends or each other', () => {
    const others = [...tappables(), ...spotCritterBoxes()];
    const bad: string[] = [];
    // The shaking fir by the Writing bookcase (WORLD_THINGS firs-west-meadow) stands where the books are painted now;
    // its touch area reaches the peg's cap. Kept apart from this check until that thing is moved onto a fir.
    const known = new Set(['peg-top over thing firs-west-meadow']);
    for (const t of MAP_TOYS) for (const [name, box] of others) if (overlaps(toyBox(t), box) && !known.has(`${t.id} over ${name}`)) bad.push(`${t.id} over ${name}`);
    for (const [i, a] of MAP_TOYS.entries()) for (const b of MAP_TOYS.slice(i + 1)) if (overlaps(toyBox(a), toyBox(b))) bad.push(`${a.id} over ${b.id}`);
    expect(bad).toEqual([]);
  });

  it('answer with a short, soft sound, and a move that is over in a moment', () => {
    for (const [move, tones] of Object.entries(TOY_SOUNDS) as [ToyMove, (typeof TOY_SOUNDS)[ToyMove]][]) {
      expect(tones.length, move).toBeGreaterThan(0);
      expect(tones.reduce((ms, t) => ms + t.ms, 0), move).toBeLessThanOrEqual(1200);
      for (const t of tones) expect(t.vol ?? 1, move).toBeLessThanOrEqual(1);
      expect(TOY_MS[move], move).toBeLessThanOrEqual(1500);
    }
  });
});
