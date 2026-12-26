import { describe, expect, it, vi } from 'vitest';
import { STAY_KEY, StayLock, type PinState, type ScreenPinner } from '../../src/core/stayLock';

function memoryStore(init: Record<string, string> = {}) {
  const data = { ...init };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
}

/** A tablet: `answer` is what the grown-up taps on the tablet's own "pin this app?" question. */
function tablet(opts: { state?: PinState; answer?: 'yes' | 'no' | 'broken' } = {}) {
  const t = {
    mode: opts.state ?? ('none' as PinState),
    answer: opts.answer ?? 'yes',
    state: vi.fn(async () => t.mode),
    start: vi.fn(async () => {
      if (t.answer === 'broken') throw new Error('not allowed');
      if (t.answer === 'yes') t.mode = 'pinned';
    }),
    stop: vi.fn(async () => {
      t.mode = 'none';
    }),
  };
  return t satisfies ScreenPinner;
}

describe('StayLock: keep the tablet on the game', () => {
  it('is off until a grown-up turns it on, and a browser or an iPad has no switch at all', async () => {
    const web = new StayLock(memoryStore(), null);
    expect(web.available).toBe(false);
    expect(web.wanted).toBe(false);
    expect(web.waiting).toBe(false);
    // A saved switch from somewhere else changes nothing where the tablet cannot pin.
    const copied = new StayLock(memoryStore({ [STAY_KEY]: '1' }), null);
    expect(copied.wanted).toBe(false);
    expect(copied.waiting).toBe(false);
    await copied.refresh();
    expect(copied.waiting).toBe(false);

    const t = tablet();
    const lock = new StayLock(memoryStore(), t);
    expect(lock.available).toBe(true);
    expect(lock.wanted).toBe(false);
    await lock.refresh();
    expect(lock.waiting).toBe(false);
    expect(t.start).not.toHaveBeenCalled();
  });

  it('turning it on asks the tablet to pin at once, and it is remembered', async () => {
    const store = memoryStore();
    const t = tablet();
    const lock = new StayLock(store, t);
    const seen: string[] = [];
    lock.onChange(() => seen.push(`${lock.wanted ? 'on' : 'off'}:${lock.pinned ? 'pinned' : 'free'}`));
    await lock.turnOn();
    expect(t.start).toHaveBeenCalledTimes(1);
    expect(store.data[STAY_KEY]).toBe('1');
    expect(lock.wanted).toBe(true);
    expect(lock.pinned).toBe(true);
    expect(lock.waiting).toBe(false);
    expect(seen.at(-1)).toBe('on:pinned');

    // The app is closed and opened again: the switch is still on, and the game waits to be pinned.
    t.mode = 'none';
    const again = new StayLock(store, t);
    expect(again.wanted).toBe(true);
    expect(again.waiting).toBe(true); // before the tablet has even answered: no play in the gap
    await again.refresh();
    expect(again.waiting).toBe(true);
    await again.pin();
    expect(again.waiting).toBe(false);
    expect(again.pinned).toBe(true);
  });

  it('"no thanks" on the tablet leaves the game waiting; it does not turn the switch off', async () => {
    const t = tablet({ answer: 'no' });
    const lock = new StayLock(memoryStore(), t);
    await lock.turnOn();
    expect(lock.wanted).toBe(true);
    expect(lock.pinned).toBe(false);
    expect(lock.waiting).toBe(true);
    expect(lock.failed).toBe(false);
    t.answer = 'yes';
    await lock.pin();
    expect(lock.waiting).toBe(false);
  });

  it('a child who unpins with the tablet buttons meets the wait again', async () => {
    const t = tablet();
    const lock = new StayLock(memoryStore(), t);
    await lock.turnOn();
    const changes = vi.fn();
    lock.onChange(changes);
    t.mode = 'none'; // Back and Overview held together
    await lock.refresh();
    expect(lock.waiting).toBe(true);
    expect(changes).toHaveBeenCalledTimes(1);
    // Asking again with nothing new tells nobody.
    await lock.refresh();
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it('turning it off unpins the tablet and stops the wait', async () => {
    const store = memoryStore();
    const t = tablet();
    const lock = new StayLock(store, t);
    await lock.turnOn();
    await lock.turnOff();
    expect(t.stop).toHaveBeenCalledTimes(1);
    expect(store.data[STAY_KEY]).toBe('0');
    expect(lock.wanted).toBe(false);
    expect(lock.pinned).toBe(false);
    expect(lock.waiting).toBe(false);
    expect(new StayLock(store, t).wanted).toBe(false);
  });

  it('a tablet held by its owner (managed, fully locked) counts as pinned and is not unpinned by the game', async () => {
    const t = tablet({ state: 'locked' });
    const lock = new StayLock(memoryStore({ [STAY_KEY]: '1' }), t);
    await lock.refresh();
    expect(lock.pinned).toBe(true);
    expect(lock.waiting).toBe(false);
    await lock.turnOff();
    expect(t.stop).not.toHaveBeenCalled();
  });

  it('a tablet that cannot pin says so and never leaves the game waiting', async () => {
    const t = tablet({ answer: 'broken' });
    const lock = new StayLock(memoryStore(), t);
    await lock.turnOn();
    expect(lock.failed).toBe(true);
    expect(lock.wanted).toBe(false);
    expect(lock.waiting).toBe(false);

    // A tablet that stops answering at all (the question itself fails) does not hold the game either.
    const dead: ScreenPinner = { state: () => Promise.reject(new Error('gone')), start: () => Promise.reject(new Error('gone')), stop: () => Promise.reject(new Error('gone')) };
    const held = new StayLock(memoryStore({ [STAY_KEY]: '1' }), dead);
    expect(held.waiting).toBe(true);
    await held.refresh();
    expect(held.failed).toBe(true);
    expect(held.waiting).toBe(false);
  });

  it('copes with a device that will not save the switch', async () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const lock = new StayLock(full, tablet());
    await lock.turnOn();
    expect(lock.wanted).toBe(true);
    expect(lock.pinned).toBe(true);
  });
});
