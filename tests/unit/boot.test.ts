import { describe, expect, it } from 'vitest';
import { BOOT_STEPS, BootProgress, mayOpenWithout } from '../../src/core/boot';

function record(): { seen: [number, boolean][]; boot: BootProgress } {
  const seen: [number, boolean][] = [];
  return { seen, boot: new BootProgress((v, done) => seen.push([v, done])) };
}

describe('boot progress (C6)', () => {
  it('fills step by step and reads 1 only when finished', () => {
    const { seen, boot } = record();
    boot.step('script', 1);
    boot.step('art', 0.5);
    boot.step('art', 1);
    boot.step('world', 1);
    expect(boot.done).toBe(false);
    boot.finish();
    expect(seen).toEqual([
      [0.1, false],
      [0.3, false],
      [0.5, false],
      [0.95, false],
      [1, true],
    ]);
  });

  it('never goes back, and ignores repeats and steps after the boot', () => {
    const { seen, boot } = record();
    boot.step('art', 1);
    boot.step('script', 1);
    boot.step('art', 1);
    boot.step('art', 0.2);
    boot.finish();
    boot.step('world', 0.5);
    boot.finish();
    expect(seen).toEqual([
      [0.5, false],
      [1, true],
    ]);
    expect(boot.progress).toBe(1);
  });

  it('clamps odd loader values', () => {
    const { boot } = record();
    boot.step('world', Number.NaN);
    expect(boot.progress).toBe(BOOT_STEPS.world[0]);
    boot.step('world', 7);
    expect(boot.progress).toBe(BOOT_STEPS.world[1]);
  });

  it('the steps cover the bar in order and leave the last bit for the first place on screen', () => {
    const spans = Object.values(BOOT_STEPS);
    expect(spans[0][0]).toBe(0);
    spans.forEach(([from, to], i) => {
      expect(to).toBeGreaterThan(from);
      if (i > 0) expect(from).toBe(spans[i - 1][1]);
    });
    expect(spans[spans.length - 1][1]).toBeLessThan(1);
  });
});

describe('mayOpenWithout (t-130)', () => {
  const needed = (key: string): boolean => key === 'ground';
  it('opens when nothing is missing', () => expect(mayOpenWithout([], needed, false)).toBe(true));
  it('first loads again, whatever is missing', () => expect(mayOpenWithout(['star'], needed, false)).toBe(false));
  it('then opens without a few small pictures', () => expect(mayOpenWithout(['star', 'kite', 'post'], needed, true)).toBe(true));
  it('never opens without the ground, or with many missing', () => {
    expect(mayOpenWithout(['ground'], needed, true)).toBe(false);
    expect(mayOpenWithout(['a', 'b', 'c', 'd'], needed, true)).toBe(false);
  });
});
