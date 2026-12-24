import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import {
  FLEET, ORDER, RECIPES, SHEET, OrigamiBench, creasesFor, folds, hulls, moveOf, parseOrigami,
} from '../../src/core/lantern/origami';

/** Fold the sheet the way a child tapping the glowing crease would, until the lesson wants something else. */
function foldAlong(bench: OrigamiBench) {
  while (bench.phase === 'crease' || bench.phase === 'fold') {
    if (bench.phase === 'crease') expect(bench.pickCrease(bench.wantFold!)).toBe('good');
    else expect(bench.foldPaper()).toBe('good');
  }
}

describe('origami folding bench rules (PANT-2847)', () => {
  it('offers three creases, always including the right one, never always first', () => {
    for (const f of folds) {
      const firsts = new Set<string>();
      for (let step = 0; step < 6; step++) {
        const list = creasesFor(f, step);
        expect(list).toHaveLength(3);
        expect(new Set(list).size).toBe(3);
        expect(list).toContain(f);
        firsts.add(list[0]);
      }
      expect(firsts.size).toBeGreaterThan(1);
    }
  });

  it('every figure is five folds of the four shapes', () => {
    for (const recipe of Object.values(RECIPES)) {
      expect(recipe).toHaveLength(5);
      for (const f of recipe) expect(folds).toContain(f);
    }
    expect(moveOf('frog')).toBe('hop');
    expect(moveOf('crane')).toBe('glide');
    expect(moveOf('boat')).toBe('float');
  });

  it('Guided Light: crease, fold, the four shapes, then first, next, last, then float', () => {
    const bench = new OrigamiBench();
    expect(bench.cue).toBe('half');
    // A wrong crease or a tap on the unfolded paper only repeats the cue.
    expect(bench.pickCrease('diamond')).toBe('wrong');
    expect(bench.foldPaper()).toBe('wrong');
    expect(bench.cue).toBe('half');
    expect(bench.pickCrease('half')).toBe('good');
    expect(bench.cue).toBe('fold');
    expect(bench.foldPaper()).toBe('good');
    expect(bench.folded).toEqual(['half']);
    expect(bench.cue).toBe('corner');
    foldAlong(bench);
    expect(bench.cue).toBe('first');
    expect(bench.place('boat')).toBe('wrong');
    for (const [i, card] of ORDER.entries()) {
      expect(bench.cue).toBe(['first', 'next', 'last'][i]);
      expect(bench.place(card)).toBe('good');
    }
    expect(bench.place('square')).toBe('wrong');
    expect(bench.phase).toBe('float');
    expect(bench.launch()).toBe('good');
    expect(bench.finished).toBe(true);
    expect(bench.fleet).toHaveLength(1);
    expect(bench.launch()).toBe('wrong');
    bench.next();
    expect(bench.done).toBe(1);
    expect(bench.level).toBe(1);
    expect(bench.cue).toBe('boat');
  });

  it('Guided Deeper: a five-fold boat and frog float, then the pointy hull wins the race', () => {
    const bench = new OrigamiBench({ done: 1, fleet: [] });
    expect(bench.target).toBe('boat');
    expect(bench.launch()).toBe('wrong');
    foldAlong(bench);
    expect(bench.folded).toEqual(RECIPES.boat);
    expect(bench.ready).toBe(true);
    expect(bench.launch()).toBe('good');
    expect(bench.fleet.at(-1)).toMatchObject({ figure: 'boat', hull: 'pointy' });
    expect(bench.cue).toBe('frog');
    foldAlong(bench);
    expect(bench.launch()).toBe('good');
    expect(bench.fleet.at(-1)?.figure).toBe('frog');
    expect(bench.cue).toBe('race-pointy');
    expect(bench.race('flat')).toBe('wrong');
    for (const h of hulls) expect(bench.race(h)).toBe('good');
    expect(bench.cue).toBe('fastest');
    expect(bench.guess('flat')).toBe('wrong');
    expect(bench.guess('pointy')).toBe('good');
    expect(bench.finished).toBe(true);
    bench.next();
    expect(bench.done).toBe(2);
    expect(bench.free).toBe(true);
    expect(bench.cue).toBe('free');
  });

  it('free play: paper, stamps, figure and hull make a fleet that keeps the newest twelve', () => {
    const bench = new OrigamiBench({ done: 2, fleet: [] });
    expect(bench.free).toBe(true);
    expect(bench.launch()).toBe('wrong');
    expect(bench.pickPaper('plum')).toBe('changed');
    for (let i = 0; i < SHEET; i++) expect(bench.stamp('star')).toBe('changed');
    expect(bench.stamp('heart')).toBe('wrong');
    bench.pickHull('flat');
    bench.foldAll();
    expect(bench.launch()).toBe('good');
    expect(bench.fleet[0]).toMatchObject({ figure: 'boat', paper: 'plum', hull: 'flat' });
    expect(bench.fleet[0].stamps).toHaveLength(SHEET);
    expect(bench.stamps).toEqual([]);
    bench.pickFigure('crane');
    for (let i = 0; i < FLEET + 3; i++) {
      bench.foldAll();
      bench.launch();
    }
    expect(bench.fleet).toHaveLength(FLEET);
    expect(bench.fleet.every((c) => c.figure === 'crane' && c.hull === undefined)).toBe(true);
    // Back to the lessons after both are done: they start again from the fold shapes; the fleet stays.
    bench.switchMode();
    expect(bench.free).toBe(false);
    expect(bench.level).toBe(0);
    expect(bench.fleet).toHaveLength(FLEET);
  });

  it('free-play tools do nothing in a lesson', () => {
    const bench = new OrigamiBench();
    expect(bench.pickPaper('sun')).toBe('wrong');
    expect(bench.stamp('dot')).toBe('wrong');
    expect(bench.pickFigure('frog')).toBe('wrong');
    expect(bench.foldAll()).toBe('wrong');
    expect(bench.fresh()).toBe(false);
  });

  it('bounds and checks whatever localStorage holds', () => {
    expect(parseOrigami(undefined)).toBeUndefined();
    expect(parseOrigami({ done: 0, fleet: [] })).toBeUndefined();
    const saved = parseOrigami({
      done: 7,
      fleet: [
        ...Array.from({ length: 20 }, () => ({ figure: 'boat', paper: 'sky', stamps: [], hull: 'round' })),
        { figure: 'dragon' },
        { figure: 'frog', paper: 'gold', stamps: ['star', 'skull', ...Array(10).fill('dot')], hull: 'pointy' },
      ],
    });
    expect(saved?.done).toBe(0);
    expect(saved!.fleet.length).toBeLessThanOrEqual(FLEET);
    const frog = saved!.fleet.at(-1)!;
    expect(frog).toMatchObject({ figure: 'frog', paper: 'coral' });
    expect(frog.hull).toBeUndefined();
    expect(frog.stamps).toHaveLength(SHEET);
    expect(frog.stamps).not.toContain('skull');
  });
});

describe('origami bench progress (PANT-2847)', () => {
  it('keeps the bench per child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const bench = new OrigamiBench({ done: 2, fleet: [] });
    bench.foldAll();
    bench.launch();
    p.setOrigami(bench.save());
    expect(new Progress(store).child.origami).toMatchObject({ done: 2, fleet: [{ figure: 'boat' }] });
    p.selectChild(p.addChild('owl')!);
    expect(p.child.origami).toBeUndefined();
    p.setOrigami(new OrigamiBench().save());
    expect(p.child.origami).toBeUndefined();
    p.setOrigami(bench.save());
    p.reset();
    expect(new Progress(store).child.origami).toBeUndefined();
  });
});
