import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import {
  BELL_ROUNDS, KiteStudio, LIGHT, MAX_BOWS, MAX_TAILS, SKY_START, STEADY, flight, lessons, readKite, readKiteSave,
} from '../../src/core/lantern/kites';

/** Play one guided lesson through with the right answers. */
function finish(studio: KiteStudio) {
  const outcomes = [];
  for (let goal = studio.goal; goal; goal = studio.free ? undefined : studio.goal) {
    const before = studio.step;
    if (goal.kind === 'shape') outcomes.push(studio.shape(goal.shape));
    else if (goal.kind === 'word') outcomes.push(studio.choose(goal.answer));
    else if (goal.kind === 'panel') outcomes.push(studio.paint(goal.color));
    else if (goal.kind === 'launch') outcomes.push(studio.launch());
    else outcomes.push(studio.bow());
    if (studio.step !== before) break;
  }
  return outcomes;
}

describe('kite workshop rules (PANT-2846)', () => {
  it('a kite flies steady only with matching wings and a heavy enough tail', () => {
    expect(flight({ shape: 'diamond', tails: 1, bows: STEADY })).toBe('steady');
    expect(flight({ shape: 'diamond', tails: 1, bows: STEADY - 1 })).toBe('spin');
    expect(flight({ shape: 'box', left: 'red', right: 'blue', tails: 1, bows: STEADY })).toBe('tilt');
    expect(flight({ shape: 'box', left: 'red', tails: 1, bows: STEADY })).toBe('tilt');
    // Three ribbon tails of one bow weigh as much as one tail of three.
    expect(flight({ shape: 'dragon', left: 'red', right: 'red', tails: 3, bows: 1 })).toBe('steady');
  });

  it('Guided Light names the diamond, box and dragon kites; a wrong shape only repeats', () => {
    const studio = new KiteStudio();
    expect(studio.lesson?.id).toBe('shapes');
    expect(studio.shape('dragon')).toBe(false);
    expect(studio.goal).toEqual({ kind: 'shape', shape: 'diamond' });
    expect(finish(studio).at(-1)).toBe('lesson');
    expect(studio.lesson?.id).toBe('tails');
  });

  it('counts tail bows from one on a bare tail, each count its own goal', () => {
    const studio = new KiteStudio({ step: 1 });
    expect(studio.goal).toEqual({ kind: 'count', n: 2 });
    expect(studio.bow()).toBe('more');
    expect(studio.kite.bows).toBe(1);
    expect(studio.bow()).toBe('ok');
    expect(studio.goal).toEqual({ kind: 'count', n: 4 });
    expect(studio.kite.bows).toBe(0);
    expect(studio.shape('box')).toBe(false);
    expect(finish(studio).at(-1)).toBe('lesson');
    expect(studio.lesson?.id).toBe('words');
  });

  it('the wind words breeze, gust, lift and tail swap sides and finish Guided Light', () => {
    const goals = lessons[2].goals;
    expect(goals.map(g => (g.kind === 'word' ? g.word : ''))).toEqual(['breeze', 'gust', 'lift', 'tail']);
    for (const goal of goals) {
      if (goal.kind !== 'word') throw new Error('word lesson');
      expect(goal.pair[goal.answer]).toBe(goal.word);
    }
    expect(new Set(goals.map(g => (g.kind === 'word' ? g.answer : -1)))).toEqual(new Set([0, 1]));
    const studio = new KiteStudio({ step: 2 });
    expect(studio.choose(1)).toBe(false);
    expect(finish(studio).at(-1)).toBe('light');
    expect(studio.step).toBe(LIGHT);
    expect(studio.free).toBe(true);
  });

  it('Guided Deeper balances the wings: only the matching colour goes on the glowing right wing', () => {
    const studio = new KiteStudio({ step: 3 });
    expect(studio.lesson?.id).toBe('balance');
    expect(flight(studio.kite)).toBe('tilt');
    expect(studio.paint('blue')).toBe(false);
    expect(studio.paint('red', 'left')).toBe(false);
    expect(studio.launch()).toBe(false);
    expect(studio.paint('red')).toBe('ok');
    expect(studio.kite).toMatchObject({ shape: 'box', left: 'blue' });
    expect(studio.paint('blue', 'right')).toBe('ok');
    expect(studio.goal).toEqual({ kind: 'launch' });
    expect(flight(studio.kite)).toBe('steady');
    expect(studio.launch()).toBe('lesson');
    expect(studio.lesson?.id).toBe('steady');
  });

  it('Guided Deeper weighs a spinning dragon kite until it flies steady, then launches it', () => {
    const studio = new KiteStudio({ step: 4 });
    expect(flight(studio.kite)).toBe('spin');
    for (let i = 1; i < STEADY; i++) expect(studio.bow()).toBe('more');
    expect(studio.bow()).toBe('ok');
    expect(flight(studio.kite)).toBe('steady');
    expect(studio.launch()).toBe('all');
    expect(studio.step).toBe(0);
    expect(studio.free).toBe(true);
  });

  it('free play builds any kite within bounds and keeps it apart from the lesson', () => {
    const studio = new KiteStudio({ step: 3 });
    studio.toggle();
    expect(studio.shape('dragon')).toBe('ok');
    expect(studio.paint('yellow')).toBe(false);
    expect(studio.paint('yellow', 'left')).toBe('ok');
    expect(studio.paint('green', 'right')).toBe('ok');
    for (let i = 0; i < MAX_BOWS; i++) expect(studio.bow()).toBe('ok');
    expect(studio.bow()).toBe(false);
    expect(studio.snip()).toBe('ok');
    for (let i = 1; i < MAX_TAILS; i++) studio.ribbon();
    expect(studio.kite.tails).toBe(MAX_TAILS);
    studio.ribbon();
    expect(studio.kite.tails).toBe(1);
    expect(studio.kite).toEqual({ shape: 'dragon', left: 'yellow', right: 'green', tails: 1, bows: MAX_BOWS - 1 });
    studio.toggle();
    expect(studio.kite).toMatchObject({ shape: 'diamond', left: 'red' });
    expect(studio.snip()).toBe(false);
    expect(studio.ribbon()).toBe(false);
    studio.toggle();
    studio.fresh();
    expect(studio.kite).toEqual({ shape: 'diamond', tails: 1, bows: 0 });
  });

  it('free play swoops across the sky and rings every bell, then a new round floats up', () => {
    const studio = new KiteStudio({ step: 3 });
    expect(studio.swoop(0)).toBe(false);
    studio.toggle();
    expect(studio.launch()).toBe('ok');
    expect(studio.at).toBe(SKY_START);
    expect(studio.swoop(99)).toBe(false);
    const [a, b, c] = BELL_ROUNDS[0];
    expect(studio.swoop(4)).toBe('ok');
    expect(studio.swoop(a)).toBe('more');
    expect(studio.swoop(a)).toBe('ok');
    expect(studio.swoop(b)).toBe('more');
    expect(studio.bells).toEqual([c]);
    expect(studio.swoop(c)).toBe('lesson');
    expect(studio.round).toBe(1);
    expect(studio.bells).toEqual([...BELL_ROUNDS[1]]);
    expect(studio.save().round).toBe(1);
  });

  it('every bell round floats three bells inside the sky, never under the kite at launch', () => {
    for (const round of BELL_ROUNDS) {
      expect(round).toHaveLength(3);
      expect(round).not.toContain(SKY_START);
      for (const cell of round) expect(cell >= 0 && cell < 15).toBe(true);
    }
  });

  it('a saved studio is checked and bounded, and a blank one is not kept', () => {
    expect(readKiteSave(undefined)).toBeUndefined();
    expect(readKiteSave({ step: 0, kite: { shape: 'diamond', tails: 1, bows: 0 } })).toBeUndefined();
    expect(readKiteSave({ step: 99, round: 99, kite: { shape: 'blimp' } })).toBeUndefined();
    expect(readKiteSave({ step: 2 })).toEqual({ step: 2 });
    expect(readKite({ shape: 'box', left: 'purple', right: 'red', tails: 9, bows: 99 })).toEqual({ shape: 'box', right: 'red', tails: 1, bows: 0 });
    expect(readKiteSave({ step: 4, round: 2, kite: { shape: 'dragon', tails: 2, bows: 3 } }))
      .toEqual({ step: 4, round: 2, kite: { shape: 'dragon', tails: 2, bows: 3 } });
    const studio = new KiteStudio({ step: 4, kite: { shape: 'box', left: 'red', right: 'red', tails: 2, bows: 2 }, round: 3 });
    expect(studio.lesson?.id).toBe('steady');
    studio.toggle();
    expect(studio.kite).toEqual({ shape: 'box', left: 'red', right: 'red', tails: 2, bows: 2 });
    expect(studio.round).toBe(3);
  });

});

describe('kite workshop progress (PANT-2846)', () => {
  it('keeps the kite per child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const studio = new KiteStudio({ step: 3 });
    studio.toggle();
    studio.shape('dragon');
    studio.ribbon();
    p.setKites(studio.save());
    expect(new Progress(store).child.kites).toEqual({ step: 3, kite: { shape: 'dragon', tails: 2, bows: 0 } });
    p.selectChild(p.addChild('owl')!);
    expect(p.child.kites).toBeUndefined();
    p.setKites(new KiteStudio().save());
    expect(p.child.kites).toBeUndefined();
    p.setKites(studio.save());
    p.reset();
    expect(new Progress(store).child.kites).toBeUndefined();
  });
});
