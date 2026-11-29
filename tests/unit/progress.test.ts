import { describe, expect, it, vi } from 'vitest';
import { parseProgress, Progress, PROGRESS_KEY, type ProgressData } from '../../src/core/progress';
import type { KeyValueStore } from '../../src/core/sound';

function memoryStore(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  } satisfies KeyValueStore & { data: Map<string, string> };
}

const saved = (store: ReturnType<typeof memoryStore>) => JSON.parse(store.data.get(PROGRESS_KEY)!) as ProgressData;

describe('Progress: save and load on the device', () => {
  it('starts fresh: Easy mode, no stars', () => {
    const p = new Progress(memoryStore());
    expect(p.mode).toBe('easy');
    expect(p.totalStars).toBe(0);
    expect(p.snapshot()).toEqual({ v: 1, mode: 'easy', done: [] });
  });

  it('finishing an activity saves a star right away, once', () => {
    const store = memoryStore();
    const p = new Progress(store);
    expect(p.complete('stub', 'star-1')).toBe(true);
    expect(p.complete('stub', 'star-1')).toBe(false);
    expect(p.isDone('stub', 'star-1')).toBe(true);
    expect(saved(store).done).toEqual(['stub/star-1']);
  });

  it('a new session (app reopened) loads what was saved', () => {
    const store = memoryStore();
    const first = new Progress(store);
    first.complete('stub', 'star-1');
    first.complete('stub', 'star-3');
    first.complete('other', 'a');
    first.setMode('hard');

    const again = new Progress(store);
    expect(again.mode).toBe('hard');
    expect(again.totalStars).toBe(3);
    expect(again.starsIn('stub')).toBe(2);
    expect(again.starsIn('other')).toBe(1);
    expect(again.starsIn('st')).toBe(0); // world ids match whole, not by prefix
    expect(again.isDone('stub', 'star-2')).toBe(false);
  });

  it('reset clears stars and stickers but keeps the mode', () => {
    const store = memoryStore();
    const p = new Progress(store);
    p.setMode('hard');
    p.complete('stub', 'star-1');
    p.reset();
    expect(p.totalStars).toBe(0);
    expect(saved(store)).toEqual({ v: 1, mode: 'hard', done: [] });
    expect(new Progress(store).totalStars).toBe(0);
  });

  it('tells listeners about every change', () => {
    const p = new Progress(memoryStore());
    const fn = vi.fn();
    const off = p.onChange(fn);
    p.complete('stub', 'star-1');
    p.setMode('hard');
    p.setMode('hard'); // no change, no event
    p.reset();
    expect(fn).toHaveBeenCalledTimes(3);
    off();
    p.complete('stub', 'star-2');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('keeps working in memory when the device has no storage or it is full', () => {
    const none = new Progress(null);
    none.complete('stub', 'star-1');
    expect(none.totalStars).toBe(1);

    const full = new Progress({
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    });
    expect(full.complete('stub', 'star-1')).toBe(true);
    expect(full.totalStars).toBe(1);
  });

  it('rejects bad activity ids instead of saving junk', () => {
    expect(() => new Progress(memoryStore()).complete('Stub World', 'x')).toThrow(/Bad activity key/);
  });
});

describe('parseProgress: broken or old data never breaks the app', () => {
  it.each([
    ['nothing saved', null],
    ['not JSON', '{oops'],
    ['an array', '[1,2]'],
    ['a number', '7'],
    ['another version', JSON.stringify({ v: 99, mode: 'hard', done: ['stub/star-1'] })],
  ])('%s loads as a fresh start', (_name, raw) => {
    expect(parseProgress(raw)).toEqual({ v: 1, mode: 'easy', done: [] });
  });

  it('keeps the good parts and drops the bad ones', () => {
    const raw = JSON.stringify({ v: 1, mode: 'sideways', done: ['stub/star-1', 'stub/star-1', 42, 'no slash', 'stub/star-2'] });
    expect(parseProgress(raw)).toEqual({ v: 1, mode: 'easy', done: ['stub/star-1', 'stub/star-2'] });
  });
});
