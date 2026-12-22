import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import {
  CELLS, LIGHT, PINWHEEL, QuiltStudio, SIDE, TILE_WITH, at, empty, familyOf, goalCell, lessons, readQuilt, readQuiltSave,
  type Goal, type Patch, type Turn,
} from '../../src/core/lantern/quilt';

/** Answer one goal the way a child tapping the glowing thing would. */
function answer(studio: QuiltStudio, goal: Goal) {
  if (goal.kind === 'name') return studio.shape(goal.shape);
  if (goal.kind === 'tile') return studio.shape('triangle');
  if (goal.kind === 'family') return studio.fabric(goal.family === 'warm' ? 'orange' : 'blue');
  if (goal.kind === 'fabric') return studio.fabric(goal.fabric);
  return studio.spin(goal.cell);
}

function finishLesson(studio: QuiltStudio) {
  let out = answer(studio, studio.goal!);
  while (out === 'ok') out = answer(studio, studio.goal!);
  return out;
}

/** The corner of a half-square triangle that is colored, after turning it by `by` quarters. */
const turned = (turn: Turn, by: number) => ((turn + by) % 4) as Turn;

describe('patchwork quilt rules (PANT-2837)', () => {
  it('names the square and the triangle, then two triangles make each square', () => {
    const studio = new QuiltStudio();
    expect(studio.lesson?.id).toBe('tiles');
    expect(studio.shape('triangle')).toBe(false);
    expect(studio.shape('square')).toBe('ok');
    expect(studio.shape('triangle')).toBe('ok');
    expect(studio.goal).toEqual({ kind: 'tile', cell: at(1, 0) });
    expect(studio.shape('square')).toBe(false);
    expect(studio.fabric('red')).toBe(false);
    expect(studio.quilt[at(1, 0)]?.other).toBeUndefined();
    expect(studio.shape('triangle')).toBe('ok');
    expect(studio.quilt[at(1, 0)]?.other).toBe(TILE_WITH);
    studio.shape('triangle');
    studio.shape('triangle');
    expect(studio.shape('triangle')).toBe('lesson');
    expect(studio.lesson?.id).toBe('families');
  });

  it('groups warm fabric on the left and cool on the right, then opens free play', () => {
    const studio = new QuiltStudio({ step: 1 });
    expect(studio.goal).toEqual({ kind: 'family', cell: at(0, 0), family: 'warm' });
    expect(studio.fabric('blue')).toBe(false);
    expect(studio.fabric('yellow')).toBe('ok');
    expect(studio.quilt[at(0, 0)]).toEqual({ shape: 'square', fabric: 'yellow', turn: 0 });
    expect(studio.fabric('red')).toBe(false);
    expect(studio.fabric('purple')).toBe('ok');
    // The rest of each side is already its family, so the finished quilt is warm left, cool right.
    expect(finishLesson(studio)).toBe('light');
    expect(studio.step).toBe(LIGHT);
    expect(studio.free).toBe(true);
  });

  it('the checkerboard takes only the color that alternates', () => {
    const studio = new QuiltStudio({ step: 2 });
    expect(studio.lesson?.id).toBe('checker');
    const goal = studio.goal!;
    expect(goal.kind).toBe('fabric');
    const wrong = goal.kind === 'fabric' && goal.fabric === 'blue' ? 'yellow' : 'blue';
    expect(studio.fabric(wrong)).toBe(false);
    expect(finishLesson(studio)).toBe('lesson');
    expect(studio.lesson?.id).toBe('pinwheel');
  });

  it('a finished checkerboard alternates in every row and column', () => {
    const studio = new QuiltStudio({ step: 2 });
    const quilt = lessons[2].quilt();
    // The guided quilt resets when the lesson ends, so copy each answer as it goes in.
    let out: ReturnType<typeof answer> = 'ok';
    while (out === 'ok') {
      const g = studio.goal!;
      if (g.kind === 'fabric') quilt[g.cell] = { shape: 'square', fabric: g.fabric, turn: 0 };
      out = answer(studio, g);
    }
    for (let r = 0; r < SIDE; r++) {
      for (let c = 0; c < SIDE - 1; c++) expect(quilt[at(r, c)]?.fabric).not.toBe(quilt[at(r, c + 1)]?.fabric);
    }
  });

  it('a pinwheel blade turns a quarter per tap, and only the glowing one turns', () => {
    const studio = new QuiltStudio({ step: 3 });
    expect(studio.lesson?.id).toBe('pinwheel');
    const [cell, turn] = PINWHEEL[0];
    expect(studio.quilt[cell]?.turn).toBe(turned(turn, 2));
    expect(studio.spin(PINWHEEL[1][0])).toBe(false);
    expect(studio.spin(at(0, 0))).toBe(false);
    expect(studio.spin(cell)).toBe('ok');
    expect(studio.goal).toEqual({ kind: 'spin', cell, turn });
    expect(studio.spin(cell)).toBe('ok');
    expect(studio.quilt[cell]?.turn).toBe(turn);
    expect(studio.goal).toEqual({ kind: 'spin', cell: PINWHEEL[1][0], turn: PINWHEEL[1][1] });
  });

  it('the pinwheel blades are one blade turned round the middle, not mirrored', () => {
    // Clockwise round the block, each blade's colored corner is the one before it turned a quarter.
    PINWHEEL.forEach(([, turn], i) => expect(turn).toBe(turned(PINWHEEL[0][1], i)));
    expect(PINWHEEL.map(([cell]) => cell)).toEqual([at(1, 1), at(1, 2), at(2, 2), at(2, 1)]);
  });

  it('the mirror quilt reads the same from left to right and top to bottom', () => {
    const studio = new QuiltStudio({ step: 4 });
    expect(studio.lesson?.id).toBe('mirror');
    const quilt = lessons[4].quilt();
    let goal = studio.goal;
    while (goal?.kind === 'fabric') {
      quilt[goal.cell] = { shape: 'square', fabric: goal.fabric, turn: 0 };
      const out = studio.fabric(goal.fabric);
      goal = out === 'ok' ? studio.goal : undefined;
    }
    const fabric = (r: number, c: number) => quilt[at(r, c)]?.fabric;
    for (let r = 0; r < SIDE; r++) {
      for (let c = 0; c < SIDE; c++) {
        expect(fabric(r, c)).toBeDefined();
        expect(fabric(r, c)).toBe(fabric(r, SIDE - 1 - c));
        expect(fabric(r, c)).toBe(fabric(SIDE - 1 - r, c));
      }
    }
    expect(studio.step).toBe(0);
    expect(studio.free).toBe(true);
  });

  it('every lesson can be finished', () => {
    const studio = new QuiltStudio();
    const outcomes = lessons.map(() => {
      studio.free = false;
      return finishLesson(studio);
    });
    expect(outcomes).toEqual(['lesson', 'light', 'lesson', 'lesson', 'all']);
  });

  it('every lesson goal points at a gap or a patch it can change', () => {
    for (const lesson of lessons) {
      const quilt = lesson.quilt();
      for (const goal of lesson.goals) {
        const cell = goalCell(goal);
        if (goal.kind === 'family' || goal.kind === 'fabric') expect(quilt[cell!]).toBeNull();
        if (goal.kind === 'tile') expect(quilt[cell!]).toMatchObject({ shape: 'triangle' });
        if (goal.kind === 'tile') expect(quilt[cell!]).not.toHaveProperty('other');
        if (goal.kind === 'spin') expect(quilt[cell!]?.turn).not.toBe(goal.turn);
      }
    }
  });

  it('free play keeps its own quilt, so switching never solves a lesson', () => {
    const studio = new QuiltStudio({ step: 2 });
    studio.toggle();
    expect(studio.lay(at(1, 1), 'square', 'blue')).toBe('ok');
    studio.toggle();
    expect(studio.quilt[at(1, 1)]).toBeNull();
    expect(studio.lay(0, 'square', 'red')).toBe(false);
    expect(studio.sew(0, 'heart')).toBe(false);
    expect(studio.drapeOn('picnic')).toBe(false);
  });

  it('free play lays patches, fills a triangle\'s empty half, turns it, and sews on motifs', () => {
    const studio = new QuiltStudio();
    studio.free = true;
    expect(studio.sew(0, 'heart')).toBe(false);
    studio.lay(0, 'triangle', 'red');
    expect(studio.quilt[0]).toEqual({ shape: 'triangle', fabric: 'red', turn: 0 });
    studio.lay(0, 'triangle', 'blue');
    expect(studio.quilt[0]).toEqual({ shape: 'triangle', fabric: 'red', turn: 0, other: 'blue' });
    studio.lay(0, 'triangle', 'green');
    expect(studio.quilt[0]).toMatchObject({ turn: 1, other: 'blue' });
    expect(studio.spin(0)).toBe('ok');
    expect(studio.quilt[0]?.turn).toBe(2);
    expect(studio.sew(0, 'star')).toBe('ok');
    studio.lay(0, 'square', 'yellow');
    expect(studio.quilt[0]).toEqual({ shape: 'square', fabric: 'yellow', turn: 0, motif: 'star' });
    expect(studio.spin(0)).toBe(false);
    expect(studio.sew(0, null)).toBe('ok');
    expect(studio.quilt[0]?.motif).toBeUndefined();
    expect(studio.unpick(0)).toBe('ok');
    expect(studio.quilt[0]).toBeNull();
    expect(studio.drapeOn('picnic')).toBe('ok');
    studio.lay(5, 'square', 'red');
    studio.clear();
    expect(studio.quilt).toEqual(empty());
    expect(studio.drape).toBe('picnic');
  });

  it('rejects patches out of range', () => {
    const studio = new QuiltStudio();
    studio.free = true;
    expect(studio.lay(CELLS, 'square', 'red')).toBe(false);
    expect(studio.lay(-1, 'square', 'red')).toBe(false);
    expect(studio.lay(0.5, 'square', 'red')).toBe(false);
    expect(studio.spin(CELLS)).toBe(false);
    expect(studio.sew(CELLS, 'moon')).toBe(false);
  });

  it('sorts fabrics into warm and cool', () => {
    expect((['red', 'orange', 'yellow'] as const).map(familyOf)).toEqual(['warm', 'warm', 'warm']);
    expect((['blue', 'green', 'purple'] as const).map(familyOf)).toEqual(['cool', 'cool', 'cool']);
  });
});

