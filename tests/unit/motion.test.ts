import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion, reducedMotion } from '../../src/core/motion';

/** ui-redo (design discussion Q8): one answer to "should the interface move?". */
describe('reducedMotion', () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubMedia = (reduce: boolean) =>
    vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: reduce && q === '(prefers-reduced-motion: reduce)' }) });

  it('is still when the device asks for reduced motion', () => {
    stubMedia(true);
    expect(prefersReducedMotion()).toBe(true);
    expect(reducedMotion()).toBe(true);
    expect(reducedMotion(false)).toBe(true);
  });

  it('is still when Calm is on, whatever the device says', () => {
    stubMedia(false);
    expect(prefersReducedMotion()).toBe(false);
    expect(reducedMotion(true)).toBe(true);
    expect(reducedMotion(false)).toBe(false);
  });

  it('moves when nothing asks it not to, and is safe without a window', () => {
    vi.stubGlobal('window', undefined);
    expect(prefersReducedMotion()).toBe(false);
    expect(reducedMotion()).toBe(false);
  });
});
