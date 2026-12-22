import { describe, expect, it } from 'vitest';
import { DEEPER_GOALS, LIGHT_GOALS, SHELF, ToyBench, mirrorOf, offerFor, parseToymaker, parts0, takes, toyName } from '../../src/core/lantern/toymaker';

/** Play Guided Light through: name each part as it is asked for, then count pairs of wheels. */
function playLight(bench: ToyBench) {
  for (const goal of LIGHT_GOALS) {
    if (goal.steps) {
      for (const part of goal.steps) {
        expect(bench.cue).toBe(part);
        expect(bench.add(part)).toBe('good');
      }
    } else {
      expect(bench.cue).toBe('pairs' + goal.pairs);
      for (let i = 1; i <= goal.pairs!; i++) {
        expect(bench.add('axle')).toBe('changed');
        expect(bench.cue).toBe('wheel');
        expect(bench.add('wheel')).toBe(i === goal.pairs ? 'good' : 'changed');
      }
      expect(bench.cue).toBe('counted' + goal.pairs);
    }
    expect(bench.roll()).toBe('good');
  }
}

/** Play Guided Deeper through: balance the sled, fit two plushies, then mirror the stripes twice. */
function playDeeper(bench: ToyBench) {
  expect(bench.cue).toBe('balance');
  expect(bench.roll()).toBe('wrong');
  expect(bench.seat('right')).toBe('changed');
  expect(bench.seat('right')).toBe('good');
  expect(bench.roll()).toBe('good');
  expect(bench.cue).toBe('fit');
  expect(bench.add('plank')).toBe('changed');
  expect(bench.cue).toBe('fitwheels');
  expect(bench.add('axle')).toBe('changed');
  expect(bench.add('wheel')).toBe('good');
  expect(bench.roll()).toBe('good');
  for (const goal of DEEPER_GOALS.slice(2)) {
    expect(bench.cue).toBe(goal.cue);
    while (bench.stripeGoal) {
      const { at, paint } = bench.stripeGoal;
      expect(paint).toBe(goal.start.stripes[mirrorOf(at)]);
      expect(bench.paint(paint)).toBe(at === 5 ? 'good' : 'changed');
    }
    expect(bench.roll()).toBe('good');
  }
}

