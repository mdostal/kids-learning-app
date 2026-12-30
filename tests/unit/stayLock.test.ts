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

  it('turning it off always asks the tablet to unpin, even when it was last heard as not pinned', async () => {
    // "No thanks" was the last thing heard; then the grown-up said yes on the tablet and went straight to the switch.
    const t = tablet({ answer: 'no' });
    const lock = new StayLock(memoryStore(), t);
    await lock.turnOn();
    expect(lock.pinned).toBe(false);
    t.mode = 'pinned';
    await lock.turnOff();
    expect(t.stop).toHaveBeenCalledTimes(1);
    expect(t.mode).toBe('none');
    expect(lock.waiting).toBe(false);
  });

  it('a tablet held by its owner (managed, fully locked) counts as pinned, and stays so when the switch goes off', async () => {
    const t = tablet({ state: 'locked' });
    t.stop.mockImplementation(async () => {}); // the app's own unpin leaves a managed lock alone (StayLockPlugin.java)
    const lock = new StayLock(memoryStore({ [STAY_KEY]: '1' }), t);
    await lock.refresh();
    expect(lock.pinned).toBe(true);
    expect(lock.waiting).toBe(false);
    await lock.turnOff();
    expect(lock.wanted).toBe(false);
    expect(lock.pinned).toBe(true);
  });

  it('a tablet that refuses when the grown-up turns the switch on leaves it off and says so', async () => {
    const store = memoryStore();
    const t = tablet({ answer: 'broken' });
    const lock = new StayLock(store, t);
    await lock.turnOn();
    expect(lock.failed).toBe(true);
    expect(lock.wanted).toBe(false);
    expect(lock.waiting).toBe(false);
    expect(store.data[STAY_KEY]).toBe('0');
    // Trying again on a tablet that now agrees clears the note.
    t.answer = 'yes';
    await lock.turnOn();
    expect(lock.failed).toBe(false);
    expect(lock.pinned).toBe(true);
  });

  it('a refusal at the cover never turns the switch off: the game keeps waiting until a grown-up decides', async () => {
    const store = memoryStore({ [STAY_KEY]: '1' });
    const t = tablet({ answer: 'broken' });
    const lock = new StayLock(store, t);
    const changes = vi.fn();
    lock.onChange(changes);
    await lock.pin();
    expect(lock.failed).toBe(true);
    expect(lock.wanted).toBe(true);
    expect(lock.waiting).toBe(true);
    expect(store.data[STAY_KEY]).toBe('1');
    expect(changes).toHaveBeenCalledTimes(1);
    t.answer = 'yes';
    await lock.pin();
    expect(lock.failed).toBe(false);
    expect(lock.waiting).toBe(false);
  });

  it('a tablet that stops answering holds the game too; only the grown-ups switch lets it go', async () => {
    const dead: ScreenPinner = { state: () => Promise.reject(new Error('gone')), start: () => Promise.reject(new Error('gone')), stop: () => Promise.reject(new Error('gone')) };
    const store = memoryStore({ [STAY_KEY]: '1' });
    const held = new StayLock(store, dead);
    expect(held.waiting).toBe(true);
    await held.refresh();
    expect(held.waiting).toBe(true); // no answer: what was last heard stands
    expect(held.failed).toBe(false);
    await held.pin();
    expect(held.failed).toBe(true);
    expect(held.waiting).toBe(true);
    await held.turnOff();
    expect(held.wanted).toBe(false);
    expect(held.waiting).toBe(false);
    expect(held.failed).toBe(false);
    expect(store.data[STAY_KEY]).toBe('0');
  });

  it('one missed answer while pinned does not cover the game', async () => {
    const t = tablet();
    const lock = new StayLock(memoryStore(), t);
    await lock.turnOn();
    t.state.mockRejectedValueOnce(new Error('busy'));
    await lock.refresh();
    expect(lock.pinned).toBe(true);
    expect(lock.waiting).toBe(false);
  });

  it('the tablet answers its question a moment after it is asked: the next check hears it', async () => {
    const t = tablet({ answer: 'no' }); // start() returns with the question still on screen
    const lock = new StayLock(memoryStore(), t);
    await lock.turnOn();
    expect(lock.waiting).toBe(true);
    t.mode = 'pinned'; // "Got it"
    await lock.refresh();
    expect(lock.waiting).toBe(false);
    expect(lock.wanted).toBe(true);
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
