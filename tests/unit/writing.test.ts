import { describe, expect, it } from 'vitest';
import levels from '../../content/writing/levels.json';
import { seededRng } from '../../src/core/activities/rules';
import { PATH_BOX, PATH_NAMES, warmUpPath, SHAPES, shapeStrokes, glyphStrokes, LETTER_AT } from '../../src/core/activities/writing/geometry';
import { writingLevel, type WritingActivity } from '../../src/core/activities/writing/levels';
import { pathLength, resample, type Point } from '../../src/core/activities/writing/trace';
import { PrintUpper, SHAPE_BECOMES, TraceNumbers, TraceShapes, UPPER_SETS, type TraceActivity } from '../../src/core/activities/writing/tracing';
import { WarmUpLines } from '../../src/core/activities/writing/warmup';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { kindSkills } from '../../src/core/skills';

const ACTS = Object.keys(levels).filter((k) => k !== 'about') as WritingActivity[];
const reversed = (s: Point[]): Point[] => [...s].reverse();
const away = (s: Point[]): Point[] => s.map((p) => ({ x: p.x + 300, y: p.y }));

/** Plays one item through, tracing each stroke or writing them all. */
function playItem(a: TraceActivity) {
  if (a.item.kind === 'free') return a.write(a.item.strokes);
  let out = a.trace(a.due!);
  while (!out.roundDone) out = a.trace(a.due!);
  return out;
}

function playAll(a: TraceActivity) {
  let out = playItem(a);
  while (!out.done) {
    expect(a.nextItem()).toBe(true);
    out = playItem(a);
  }
  return out;
}

describe('Doodle Path levels (content/writing/levels.json)', () => {
  it('has three levels per activity, tightening each level', () => {
    for (const act of ACTS) {
      const all = levels[act] as { target: number; corridor: number; start: number }[];
      expect(all.map((l) => l.target), act).toEqual([96, 80, 64]);
      for (let i = 1; i < all.length; i++) {
        expect(all[i].corridor, act).toBeLessThan(all[i - 1].corridor);
        expect(all[i].start, act).toBeLessThan(all[i - 1].start);
      }
    }
  });

  it('keeps every corridor and start dot at least as wide as the level\'s touch target (band A 96, B 80, C 64)', () => {
    for (const act of ACTS)
      for (const l of levels[act] as { target: number; corridor: number; start: number }[]) {
        expect(l.corridor * 2, act).toBeGreaterThanOrEqual(l.target);
        expect(l.start * 2, act).toBeGreaterThanOrEqual(l.target);
      }
  });

  it('picks level 1 for Easy, the last for Hard, and clamps a level number', () => {
    expect(writingLevel('trace-numbers', 'easy').target).toBe(96);
    expect(writingLevel('trace-numbers', 'hard').target).toBe(64);
    expect(writingLevel('trace-numbers', 'easy', 2).target).toBe(80);
    expect(writingLevel('trace-numbers', 'easy', 9).target).toBe(64);
  });
});

describe('Doodle Path layout', () => {
  it('keeps every path, shape and letter on the screen, inside the panel, with room for the bug and its home', () => {
    const inPanel = (p: Point, pad = 0) => p.x >= 60 + pad && p.x <= GAME_WIDTH - 60 - pad && p.y >= 230 + pad && p.y <= GAME_HEIGHT - 30 - pad;
    for (const n of PATH_NAMES) for (const p of warmUpPath(n)) expect(inPanel(p, 48), n).toBe(true);
    for (const s of SHAPES) for (const p of shapeStrokes(s, { x: 440, y: 520 }, 300).flat()) expect(inPanel(p, 24), s).toBe(true);
    for (const ch of 'LTIEFHAKMNVWXYZBCDGJOPQRSU0123456789') for (const p of glyphStrokes(ch, LETTER_AT, 5).flat()) expect(inPanel(p, 24), ch).toBe(true);
    for (const p of glyphStrokes('20', LETTER_AT, 4).flat()) expect(inPanel(p, 24)).toBe(true);
    expect(PATH_BOX.left).toBeGreaterThan(60 + 96);
  });
});

