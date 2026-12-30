import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { CALM_LEVELS } from '../../src/core/activities/calm/levels';
import { CalmColoring } from '../../src/core/activities/calm/coloring';
import { DotToDot } from '../../src/core/activities/calm/dots';
import { MemoryMatch } from '../../src/core/activities/calm/memory';
import { MazeTrace } from '../../src/core/activities/calm/trace';
import { Progress, PROGRESS_KEY, type ProgressData } from '../../src/core/progress';
import { KINDS } from '../../src/core/skills';
import type { ActivityKind } from '../../src/core/worlds';
import type { KeyValueStore } from '../../src/core/sound';

/*
 * Four calm games read their level one row too low (found by the games audit, fixed 2026-12-26):
 * the panel's level counts from 0, the level table's rows from 1, and the views handed one to the
 * other as it was. Saved levels 1 and 2 both played the first row, level 3 played the second, and
 * the last row was never played by anyone.
 *
 * A view needs Phaser, so these tests read what each view hands its rules from the view's own
 * source, and build the real rules with that number.
 */

function memoryStore(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  } satisfies KeyValueStore & { data: Map<string, string> };
}

/** The level a view hands its rules when the panel is at `panelLevel` (0, 1, 2). */
function handed(view: string, rules: string, panelLevel: number): number {
  const src = readFileSync(`src/scenes/activities/calm/${view}.ts`, 'utf8');
  const made = src.match(new RegExp(`new ${rules}\\(s\\.mode, s\\.rng, ([^;]+)\\);`));
  expect(made, `${view} builds ${rules} from the panel's mode, seed and level`).not.toBeNull();
  const arg = made![1].trim().match(/^s\.level(?: \+ (\d+))?$/);
  expect(arg, `${view} hands "${made![1]}" as the level`).not.toBeNull();
  return panelLevel + Number(arg![1] ?? 0);
}

/** The panel's level for a child whose saved level was set to `level` (what ActivityScene.create reads). */
function panelLevel(activity: string, kind: ActivityKind, level: number): number {
  const p = new Progress(memoryStore());
  p.setLevel('calm', activity, kind, level);
  return p.levelOf('calm', activity, kind);
}

const LEVELS = [0, 1, 2];
const rng = () => seededRng(7);

describe('each saved level opens its own row of the level table', () => {
  it('mazes: two short corridors, then two longer ones, then the made mazes with real turnings', () => {
    expect(KINDS['calm-maze'].levels).toBe(3);
    const games = LEVELS.map((l) => new MazeTrace('easy', rng(), handed('MazeTraceView', 'MazeTrace', panelLevel('mazes', 'calm-maze', l))));
    expect(games.map((g) => g.config)).toEqual([CALM_LEVELS.mazes[0], CALM_LEVELS.mazes[1], CALM_LEVELS.mazes[2]]);
    expect(games.map((g) => `${g.grid.cols}x${g.grid.rows}`)).toEqual(['5x3', '8x3', '15x7']);
  });

  it('memory: 6 cards, then 12, then 16', () => {
    expect(KINDS.memory.levels).toBe(3);
    const games = LEVELS.map((l) => new MemoryMatch('easy', rng(), handed('MemoryView', 'MemoryMatch', panelLevel('memory', 'memory', l))));
    expect(games.map((g) => g.config)).toEqual([CALM_LEVELS.memory[0], CALM_LEVELS.memory[1], CALM_LEVELS.memory[2]]);
    expect(games.map((g) => g.cards.length)).toEqual([6, 12, 16]);
  });

  it('tap to color: each level shows its own pages, the 6 hardest at the top', () => {
    expect(KINDS['calm-coloring'].levels).toBe(3);
    const games = LEVELS.map((l) => new CalmColoring('easy', rng(), handed('CalmColoringView', 'CalmColoring', panelLevel('coloring', 'calm-coloring', l))));
    expect(games.map((g) => g.config)).toEqual([CALM_LEVELS.coloring[0], CALM_LEVELS.coloring[1], CALM_LEVELS.coloring[2]]);
    games.forEach((g, i) => expect(g.pages.map((p) => p.id).sort()).toEqual([...CALM_LEVELS.coloring[i].pages].sort()));
    expect(games[2].pages).toHaveLength(6);
  });

  it('dot to dot: 10 dots, then 20, then counting by twos and the letters a to z', () => {
    expect(KINDS['dot-to-dot'].levels).toBe(3);
    const games = LEVELS.map((l) => new DotToDot('easy', rng(), handed('DotToDotView', 'DotToDot', panelLevel('dot-to-dot', 'dot-to-dot', l))));
    expect(games.map((g) => g.config)).toEqual([CALM_LEVELS['dot-to-dot'][0], CALM_LEVELS['dot-to-dot'][1], CALM_LEVELS['dot-to-dot'][2]]);
    expect(games.map((g) => g.rounds.map((r) => `${r.labels}:${r.dots.length}`))).toEqual([
      ['ones:10', 'ones:10'],
      ['ones:20', 'ones:20'],
      ['twos:10', 'letters:26'],
    ]);
  });
});