describe('saved quilt studio (PANT-2837)', () => {
  it('round-trips the step, the free quilt and the drape', () => {
    const studio = new QuiltStudio({ step: 3 });
    studio.free = true;
    studio.lay(2, 'triangle', 'green');
    studio.spin(2);
    studio.sew(2, 'flower');
    studio.drapeOn('picnic');
    const saved = readQuiltSave(JSON.parse(JSON.stringify(studio.save())))!;
    expect(saved.step).toBe(3);
    expect(saved.drape).toBe('picnic');
    expect(saved.quilt?.[2]).toEqual({ shape: 'triangle', fabric: 'green', turn: 1, motif: 'flower' });
    const again = new QuiltStudio(saved);
    expect(again.lesson?.id).toBe('pinwheel');
    again.free = true;
    expect(again.quilt[2]?.motif).toBe('flower');
    expect(again.drape).toBe('picnic');
  });

  it('nothing worth keeping is undefined', () => {
    expect(readQuiltSave(new QuiltStudio().save())).toBeUndefined();
    expect(readQuiltSave(null)).toBeUndefined();
    expect(readQuiltSave('x')).toBeUndefined();
  });

  it('bounds and checks whatever localStorage holds', () => {
    const saved = readQuiltSave({
      step: 99,
      drape: 'roof',
      quilt: [
        { shape: 'square', fabric: 'pink' },
        { shape: 'triangle', fabric: 'red', turn: 7, other: 'gold', motif: 'skull' },
        { shape: 'square', fabric: 'blue', turn: 3, other: 'red', motif: 'moon' },
        7,
        ...Array(30).fill({ shape: 'square', fabric: 'green' }),
      ],
    })!;
    expect(saved.step).toBe(0);
    expect(saved.drape).toBeUndefined();
    expect(saved.quilt).toHaveLength(CELLS);
    expect(saved.quilt!.slice(0, 4)).toEqual([
      null,
      { shape: 'triangle', fabric: 'red', turn: 0 },
      { shape: 'square', fabric: 'blue', turn: 0, motif: 'moon' },
      null,
    ]);
    expect(new QuiltStudio({ step: -2 }).step).toBe(0);
    expect(new QuiltStudio({ step: 1.5 }).step).toBe(0);
  });

  it('readQuilt deep-copies', () => {
    const live = empty();
    live[0] = { shape: 'square', fabric: 'red', turn: 0 } satisfies Patch;
    const copy = readQuilt(live)!;
    copy[0]!.fabric = 'blue';
    expect(live[0]?.fabric).toBe('red');
  });
});

describe('quilt studio progress (PANT-2837)', () => {
  it('keeps the studio per child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const studio = new QuiltStudio({ step: 2 });
    studio.free = true;
    studio.lay(0, 'square', 'red');
    p.setQuilt(studio.save());
    expect(new Progress(store).child.quilt?.quilt?.[0]?.fabric).toBe('red');
    expect(new Progress(store).child.quilt?.step).toBe(2);
    p.selectChild(p.addChild('owl')!);
    expect(p.child.quilt).toBeUndefined();
    p.setQuilt(new QuiltStudio().save());
    expect(p.child.quilt).toBeUndefined();
    p.setQuilt(studio.save());
    p.reset();
    expect(new Progress(store).child.quilt).toBeUndefined();
  });
});