describe('WR-01 Warm-up lines', () => {
  it('moves the ladybug along with the finger and takes it home (a point per path, the star once)', () => {
    const a = new WarmUpLines('easy', seededRng(1));
    expect(a.paths).toHaveLength(3);
    for (let r = 0; r < a.rounds; r++) {
      expect(a.down(a.path[0]).verdict).toBe('ignored');
      let out = a.move(a.path[0]);
      for (const p of resample(a.path, 200)) if (out.verdict !== 'right') out = a.move(p);
      expect(out.verdict).toBe('right');
      expect(out.roundDone).toBe(true);
      expect(out.done).toBe(r === a.rounds - 1);
      if (r < a.rounds - 1) expect(a.nextPath()).toBe(true);
    }
    expect(a.points).toBe(3);
    expect(a.star).toBe(true);
    expect(a.nextPath()).toBe(false);
    expect(a.down(a.home).verdict).toBe('ignored');
  });

  it('never fails a round when the finger leaves the path: the bug waits at the edge', () => {
    const a = new WarmUpLines('easy', seededRng(2));
    const pts = resample(a.path, 100);
    a.down(pts[0]);
    for (const p of pts.slice(0, 40)) a.move(p);
    const waiting = a.bug;
    expect(a.move({ x: waiting.x, y: waiting.y + 200 }).verdict).toBe('ignored');
    expect(a.bug).toEqual(waiting);
    a.up();
    // Back on the bug: it carries on.
    expect(a.down(waiting).verdict).toBe('ignored');
    let out = a.move(waiting);
    for (const p of pts.slice(40)) if (out.verdict !== 'right') out = a.move(p);
    expect(out.verdict).toBe('right');
    expect(a.hints.tries).toBe(0);
  });

  it('starting away from the green dot says the hint, then glows it', () => {
    const a = new WarmUpLines('easy', seededRng(3));
    expect(a.down(a.home)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.down(a.home)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(a.points).toBe(0);
  });

  it('generates each level from the seed: L1 straight, L2 curves and slants, L3 zigzags and loops', () => {
    for (const [level, pool] of [
      [1, ['straight', 'slope-down', 'slope-up']],
      [2, ['hill', 'wave', 'slant', 'valley']],
      [3, ['zigzag', 'loops', 'spring', 'loop-wave']],
    ] as const) {
      const a = new WarmUpLines('easy', seededRng(7), level);
      const b = new WarmUpLines('easy', seededRng(7), level);
      expect(a.names).toEqual(b.names);
      expect(a.names).toHaveLength(3);
      for (const n of a.names) expect(pool).toContain(n);
    }
    expect(new WarmUpLines('easy', seededRng(1), 3).config.corridor).toBeLessThan(new WarmUpLines('easy', seededRng(1), 1).config.corridor);
  });
});

describe('WR-02 Trace shapes', () => {
  it('L1 traces a circle and a cross; L2 a square and a triangle; L3 traces and draws again', () => {
    expect(new TraceShapes('easy', seededRng(1), 1).items.map((i) => i.label).sort()).toEqual(['circle', 'cross']);
    expect(new TraceShapes('easy', seededRng(1), 2).items.map((i) => i.label).sort()).toEqual(['square', 'triangle']);
    const l3 = new TraceShapes('easy', seededRng(5), 3);
    expect(l3.items.map((i) => i.kind)).toEqual(['trace', 'free', 'trace', 'free']);
    expect(l3.items[1].at.x).toBeGreaterThan(l3.items[0].at.x);
    expect(new TraceShapes('easy', seededRng(5), 3).items.map((i) => i.label)).toEqual(l3.items.map((i) => i.label));
    for (const s of SHAPES) expect(SHAPE_BECOMES[s]).toBeTruthy();
  });

  it('plays to its star once, with a point per stroke', () => {
    const a = new TraceShapes('easy', seededRng(1), 1);
    expect(playAll(a)).toMatchObject({ verdict: 'right', done: true });
    expect(a.points).toBe(3); // circle 1 stroke, cross 2
    expect(a.trace(a.item.strokes[0]).verdict).toBe('ignored');
  });

  it('a circle traced the wrong way round gives the direction hint, then the glow', () => {
    const a = new TraceShapes('easy', seededRng(1), 1);
    while (a.item.label !== 'circle') a.nextItem();
    expect(a.trace(reversed(a.due!))).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.why).toBe('direction');
    expect(a.trace(reversed(a.due!))).toMatchObject({ verdict: 'wrong', hint: 'show' });
  });

  it('drawn again freely, only the outline counts', () => {
    const a = new TraceShapes('easy', seededRng(2), 3);
    playItem(a);
    a.nextItem();
    expect(a.item.kind).toBe('free');
    expect(a.write(a.item.strokes.map(reversed)).verdict).toBe('right');
  });
});

