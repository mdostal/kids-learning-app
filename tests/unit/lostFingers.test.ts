import { describe, expect, it } from 'vitest';
import { lostFingers, watchFingers, type GameFinger } from '../../src/core/lostFingers';

const down = (identifier: number): GameFinger => ({ active: true, identifier });
const up = (identifier: number): GameFinger => ({ active: false, identifier });

describe('lostFingers', () => {
  it('finds nothing when every counted finger is on the glass', () => {
    expect(lostFingers([down(4), down(9), up(0)], [9, 4])).toEqual([]);
  });

  it('finds the counted fingers with none on the glass behind them', () => {
    expect(lostFingers([down(4), down(9), down(11)], [9])).toEqual([0, 2]);
    expect(lostFingers([up(4), up(9)], [])).toEqual([]);
  });

  it('lets one touch stand behind one finger only: a browser may give a number again', () => {
    expect(lostFingers([down(0), down(0)], [0])).toEqual([1]);
  });
});

/** A page and a game with three fingers. `hears: false` is a touch a dialog refused, which the game never hears. */
function stage() {
  const heard = new Map<string, (e: Event) => void>();
  const fingers = [up(0), up(0), up(0)];
  const waiting: (() => void)[] = [];
  const letGo: number[][] = [];
  let glass: number[] = [];
  watchFingers(
    { addEventListener: (type, fn) => void heard.set(type, fn) },
    {
      fingers: () => fingers,
      letGo: (lost) => {
        letGo.push(lost);
        for (const i of lost) fingers[i]!.active = false;
      },
      later: (fn) => void waiting.push(fn),
    },
  );
  const send = (type: string, id: number): void => {
    const list = (ids: number[]) => ids.map((identifier) => ({ identifier }));
    heard.get(type)!({ touches: list(glass), changedTouches: list([id]) } as unknown as Event);
  };
  return {
    fingers,
    letGo,
    land(id: number, hears = true): void {
      glass.push(id);
      send('touchstart', id);
      const free = fingers.find((f) => !f.active);
      if (hears && free) Object.assign(free, down(id));
    },
    lift(id: number, hears = true, type = 'touchend'): void {
      glass = glass.filter((t) => t !== id);
      send(type, id);
      const mine = fingers.find((f) => f.active && f.identifier === id);
      if (hears && mine) mine.active = false;
    },
    /** What was put off until the event had reached everything on the page. */
    settle(): void {
      for (const fn of waiting.splice(0)) fn();
    },
    count: () => fingers.filter((f) => f.active).length,
  };
}

describe('watchFingers', () => {
  it('does nothing while the game hears every landing and lift', () => {
    const s = stage();
    s.land(1);
    s.land(2);
    s.lift(1);
    s.settle();
    s.lift(2);
    s.settle();
    expect(s.letGo).toEqual([]);
    expect(s.count()).toBe(0);
  });

  it('frees a finger whose lift the game never heard, once the glass is empty', () => {
    const s = stage();
    s.land(1);
    s.lift(1, false);
    expect(s.count()).toBe(1);
    s.settle();
    expect(s.count()).toBe(0);
    expect(s.letGo).toEqual([[0]]);
  });

  it('never lets go of a finger that is really down, however many lifts are lost beside it', () => {
    const s = stage();
    s.land(1);
    for (const id of [2, 3, 4, 5]) {
      s.land(id);
      s.lift(id, false);
      s.settle();
    }
    expect(s.fingers[0]).toEqual(down(1));
    // The next landing frees the last lost one before the game hears it.
    s.land(6);
    expect(s.fingers.filter((f) => f.active).map((f) => f.identifier).sort()).toEqual([1, 6]);
  });

  it('leaves a new finger alone when it lands before the put-off check runs', () => {
    const s = stage();
    s.land(1);
    s.lift(1, false);
    s.land(2);
    s.settle();
    expect(s.fingers.filter((f) => f.active)).toEqual([down(2)]);
  });

  it('answers a touch the browser took away as it answers a lift', () => {
    const s = stage();
    s.land(1);
    s.lift(1, false, 'touchcancel');
    s.settle();
    expect(s.count()).toBe(0);
  });
});
