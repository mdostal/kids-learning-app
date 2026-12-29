import { describe, expect, it } from 'vitest';
import { countedHold, holdInput, pageLifts } from '../../src/core/inputHold';

/** A game's input switch and its step event, as holdInput sees them. */
function fakeGame(down: boolean[]) {
  const input = { enabled: true, pointers: down.map((isDown) => ({ isDown })) };
  const listeners = new Set<() => void>();
  const steps = {
    on: (_e: string, fn: () => void) => listeners.add(fn),
    off: (_e: string, fn: () => void) => listeners.delete(fn),
  };
  return { input, steps, step: () => [...listeners].forEach((fn) => fn()), listening: () => listeners.size };
}

describe('holdInput: a sheet over the whole game takes the presses', () => {
  it('holds at once when no pointer is down, and gives the input back on release', () => {
    const g = fakeGame([false, false]);
    const release = holdInput(g.input, g.steps, 'poststep');
    expect(g.input.enabled).toBe(false);
    expect(g.listening()).toBe(0);
    release();
    expect(g.input.enabled).toBe(true);
  });

  it('waits for the press that opened the sheet to lift, then holds at the next step', () => {
    const g = fakeGame([false, true]);
    const release = holdInput(g.input, g.steps, 'poststep');
    expect(g.input.enabled).toBe(true);
    g.step();
    expect(g.input.enabled).toBe(true);
    g.input.pointers[1]!.isDown = false;
    g.step();
    expect(g.input.enabled).toBe(false);
    expect(g.listening()).toBe(0);
    // A later press on the sheet changes nothing: the hold stays until the release.
    g.input.pointers[0]!.isDown = true;
    g.step();
    expect(g.input.enabled).toBe(false);
    release();
    expect(g.input.enabled).toBe(true);
  });

  it('also tries just after a lift, so a press within the frame after the lift is held too', () => {
    const g = fakeGame([true]);
    const fns = new Set<() => void>();
    const lifts = { on: (fn: () => void) => fns.add(fn), off: (fn: () => void) => fns.delete(fn) };
    const release = holdInput(g.input, g.steps, 'poststep', lifts);
    expect(g.input.enabled).toBe(true);
    g.input.pointers[0]!.isDown = false;
    [...fns].forEach((fn) => fn());
    expect(g.input.enabled).toBe(false);
    expect(fns.size).toBe(0);
    expect(g.listening()).toBe(0);
    release();
    expect(g.input.enabled).toBe(true);
  });

  it('released before the lift: the input was never held, and nothing listens on', () => {
    const g = fakeGame([true]);
    const release = holdInput(g.input, g.steps, 'poststep');
    release();
    expect(g.listening()).toBe(0);
    g.input.pointers[0]!.isDown = false;
    g.step();
    expect(g.input.enabled).toBe(true);
  });

  it('a second release does not undo a hold made after it', () => {
    const g = fakeGame([false]);
    const first = holdInput(g.input, g.steps, 'poststep');
    first();
    const second = holdInput(g.input, g.steps, 'poststep');
    first();
    expect(g.input.enabled).toBe(false);
    second();
    expect(g.input.enabled).toBe(true);
  });
});

describe('pageLifts: when the page tells a hold to try again', () => {
  const fakePage = () => {
    const heard = new Map<string, () => void>();
    const timers: (() => void)[] = [];
    const page = {
      addEventListener: (type: string, fn: () => void) => heard.set(type, fn),
      setTimeout: (fn: () => void) => timers.push(fn),
    } as unknown as Pick<Window, 'addEventListener' | 'setTimeout'>;
    return { page, fire: (type: string) => heard.get(type)?.(), timers };
  };

  it('tells just after a lift (once the game has heard it), and at once as a press starts', () => {
    const { page, fire, timers } = fakePage();
    const lifts = pageLifts(page);
    let told = 0;
    lifts.on(() => told++);
    fire('touchend');
    expect(told).toBe(0);
    timers.shift()!();
    expect(told).toBe(1);
    fire('mousedown');
    fire('touchstart');
    expect(told).toBe(3);
  });
});

describe('countedHold: several sheets over the game at once', () => {
  function counted() {
    const log: string[] = [];
    const hold = countedHold(() => {
      log.push('hold');
      return () => log.push('release');
    });
    return { log, hold };
  }

  it('holds from the first sheet to come until the last to go', () => {
    const { log, hold } = counted();
    hold('stay', true); // the wait until the tablet is pinned
    hold('parent', true); // the grown-ups' area opens over it
    expect(log).toEqual(['hold']);
    hold('parent', false); // closed without turning the switch off: the wait is still there
    expect(log).toEqual(['hold']);
    hold('stay', false);
    expect(log).toEqual(['hold', 'release']);
  });

  it('whichever goes first, the other still holds', () => {
    const { log, hold } = counted();
    hold('stay', true);
    hold('parent', true);
    hold('stay', false); // the switch is turned off inside the grown-ups' area
    expect(log).toEqual(['hold']);
    hold('parent', false);
    expect(log).toEqual(['hold', 'release']);
  });

  it('a sheet that says it came twice, or went without coming, changes nothing', () => {
    const { log, hold } = counted();
    hold('parent', false);
    expect(log).toEqual([]);
    hold('parent', true);
    hold('parent', true);
    hold('parent', false);
    expect(log).toEqual(['hold', 'release']);
    hold('stay', true);
    expect(log).toEqual(['hold', 'release', 'hold']);
  });
});