describe('WR-03 to WR-05 Print capitals', () => {
  it('uses each set: straight lines, slants, curves', () => {
    expect(UPPER_SETS['print-upper-lines']).toBe('LTIEFH');
    expect(UPPER_SETS['print-upper-slants']).toBe('AKMNVWXYZ');
    expect(UPPER_SETS['print-upper-curves']).toBe('BCDGJOPQRSU');
    for (const set of Object.keys(UPPER_SETS) as (keyof typeof UPPER_SETS)[])
      for (const level of [1, 2, 3]) {
        const a = new PrintUpper(set, 'easy', seededRng(11), level);
        for (const it of a.items) expect(UPPER_SETS[set]).toContain(it.label);
        expect(a.items.map((i) => i.label)).toEqual(new PrintUpper(set, 'easy', seededRng(11), level).items.map((i) => i.label));
      }
  });

  it('L1 big model 3 letters, L2 4 letters, L3 dotted then once with no model', () => {
    const l1 = new PrintUpper('print-upper-lines', 'easy', seededRng(1), 1);
    expect(l1.items).toHaveLength(3);
    expect(l1.config.lead).toBe(true);
    expect(new PrintUpper('print-upper-lines', 'easy', seededRng(1), 2).items).toHaveLength(4);
    const l3 = new PrintUpper('print-upper-lines', 'easy', seededRng(1), 3);
    expect(l3.items.map((i) => `${i.kind}:${i.model}`)).toEqual(['trace:dotted', 'free:dotted', 'trace:dotted', 'free:dotted']);
    expect(l3.items[0].label).toBe(l3.items[1].label);
  });

  it('stamps each finished letter onto the banner and earns the star once', () => {
    const a = new PrintUpper('print-upper-curves', 'easy', seededRng(3), 3);
    expect(a.banner).toEqual([]);
    playItem(a);
    expect(a.banner).toEqual([]); // traced, not yet written freely
    a.nextItem();
    playItem(a);
    expect(a.banner).toEqual([a.items[0].label]);
    a.nextItem();
    expect(playAll(a).done).toBe(true);
    expect(a.banner).toHaveLength(2);
    expect(a.write(a.item.strokes).verdict).toBe('ignored');
  });

  it('the wrong end gives the direction hint; a later stroke first gives the order hint; then the glow', () => {
    const a = new PrintUpper('print-upper-lines', 'easy', seededRng(1), 2);
    while (a.item.label !== 'T' && a.nextItem());
    const fresh = new PrintUpper('print-upper-lines', 'easy', seededRng(1), 2);
    const t = a.item.label === 'T' ? a : fresh;
    expect(t.item.label).toBe('T');
    expect(t.trace(reversed(t.due!))).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(t.why).toBe('direction');
    expect(t.trace(t.item.strokes[1])).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(t.why).toBe('order');
    expect(t.trace(t.due!)).toMatchObject({ verdict: 'right', roundDone: false });
    expect(t.trace(t.due!)).toMatchObject({ verdict: 'right', roundDone: true });
    expect(t.hints.tries).toBe(0);
  });

  it('a line away from the dot is the start hint, a tap is nothing', () => {
    const a = new PrintUpper('print-upper-slants', 'easy', seededRng(4), 1);
    expect(a.trace(away(a.due!)).verdict).toBe('wrong');
    expect(a.why).toBe('start');
    expect(a.trace([a.due![0], a.due![0]]).verdict).toBe('ignored');
  });

  it('free writing: another letter is "not yet" (hint, then glow), the right one is right', () => {
    const a = new PrintUpper('print-upper-lines', 'easy', seededRng(1), 3);
    playItem(a);
    a.nextItem();
    const other = a.item.label === 'L' ? 'H' : 'L';
    expect(a.write(glyphStrokes(other, LETTER_AT, 4))).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.write(glyphStrokes(other, LETTER_AT, 4))).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(a.write(a.item.strokes)).toMatchObject({ verdict: 'right', roundDone: true, done: false });
  });
});

describe('WR-06 Trace numbers', () => {
  it('feeds both the writing-numerals skill and the numerals skill', () => {
    expect(kindSkills('trace-numbers')).toEqual(expect.arrayContaining(['write-numerals', 'numerals']));
  });

  it('L1 traces 0 to 5, L2 0 to 9, L3 writes two numerals freely then traces 10 to 20', () => {
    for (let seed = 1; seed < 20; seed++) {
      for (const it of new TraceNumbers('easy', seededRng(seed), 1).items) expect('012345').toContain(it.label);
      const l3 = new TraceNumbers('easy', seededRng(seed), 3);
      expect(l3.items.map((i) => i.kind)).toEqual(['free', 'free', 'trace']);
      const teen = Number(l3.items[2].label);
      expect(teen).toBeGreaterThanOrEqual(10);
      expect(teen).toBeLessThanOrEqual(20);
    }
    expect(new TraceNumbers('easy', seededRng(9), 2).items).toHaveLength(4);
    expect(new TraceNumbers('easy', seededRng(9), 2).items.map((i) => i.label)).toEqual(new TraceNumbers('easy', seededRng(9), 2).items.map((i) => i.label));
  });

  it('counts that many fish for a numeral, and plays to the star', () => {
    const a = new TraceNumbers('easy', seededRng(1), 1);
    expect(a.fish).toBe(Number(a.item.label));
    expect(playAll(a).done).toBe(true);
    expect(a.points).toBeGreaterThanOrEqual(3);
    const l3 = new TraceNumbers('easy', seededRng(1), 3);
    l3.nextItem();
    l3.nextItem();
    expect(l3.fish).toBe(0);
    expect(pathLength(l3.item.strokes.flat())).toBeGreaterThan(0);
  });
});