/*
 * A child who played before the fix keeps what she was playing. Her saved number goes down by one,
 * once, so it names the row she really had: saved level 2 (which played row 1) opens row 1, saved
 * level 3 (which played row 2) opens row 2. Her rounds stay: they were played on that same row.
 */
describe('a child who played before the fix keeps the row she was playing', () => {
  const GAMES: readonly { activity: string; kind: ActivityKind }[] = [
    { activity: 'mazes', kind: 'calm-maze' },
    { activity: 'memory', kind: 'memory' },
    { activity: 'coloring', kind: 'calm-coloring' },
    { activity: 'dot-to-dot', kind: 'dot-to-dot' },
  ];
  /** Progress as the game saved it before the fix: no mark on the records. */
  const before = (level: number, more: Record<string, unknown> = {}): ReturnType<typeof memoryStore> => {
    const skills: Record<string, unknown> = { ...more };
    for (const g of GAMES) skills[`calm/${g.activity}`] = { level, best: level, rounds: ['first', 'hint', 'first'], since: 2, day: '2026-12-20' };
    const data = { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', band: 'a', style: 'print', mode: 'easy', hand: 'right', calm: false, tempo: 'normal', breaths: 5, done: [], skills, finds: [], treasures: [], metFriends: [] }] };
    return memoryStore({ [PROGRESS_KEY]: JSON.stringify(data) });
  };
  const savedSkills = (store: ReturnType<typeof memoryStore>) => (JSON.parse(store.data.get(PROGRESS_KEY)!) as ProgressData).children[0].skills;

  for (const g of GAMES) {
    it(`${g.kind}: saved level 2 opens row 1, saved level 3 opens row 2, a first-level child stays`, () => {
      // Saved levels count from 0: "level 2" is saved as 1, "level 3" as 2.
      expect(new Progress(before(0)).levelOf('calm', g.activity, g.kind)).toBe(0);
      expect(new Progress(before(1)).levelOf('calm', g.activity, g.kind)).toBe(0);
      expect(new Progress(before(2)).levelOf('calm', g.activity, g.kind)).toBe(1);
    });
  }

  it('her rounds and the best level she reached stay as they were', () => {
    const p = new Progress(before(2));
    expect(p.skillOf('calm', 'memory')).toMatchObject({ level: 1, best: 2, rounds: ['first', 'hint', 'first'], since: 2, day: '2026-12-20' });
  });

  it('it happens once: saving and loading again does not move her a second time', () => {
    const store = before(2);
    const p = new Progress(store);
    p.recordRound('calm', 'memory', 'memory', 'hint');
    expect(new Progress(store).levelOf('calm', 'memory', 'memory')).toBe(1);
    expect(new Progress(store).levelOf('calm', 'mazes', 'calm-maze')).toBe(1);
    expect(new Progress(store).levelOf('calm', 'mazes', 'calm-maze')).toBe(1);
    // A record kept after the move says so, and the mark is what stops a second move.
    expect(savedSkills(store)['calm/memory']).toMatchObject({ level: 1, ownRow: true });
  });

  it('a level earned after the fix is never moved', () => {
    const store = memoryStore();
    const p = new Progress(store);
    for (let i = 0; i < 4; i++) p.recordRound('calm', 'memory', 'memory', 'first');
    expect(p.levelOf('calm', 'memory', 'memory')).toBe(1);
    expect(new Progress(store).levelOf('calm', 'memory', 'memory')).toBe(1);
    p.setLevel('calm', 'dot-to-dot', 'dot-to-dot', 2);
    expect(new Progress(store).levelOf('calm', 'dot-to-dot', 'dot-to-dot')).toBe(2);
  });

  it('no other game is moved', () => {
    const p = new Progress(before(2, { 'calm/jigsaw': { level: 2, best: 2, rounds: [], since: 0, day: '2026-12-20' }, 'letters/find-letter': { level: 1, best: 1, rounds: [], since: 0, day: '2026-12-20' } }));
    expect(p.levelOf('calm', 'jigsaw', 'jigsaw')).toBe(2);
    expect(p.levelOf('letters', 'find-letter', 'find-letter')).toBe(1);
    expect(p.skillOf('calm', 'jigsaw')).not.toHaveProperty('ownRow');
  });
});
