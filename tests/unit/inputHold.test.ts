import { describe, expect, it } from 'vitest';
import { holdInput } from '../../src/core/inputHold';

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