describe('the toymaker bench rules', () => {
  it('names toys by their parts', () => {
    const t = parts0();
    expect(toyName(t)).toBe('parts');
    expect(toyName({ ...t, body: 'top' })).toBe('spinning top');
    expect(toyName({ ...t, body: 'runners' })).toBe('sled');
    expect(toyName({ ...t, body: 'runners', fin: true })).toBe('rocket sled');
    expect(toyName({ ...t, body: 'plank', length: 1 })).toBe('cart');
    expect(toyName({ ...t, body: 'plank', length: 1, sail: true })).toBe('sail cart');
    expect(toyName({ ...t, body: 'plank', length: 3 })).toBe('train');
  });

  it('lets only fitting parts onto each body', () => {
    expect(takes(null, 'plank')).toBe(true);
    expect(takes(null, 'wheel')).toBe(false);
    expect(takes('top', 'peg')).toBe(true);
    expect(takes('top', 'wheel')).toBe(false);
    expect(takes('top', 'riders')).toBe(false);
    expect(takes('runners', 'fin')).toBe(true);
    expect(takes('runners', 'axle')).toBe(false);
    expect(takes('plank', 'sail')).toBe(true);
    expect(takes('plank', 'runners')).toBe(false);
  });

  it('offers the asked part with two others, in rack order', () => {
    for (const want of ['plank', 'axle', 'wheel', 'peg', 'fin', 'runners'] as const) {
      const offer = offerFor(want);
      expect(offer).toHaveLength(3);
      expect(offer).toContain(want);
    }
  });

  it('walks Guided Light, then Guided Deeper, then opens free play', () => {
    const bench = new ToyBench();
    expect(bench.free).toBe(false);
    // A wrong part never fails: the cue stays and nothing changes.
    expect(bench.add('wheel')).toBe('wrong');
    expect(bench.cue).toBe('plank');
    playLight(bench);
    expect(bench.finished).toBe(true);
    expect(bench.cue).toBe('light');
    bench.next();
    expect(bench.done).toBe(1);
    expect(bench.level).toBe(1);
    playDeeper(bench);
    expect(bench.finished).toBe(true);
    bench.next();
    expect(bench.done).toBe(2);
    expect(bench.free).toBe(true);
    expect(bench.shelf).toHaveLength(LIGHT_GOALS.length + DEEPER_GOALS.length);
  });

  it('never counts past the pairs asked for', () => {
    const bench = new ToyBench();
    while (!bench.lightGoal?.pairs) {
      bench.add(bench.wantPart!);
      if (bench.ready) bench.roll();
    }
    expect(bench.toy.body).toBe('plank');
    bench.add('axle');
    bench.add('axle');
    expect(bench.add('axle')).toBe('wrong');
    expect(bench.add('peg')).toBe('wrong');
  });

  it('builds anything in free play, but a cart needs wheels to roll', () => {
    const bench = new ToyBench({ done: 2, shelf: [] });
    expect(bench.free).toBe(true);
    expect(bench.add('wheel')).toBe('wrong');
    expect(bench.roll()).toBe('wrong');
    for (let i = 0; i < 6; i++) bench.add('plank');
    expect(bench.add('plank')).toBe('wrong');
    expect(bench.toy.length).toBe(6);
    expect(bench.roll()).toBe('wrong');
    bench.add('axle');
    bench.add('wheel');
    bench.add('sail');
    expect(bench.toy.sail).toBe(true);
    bench.add('sail');
    expect(bench.toy.sail).toBe(false);
    expect(bench.paint('rainbow')).toBe('changed');
    expect(bench.toy.stripes[0]).toBe('rainbow');
    bench.paint('rainbow', 0);
    expect(bench.toy.stripes[0]).toBeNull();
    // Swapping to runners drops the wheels and keeps the stripes.
    bench.paint('red', 2);
    bench.add('runners');
    expect(bench.toy).toMatchObject({ body: 'runners', length: 1, axles: 0, pairs: 0 });
    expect(bench.toy.stripes[2]).toBe('red');
    bench.add('fin');
    expect(toyName(bench.toy)).toBe('rocket sled');
    expect(bench.roll()).toBe('good');
    expect(bench.toy.body).toBeNull();
    expect(bench.takeApart()).toBe(true);
  });

  it('keeps a lesson toy when asked to take it apart', () => {
    const bench = new ToyBench();
    bench.add('plank');
    expect(bench.takeApart()).toBe(false);
    expect(bench.toy.body).toBe('plank');
  });

  it('keeps the newest toys on the shelf', () => {
    const bench = new ToyBench({ done: 2, shelf: [] });
    for (let i = 0; i < SHELF + 3; i++) {
      bench.add('top');
      bench.roll();
    }
    expect(bench.shelf).toHaveLength(SHELF);
  });

  it('reads saves defensively', () => {
    expect(parseToymaker(undefined)).toBeUndefined();
    expect(parseToymaker({ done: 0, shelf: [] })).toBeUndefined();
    expect(parseToymaker({ done: 7, shelf: [{ body: 'rocket' }] })).toBeUndefined();
    const save = parseToymaker({ done: 1, shelf: [{ body: 'plank', length: 99, axles: 99, pairs: 99, pegs: 9, sail: true, stripes: ['red', 'mud'], riders: [9, -1] }, { body: 'top', wings: true, riders: [2, 2] }] });
    expect(save?.done).toBe(1);
    expect(save?.shelf[0]).toMatchObject({ length: 6, axles: 7, pairs: 7, pegs: 2, sail: true, riders: [3, 0] });
    expect(save?.shelf[0].stripes.slice(0, 2)).toEqual(['red', null]);
    expect(save?.shelf[1]).toMatchObject({ wings: false, riders: [0, 0] });
    const bench = new ToyBench(save);
    expect(bench.level).toBe(1);
    expect(bench.cue).toBe('balance');
  });
});
