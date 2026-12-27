import { afterEach, describe, expect, it, vi } from 'vitest';
import { DIP, endFlashes, flash, HOP, SHAKE } from '../../src/ui/studioBar';
import { hill, settle, steadyFrames, sway, wobble } from '../../src/ui/steadyDom';

/*
 * Every wobble in a dialog starts at rest and ends at rest (story tt-06, AC13), the rule of
 * src/scenes/steady.ts. The page here cannot animate, so what it is asked to do is written down.
 */
type Asked = { frames: Keyframe[]; cancelled: boolean };
function thing(): { el: HTMLButtonElement; asked: Asked[] } {
  const el = document.createElement('button');
  const asked: Asked[] = [];
  el.animate = ((frames: Keyframe[]) => {
    const one: Asked = { frames, cancelled: false };
    asked.push(one);
    return { cancel: () => (one.cancelled = true) };
  }) as unknown as typeof el.animate;
  return { el, asked };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('a wobble on the page', () => {
  it('starts at rest and ends at rest, whatever its peaks are', () => {
    for (const peaks of [DIP, SHAKE, HOP, ['rotate(9deg)'], []]) {
      const frames = steadyFrames(peaks);
      expect(frames[0]).toEqual({ transform: 'none' });
      expect(frames.at(-1)).toEqual({ transform: 'none' });
      expect(frames).toHaveLength(peaks.length + 2);
    }
  });

  it('tapped again and again, only one move is ever in the air: each new one ends the one before and begins at rest', () => {
    const { el, asked } = thing();
    for (let n = 0; n < 20; n++) wobble(el, SHAKE, 400);
    expect(asked).toHaveLength(20);
    expect(asked.filter((a) => !a.cancelled)).toHaveLength(1);
    expect(asked.every((a) => a.frames[0].transform === 'none' && a.frames.at(-1)!.transform === 'none')).toBe(true);
    settle(el);
    expect(asked.every((a) => a.cancelled)).toBe(true);
  });

  it('nothing is written on the thing itself, so nothing can stick', () => {
    const { el } = thing();
    wobble(el, HOP, 400);
    expect(el.getAttribute('style')).toBeNull();
  });

  it('a press shown on a button uses it, and a closing dialog ends every one of them', () => {
    vi.useFakeTimers();
    const { el, asked } = thing();
    const root = document.createElement('div');
    root.append(el);
    flash(el, 'pressed', false, DIP);
    flash(el, 'no', false, SHAKE, 420);
    expect(asked.map((a) => a.cancelled)).toEqual([true, false]);
    endFlashes(root);
    expect(asked.every((a) => a.cancelled)).toBe(true);
    expect(el.className).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('a small wave on a canvas', () => {
  it('is at rest at both ends, before it begins and after it is over', () => {
    for (const p of [-1, 0, 1, 1.5]) {
      expect(hill(p)).toBeCloseTo(0, 10);
      for (const swings of [1, 2, 3, 5]) expect(sway(p, swings)).toBeCloseTo(0, 10);
    }
    expect(hill(0.5)).toBe(1);
  });

  it('comes and goes without a jump', () => {
    let was = 0;
    for (let p = 0; p <= 1; p += 0.002) {
      const now = sway(p, 3);
      expect(Math.abs(now)).toBeLessThanOrEqual(1);
      expect(Math.abs(now - was)).toBeLessThan(0.05);
      was = now;
    }
  });
});
