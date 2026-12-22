import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WORLDS, zonesOf } from '../../src/core/worlds';

/*
 * The tester walk (scripts/simman-walk.mjs, docs/dev.md) opens every game on
 * every world screen from its picture sign. Its list of screens is data, so a
 * new game or screen must be added there too, or the walk quietly skips it.
 */
const DIR = 'tests/simman/walk';
const screens = JSON.parse(readFileSync(`${DIR}/screens.json`, 'utf8')) as {
  places: Record<string, string>;
  pictures: Record<string, string>;
  worlds: { id: string; name: string; zones: { id: string; games: string[] }[] }[];
};

describe('the tester walk covers the whole game', () => {
  it('lists every world, and the screens and games of each in order', () => {
    const byId = <T extends { id: string }>(list: readonly T[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));
    const real = WORLDS.map((w) => ({ id: w.id, zones: zonesOf(w).map((z) => ({ id: z.id, games: z.activities.map((a) => a.kind) })) }));
    expect(byId(screens.worlds.map((w) => ({ id: w.id, zones: w.zones })))).toEqual(byId(real));
  });

  it('has words for every place picture and every game picture', () => {
    for (const w of screens.worlds) {
      expect(screens.places[w.id], w.id).toBeTruthy();
      for (const z of w.zones) for (const kind of z.games) expect(screens.pictures[`${kind}@${w.id}`] ?? screens.pictures[kind], kind).toBeTruthy();
    }
  });

  it('has a walk for every screen that opens each of its games (run "node scripts/simman-walk.mjs gen" after a change)', () => {
    for (const w of screens.worlds)
      for (const z of w.zones) {
        const file = `${DIR}/walk-${w.id}-${z.id}.yaml`;
        expect(existsSync(file), file).toBe(true);
        const text = readFileSync(file, 'utf8');
        for (const kind of z.games) expect(text, `${file} ${kind}`).toContain(`[${kind}] Tap the picture sign`);
        expect(text.match(/Tap the picture sign/g)).toHaveLength(z.games.length);
        expect(text).toContain(screens.places[w.id]);
      }
  });

  it('the walk files are what the generator writes now (not left stale after a change to the words)', () => {
    expect(execFileSync('node', ['scripts/simman-walk.mjs', 'check'], { encoding: 'utf8' })).toContain('54 walks up to date');
  });
});
