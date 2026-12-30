import { describe, expect, it } from 'vitest';
import { MotionWatch, type MoveNote } from '../../src/core/motionWatch';

const back = (value: MoveNote['value']): MoveNote => ({ value, back: true, forever: false });
const oneWay = (value: MoveNote['value']): MoveNote => ({ value, back: false, forever: false });
const forever = (value: MoveNote['value']): MoveNote => ({ value, back: true, forever: true });

function setup() {
  const thing = { scaleX: 1, scaleY: 1, x: 100 };
  const watch = new MotionWatch(() => 42);
  const read = (v: MoveNote['value']): number => (thing as Record<string, number>)[v];
  const name = (): string => 'activity: stone';
  return { thing, watch, read, name };
}

describe('the motion watch finds things that did not come back', () => {
  it('one bounce that lands where it began is no fault', () => {
    const { thing, watch, read, name } = setup();
    watch.begin('a', thing, [back('scaleX'), back('scaleY')], read, name);
    thing.scaleX = 1.15;
    thing.scaleX = 1;
    watch.end('a', thing, read, name);
    expect(watch.faults()).toEqual([]);
  });

  it('two bounces that overlap and leave the thing bigger are a drift, with where it was and where it is', () => {
    const { thing, watch, read, name } = setup();
    watch.begin('a', thing, [back('scaleX')], read, name);
    thing.scaleX = 1.1; // the second tap lands here: a hand-made yoyo comes back to 1.1
    watch.begin('b', thing, [back('scaleX')], read, name);
    watch.end('a', thing, read, name);
    expect(watch.faults()).toEqual([]); // not judged while one is still in the air
    watch.end('b', thing, read, name);
    expect(watch.faults()).toEqual([{ kind: 'drift', thing: 'activity: stone', value: 'scaleX', rest: 1, now: 1.1, moves: 2, at: 42 }]);
  });

  it('the same fault again is one line, with the furthest the thing was left', () => {
    const { thing, watch, read, name } = setup();
    for (const left of [1.1, 1.3, 1.2]) {
      thing.scaleX = 1;
      watch.begin('a', thing, [back('scaleX')], read, name);
      watch.begin('b', thing, [back('scaleX')], read, name);
      thing.scaleX = left;
      watch.end('a', thing, read, name);
      watch.end('b', thing, read, name);
    }
    expect(watch.faults()).toHaveLength(1);
    expect(watch.faults()[0].now).toBe(1.3);
  });

  it('a group with a one-way move in it is meant to end somewhere new: not judged', () => {
    const { thing, watch, read, name } = setup();
    watch.begin('grow-in', thing, [oneWay('scaleX')], read, name);
    watch.begin('bounce', thing, [back('scaleX')], read, name);
    thing.scaleX = 0.7;
    watch.end('grow-in', thing, read, name);
    watch.end('bounce', thing, read, name);
    expect(watch.faults()).toEqual([]);
  });

  it('a rounding step is not a fault; half a pixel off is fine, two pixels is not', () => {
    const { thing, watch, read, name } = setup();
    watch.begin('a', thing, [back('x')], read, name);
    thing.x = 100.4;
    watch.end('a', thing, read, name);
    expect(watch.faults()).toEqual([]);
    thing.x = 100;
    watch.begin('b', thing, [back('x')], read, name);
    thing.x = 102;
    watch.end('b', thing, read, name);
    expect(watch.faults().map((f) => f.kind)).toEqual(['drift']);
  });

  it('a second never-ending move on a value that already has one is a stacked loop', () => {
    const { thing, watch, read, name } = setup();
    watch.begin('pulse-1', thing, [forever('scaleX')], read, name);
    watch.begin('pulse-2', thing, [forever('scaleX')], read, name);
    expect(watch.faults().map((f) => [f.kind, f.moves])).toEqual([['stacked-loop', 2]]);
  });

  it('a move killed without a word is dropped, and the next group starts clean', () => {
    const { thing, watch, read, name } = setup();
    watch.begin('pulse-1', thing, [forever('scaleX')], read, name);
    thing.scaleX = 1.05; // killed here by the game, which then sets the size itself
    thing.scaleX = 1;
    watch.begin('pulse-2', thing, [forever('scaleX')], read, name, (m) => m !== 'pulse-1');
    expect(watch.faults()).toEqual([]);
  });

  it('a thing that is gone is not judged, and reset clears the list', () => {
    const { thing, watch, read, name } = setup();
    watch.begin('a', thing, [back('scaleX')], read, name);
    thing.scaleX = 3;
    watch.end('a', thing, read, name, true);
    expect(watch.faults()).toEqual([]);
    watch.begin('b', thing, [back('scaleX')], read, name);
    thing.scaleX = 5;
    watch.end('b', thing, read, name);
    expect(watch.faults()).toHaveLength(1);
    watch.reset();
    expect(watch.faults()).toEqual([]);
  });
});
