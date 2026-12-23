import { describe, expect, it, vi } from 'vitest';
import { LADDER_KEY } from '../../src/core/activities/letters/phonemeLadder';
import { BackupMirror, launchAfterRestore, MIRRORED_KEYS, restoreFromMirror, UNSURE_KEY, watched, type MirrorStore, type MirrorTimers } from '../../src/core/backupMirror';
import { ADAPTIVE_STORAGE_KEY } from '../../src/core/learningSession';
import { PIN_KEY } from '../../src/core/pin';
import { Progress, PROGRESS_KEY } from '../../src/core/progress';

function memoryStore(seed: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(seed));
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

/** The tablet's native settings store, as a fake: every call is recorded. */
function fakeMirror(seed: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(seed));
  const sets: [string, string][] = [];
  const removes: string[] = [];
  const store: MirrorStore = {
    get: async (k) => data.get(k) ?? null,
    set: async (k, v) => {
      sets.push([k, v]);
      data.set(k, v);
    },
    remove: async (k) => {
      removes.push(k);
      data.delete(k);
    },
  };
  return { data, sets, removes, store };
}

/** Timers the test fires by hand. */
function fakeTimers() {
  const waiting = new Map<number, () => void>();
  let next = 1;
  const timers: MirrorTimers = {
    set: (fn) => {
      waiting.set(next, fn);
      return next++;
    },
    clear: (id) => void waiting.delete(id as number),
  };
  return {
    timers,
    waiting,
    fire: () => {
      const fns = [...waiting.values()];
      waiting.clear();
      fns.forEach((fn) => fn());
    },
  };
}

const saveOf = (badge: string, done: string[]) => JSON.stringify({ v: 2, children: [{ id: 'c1', badge, done }], current: 'c1' });
const OWN = saveOf('fox', ['letters/find-letter']);
const BACKED_UP = saveOf('owl', ['letters/find-letter', 'letters/letter-pairs', 'numbers/count-tap']);
const LADDER = '{"v":1,"children":{"c1":{"sittings":3,"sounds":{}}}}';
const TRAIL = '{"c1":{"stonesDone":2}}';

describe('the backup copy: what is mirrored', () => {
  it('is the progress and the two records joined to it, and never the grown-up PIN', () => {
    expect([...MIRRORED_KEYS].sort()).toEqual([ADAPTIVE_STORAGE_KEY, LADDER_KEY, PROGRESS_KEY].sort());
    expect(MIRRORED_KEYS).not.toContain(PIN_KEY);
  });
});

describe('at launch: restore from the backup copy', () => {
  it('a device with no progress takes the backup copy, side records too', async () => {
    const local = memoryStore();
    const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP, [LADDER_KEY]: LADDER, [ADAPTIVE_STORAGE_KEY]: TRAIL });
    expect(await restoreFromMirror(local, mirror.store)).toBe('restored');
    expect(local.getItem(PROGRESS_KEY)).toBe(BACKED_UP);
    expect(local.getItem(LADDER_KEY)).toBe(LADDER);
    expect(local.getItem(ADAPTIVE_STORAGE_KEY)).toBe(TRAIL);
    // The game then reads the restored stars.
    expect(new Progress(local).totalStars).toBe(3);
  });

  it('if both exist the device wins: it is the live one', async () => {
    const local = memoryStore({ [PROGRESS_KEY]: OWN });
    const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP, [LADDER_KEY]: LADDER });
    expect(await restoreFromMirror(local, mirror.store)).toBe('kept');
    expect(local.getItem(PROGRESS_KEY)).toBe(OWN);
    // Not even the side records come in: they belong to the backup's children.
    expect(local.getItem(LADDER_KEY)).toBeNull();
  });

  it('a device whose own save is unreadable takes the backup copy', async () => {
    for (const broken of ['not json', '{"v":2,"children":[]}', '{"v":99}', '']) {
      const local = memoryStore({ [PROGRESS_KEY]: broken });
      const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP });
      expect(await restoreFromMirror(local, mirror.store), broken).toBe('restored');
      expect(local.getItem(PROGRESS_KEY)).toBe(BACKED_UP);
    }
  });

  it('nothing in the backup: nothing changes', async () => {
    const local = memoryStore();
    expect(await restoreFromMirror(local, fakeMirror().store)).toBe('nothing');
    expect(local.data.size).toBe(0);
  });

  it('a backup copy the game could not read is never put in', async () => {
    for (const broken of ['not json', '{"v":2,"children":[]}', '{"v":99,"children":[{"id":"c1","badge":"fox"}]}']) {
      const local = memoryStore();
      const mirror = fakeMirror({ [PROGRESS_KEY]: broken, [LADDER_KEY]: LADDER });
      expect(await restoreFromMirror(local, mirror.store), broken).toBe('nothing');
      expect(local.data.size).toBe(0);
    }
  });

  it('side records alone are not restored: they mean nothing without their children', async () => {
    const local = memoryStore();
    expect(await restoreFromMirror(local, fakeMirror({ [LADDER_KEY]: LADDER }).store)).toBe('nothing');
    expect(local.data.size).toBe(0);
  });

  it('a save the game makes while the backup store is slow does not count as the device’s own', async () => {
    const local = memoryStore();
    let answer!: () => void;
    const slow = fakeMirror({ [PROGRESS_KEY]: BACKED_UP });
    const gate = new Promise<void>((resolve) => (answer = resolve));
    const store: MirrorStore = { ...slow.store, get: async (k) => (await gate, slow.store.get(k)) };
    const restoring = restoreFromMirror(local, store);
    // The game started anyway and a fresh start was saved (the guide walked a step).
    local.setItem(PROGRESS_KEY, saveOf('fox', []));
    answer();
    expect(await restoring).toBe('restored');
    expect(local.getItem(PROGRESS_KEY)).toBe(BACKED_UP);
  });
});

describe('after each save: the mirror', () => {
  const started = async (localSeed: Record<string, string> = {}, mirrorSeed: Record<string, string> = {}) => {
    const local = memoryStore(localSeed);
    const mirror = fakeMirror(mirrorSeed);
    const clock = fakeTimers();
    const backup = new BackupMirror(local, mirror.store, clock.timers);
    const result = await backup.start();
    return { local, mirror, clock, backup, result };
  };

  it('a tablet that had progress before the mirror existed gets its first copy soon after launch, with no save needed', async () => {
    const s = await started({ [PROGRESS_KEY]: OWN, [LADDER_KEY]: LADDER });
    expect(s.result).toBe('kept');
    expect(s.mirror.sets).toEqual([]);
    expect(s.clock.waiting.size).toBe(1);
    s.clock.fire();
    await s.backup.flush();
    expect(Object.fromEntries(s.mirror.data)).toEqual({ [PROGRESS_KEY]: OWN, [LADDER_KEY]: LADDER });
  });

  it('a save is written to the backup store after a short wait, not at once', async () => {
    const s = await started();
    await s.backup.flush();
    const progress = new Progress(watched(s.local, () => s.backup.touch()));
    progress.complete('letters', 'find-letter');
    expect(s.mirror.sets).toEqual([]);
    expect(s.clock.waiting.size).toBe(1);
    s.clock.fire();
    await s.backup.flush();
    expect(s.mirror.data.get(PROGRESS_KEY)).toBe(s.local.getItem(PROGRESS_KEY));
    expect(new Progress(memoryStore({ [PROGRESS_KEY]: s.mirror.data.get(PROGRESS_KEY)! })).totalStars).toBe(1);
  });

  it('a burst of saves is one write, of the newest text', async () => {
    const s = await started();
    const progress = new Progress(watched(s.local, () => s.backup.touch()));
    progress.complete('letters', 'find-letter');
    progress.complete('letters', 'letter-pairs');
    progress.complete('numbers', 'count-tap');
    expect(s.clock.waiting.size).toBe(1);
    s.clock.fire();
    await s.backup.flush();
    expect(s.mirror.sets).toHaveLength(1);
    expect(JSON.parse(s.mirror.sets[0][1]).children[0].done).toHaveLength(3);
  });

  it('going to the background writes at once and drops the waiting timer', async () => {
    const s = await started();
    new Progress(watched(s.local, () => s.backup.touch())).complete('letters', 'find-letter');
    await s.backup.flush();
    expect(s.clock.waiting.size).toBe(0);
    expect(s.mirror.data.get(PROGRESS_KEY)).toBe(s.local.getItem(PROGRESS_KEY));
  });

  it('only a save of a mirrored key wakes the mirror', async () => {
    const s = await started({ [PROGRESS_KEY]: OWN });
    await s.backup.flush();
    const store = watched(s.local, () => s.backup.touch());
    store.setItem('kla.muted', '1');
    store.setItem(PIN_KEY, '{"salt":"x","hash":"y"}');
    expect(s.clock.waiting.size).toBe(0);
    store.setItem(LADDER_KEY, LADDER);
    expect(s.clock.waiting.size).toBe(1);
    await s.backup.flush();
    expect([...s.mirror.data.keys()]).toEqual([PROGRESS_KEY, LADDER_KEY]);
  });

  it('a side record saved before there is any progress waits for the progress it belongs to', async () => {
    const s = await started();
    s.local.setItem(LADDER_KEY, LADDER);
    await s.backup.flush();
    expect(s.mirror.data.size).toBe(0);
    s.local.setItem(PROGRESS_KEY, OWN);
    await s.backup.flush();
    expect([...s.mirror.data.keys()]).toEqual([PROGRESS_KEY, LADDER_KEY]);
  });

  it('nothing changed: nothing is written again', async () => {
    const s = await started({ [PROGRESS_KEY]: OWN }, { [PROGRESS_KEY]: OWN });
    await s.backup.flush();
    expect(s.mirror.sets).toEqual([]);
    s.local.setItem(LADDER_KEY, LADDER);
    await s.backup.flush();
    await s.backup.flush();
    expect(s.mirror.sets).toEqual([[LADDER_KEY, LADDER]]);
  });

  it('the device’s own progress replaces an older backup copy once the launch is over', async () => {
    const s = await started({ [PROGRESS_KEY]: OWN }, { [PROGRESS_KEY]: BACKED_UP });
    expect(s.result).toBe('kept');
    await s.backup.flush();
    expect(s.mirror.data.get(PROGRESS_KEY)).toBe(OWN);
  });

  it('a progress the game could not read, or none at all, leaves the whole backup copy as it is', async () => {
    const s = await started({ [PROGRESS_KEY]: OWN, [LADDER_KEY]: LADDER });
    await s.backup.flush();
    s.local.data.delete(LADDER_KEY);
    s.local.setItem(ADAPTIVE_STORAGE_KEY, TRAIL);
    s.local.setItem(PROGRESS_KEY, 'not json');
    await s.backup.flush();
    s.local.data.delete(PROGRESS_KEY);
    await s.backup.flush();
    expect(Object.fromEntries(s.mirror.data)).toEqual({ [PROGRESS_KEY]: OWN, [LADDER_KEY]: LADDER });
    expect(s.mirror.removes).toEqual([]);
  });

  it('a side record the device no longer has is taken out of the backup, so it can’t come back on another child', async () => {
    // A brought-back copy replaced the progress and came without a reading path (src/core/progressCopy.ts).
    const s = await started({ [PROGRESS_KEY]: OWN, [LADDER_KEY]: LADDER, [ADAPTIVE_STORAGE_KEY]: TRAIL });
    await s.backup.flush();
    s.local.setItem(PROGRESS_KEY, BACKED_UP);
    s.local.data.delete(LADDER_KEY);
    await s.backup.flush();
    expect(Object.fromEntries(s.mirror.data)).toEqual({ [PROGRESS_KEY]: BACKED_UP, [ADAPTIVE_STORAGE_KEY]: TRAIL });
    expect(s.mirror.removes).toEqual([LADDER_KEY]);
    // Asked once, not at every save; and a record that comes back is written again.
    await s.backup.flush();
    expect(s.mirror.removes).toEqual([LADDER_KEY]);
    s.local.setItem(LADDER_KEY, LADDER);
    await s.backup.flush();
    expect(s.mirror.data.get(LADDER_KEY)).toBe(LADDER);
  });

  it('a side record left in the backup from before this launch goes too', async () => {
    const s = await started({ [PROGRESS_KEY]: OWN }, { [PROGRESS_KEY]: BACKED_UP, [LADDER_KEY]: LADDER });
    expect(s.result).toBe('kept');
    await s.backup.flush();
    expect(Object.fromEntries(s.mirror.data)).toEqual({ [PROGRESS_KEY]: OWN });
    expect(s.mirror.removes).toEqual([LADDER_KEY]);
  });

  it('a device with no side records asks the backup to remove nothing it is known not to hold', async () => {
    const s = await started({ [PROGRESS_KEY]: OWN });
    await s.backup.flush();
    expect(s.mirror.removes).toEqual([]);
  });

  it('nothing is written before the launch restore has finished', async () => {
    const local = memoryStore();
    const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP });
    let answer!: () => void;
    const gate = new Promise<void>((resolve) => (answer = resolve));
    const slow: MirrorStore = { ...mirror.store, get: async (k) => (await gate, mirror.store.get(k)) };
    const clock = fakeTimers();
    const backup = new BackupMirror(local, slow, clock.timers);
    const starting = backup.start();
    // The backup store is slow: the game started, saved a fresh start, and the app went to the background.
    local.setItem(PROGRESS_KEY, saveOf('fox', []));
    backup.touch();
    await backup.flush();
    expect(mirror.sets).toEqual([]);
    expect(clock.waiting.size).toBe(0);
    answer();
    expect(await starting).toBe('restored');
    expect(local.getItem(PROGRESS_KEY)).toBe(BACKED_UP);
    // The save asked for earlier gets its turn now; the backup already holds this text, so nothing is written.
    expect(clock.waiting.size).toBe(1);
    await backup.flush();
    expect(mirror.sets).toEqual([]);
    expect(mirror.data.get(PROGRESS_KEY)).toBe(BACKED_UP);
  });

  it('a backup store that cannot be read: a device with no progress writes nothing this launch', async () => {
    const local = memoryStore();
    const sets: string[] = [];
    const broken: MirrorStore = { get: async () => Promise.reject(new Error('bridge down')), set: async (k) => void sets.push(k), remove: async (k) => void sets.push(k) };
    const backup = new BackupMirror(local, broken, fakeTimers().timers);
    expect(await backup.start()).toBe('nothing');
    new Progress(watched(local, () => backup.touch())).complete('letters', 'find-letter');
    await backup.flush();
    expect(sets).toEqual([]);
  });

  it('a backup store that cannot be read: a device with its own progress still mirrors it', async () => {
    const local = memoryStore({ [PROGRESS_KEY]: OWN });
    const sets: string[] = [];
    const removes: string[] = [];
    const broken: MirrorStore = { get: async () => Promise.reject(new Error('bridge down')), set: async (k) => void sets.push(k), remove: async (k) => void removes.push(k) };
    const backup = new BackupMirror(local, broken, fakeTimers().timers);
    expect(await backup.start()).toBe('nothing');
    await backup.flush();
    expect(sets).toEqual([PROGRESS_KEY]);
    // What the backup holds is unknown, so the side records this device does not have are taken out.
    expect(removes).toEqual([LADDER_KEY, ADAPTIVE_STORAGE_KEY]);
  });

  it('a write that fails is tried again at the next save, and play is never told', async () => {
    const local = memoryStore({ [PROGRESS_KEY]: OWN });
    let fail = true;
    const data = new Map<string, string>();
    const flaky: MirrorStore = {
      get: async () => null,
      set: async (k, v) => {
        if (fail) throw new Error('disk busy');
        data.set(k, v);
      },
      remove: async () => undefined,
    };
    const backup = new BackupMirror(local, flaky, fakeTimers().timers);
    await backup.start();
    await expect(backup.flush()).resolves.toBeUndefined();
    expect(data.size).toBe(0);
    fail = false;
    await backup.flush();
    expect(data.get(PROGRESS_KEY)).toBe(OWN);
  });

  it('a device store that throws on read does not stop the mirror or the game', async () => {
    const mirror = fakeMirror();
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => undefined,
    };
    const backup = new BackupMirror(blocked, mirror.store, fakeTimers().timers);
    await expect(backup.start()).resolves.toBe('nothing');
    await expect(backup.flush()).resolves.toBeUndefined();
    expect(mirror.sets).toEqual([]);
  });
});

describe('the launch waits for the restore, but not for long', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('starts the game once the restore has answered', async () => {
    const clock = fakeTimers();
    const launch = vi.fn();
    const reload = vi.fn();
    launchAfterRestore({ start: async () => 'restored' }, launch, reload, clock.timers);
    expect(launch).not.toHaveBeenCalled();
    await settle();
    expect(launch).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    expect(clock.waiting.size).toBe(0);
  });

  it('a slow backup store: the game starts anyway, and reloads only if a copy then comes back', async () => {
    for (const [result, reloads] of [['restored', 1], ['kept', 0], ['nothing', 0]] as const) {
      const clock = fakeTimers();
      const launch = vi.fn();
      const reload = vi.fn();
      let answer!: (r: typeof result) => void;
      launchAfterRestore({ start: () => new Promise((resolve) => (answer = resolve)) }, launch, reload, clock.timers);
      clock.fire();
      expect(launch).toHaveBeenCalledTimes(1);
      answer(result);
      await settle();
      expect(launch).toHaveBeenCalledTimes(1);
      expect(reload).toHaveBeenCalledTimes(reloads);
    }
  });
});

/** A device store that can also forget a key, as localStorage can. */
function deviceStore(seed: Record<string, string> = {}) {
  const store = memoryStore(seed);
  return { ...store, removeItem: (k: string) => void store.data.delete(k) };
}

/** A backup store that cannot be read; writes are recorded. */
function brokenMirror() {
  const writes: string[] = [];
  const store: MirrorStore = { get: async () => Promise.reject(new Error('bridge down')), set: async (k) => void writes.push(k), remove: async (k) => void writes.push(k) };
  return { writes, store };
}

const starsIn = (raw: string | null): number => (JSON.parse(raw ?? '{"children":[]}') as { children: { done: string[] }[] }).children.reduce((n, c) => n + c.done.length, 0);

describe('a fresh start made while the backup could not be read never replaces the backup copy', () => {
  /** Launch one: no progress on the device, the backup store is down, and the child earns a star anyway. */
  async function unsureDevice() {
    const local = deviceStore();
    const first = new BackupMirror(local, brokenMirror().store, fakeTimers().timers);
    expect(await first.start()).toBe('nothing');
    new Progress(watched(local, () => first.touch())).complete('letters', 'find-letter');
    await first.flush();
    return local;
  }

  it('the device remembers that its progress is unsure', async () => {
    const local = await unsureDevice();
    expect(starsIn(local.getItem(PROGRESS_KEY))).toBe(1);
    expect(local.getItem(UNSURE_KEY)).toBe('1');
  });

  it('the next launch that can read the backup brings it back over the unsure start, and leaves the backup as it was', async () => {
    const local = await unsureDevice();
    const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP, [LADDER_KEY]: LADDER });
    const second = new BackupMirror(local, mirror.store, fakeTimers().timers);
    expect(await second.start()).toBe('restored');
    expect(local.getItem(PROGRESS_KEY)).toBe(BACKED_UP);
    expect(local.getItem(LADDER_KEY)).toBe(LADDER);
    expect(local.getItem(UNSURE_KEY)).toBeNull();
    await second.flush();
    expect(mirror.sets).toEqual([]);
    expect(mirror.removes).toEqual([]);
    expect(mirror.data.get(PROGRESS_KEY)).toBe(BACKED_UP);
  });

  it('a side record of the unsure start does not stay under the restored child’s id', async () => {
    const local = await unsureDevice();
    local.setItem(LADDER_KEY, LADDER);
    local.setItem(ADAPTIVE_STORAGE_KEY, TRAIL);
    const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP, [ADAPTIVE_STORAGE_KEY]: '{"c1":{"stonesDone":9}}' });
    expect(await new BackupMirror(local, mirror.store, fakeTimers().timers).start()).toBe('restored');
    expect(local.getItem(LADDER_KEY)).toBeNull();
    expect(local.getItem(ADAPTIVE_STORAGE_KEY)).toBe('{"c1":{"stonesDone":9}}');
  });

  it('the backup is still down at the next launch: still unsure, still nothing written', async () => {
    const local = await unsureDevice();
    const broken = brokenMirror();
    const second = new BackupMirror(local, broken.store, fakeTimers().timers);
    expect(await second.start()).toBe('nothing');
    new Progress(watched(local, () => second.touch())).complete('numbers', 'count-tap');
    await second.flush();
    expect(broken.writes).toEqual([]);
    expect(local.getItem(UNSURE_KEY)).toBe('1');
    expect(starsIn(local.getItem(PROGRESS_KEY))).toBe(2);
  });

  it('the backup turns out to hold nothing: the unsure start is the device’s own from then on', async () => {
    const local = await unsureDevice();
    const own = local.getItem(PROGRESS_KEY);
    const mirror = fakeMirror();
    const second = new BackupMirror(local, mirror.store, fakeTimers().timers);
    expect(await second.start()).toBe('kept');
    expect(local.getItem(UNSURE_KEY)).toBeNull();
    await second.flush();
    expect(mirror.data.get(PROGRESS_KEY)).toBe(own);
  });

  it('an unsure start that has grown past the backup copy is kept: the one with more stars stays', async () => {
    const local = await unsureDevice();
    const more = saveOf('fox', ['a/1', 'a/2', 'a/3', 'a/4']);
    local.setItem(PROGRESS_KEY, more);
    const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP });
    const second = new BackupMirror(local, mirror.store, fakeTimers().timers);
    expect(await second.start()).toBe('kept');
    expect(local.getItem(PROGRESS_KEY)).toBe(more);
    await second.flush();
    expect(mirror.data.get(PROGRESS_KEY)).toBe(more);
  });

  it('a tie goes to the backup copy', async () => {
    const local = await unsureDevice();
    local.setItem(PROGRESS_KEY, saveOf('fox', ['a/1', 'a/2', 'a/3']));
    const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP });
    expect(await new BackupMirror(local, mirror.store, fakeTimers().timers).start()).toBe('restored');
    expect(local.getItem(PROGRESS_KEY)).toBe(BACKED_UP);
  });

  it('a device that is sure of its own progress is never replaced, however small', async () => {
    const local = deviceStore({ [PROGRESS_KEY]: OWN });
    const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP });
    expect(await new BackupMirror(local, mirror.store, fakeTimers().timers).start()).toBe('kept');
    expect(local.getItem(PROGRESS_KEY)).toBe(OWN);
  });
});

describe('a backup store slower than the launch waits', () => {
  /** A device with no progress, a backup copy that has not answered yet, and the game started by the timer. */
  function slowLaunch(held: Record<string, string>) {
    const local = deviceStore();
    const answers: (() => void)[] = [];
    const data = new Map(Object.entries(held));
    const writes: string[] = [];
    const slow: MirrorStore = {
      get: (k) => new Promise((resolve) => answers.push(() => resolve(data.get(k) ?? null))),
      set: async (k, v) => {
        writes.push(k);
        data.set(k, v);
      },
      remove: async (k) => {
        writes.push(k);
        data.delete(k);
      },
    };
    const clock = fakeTimers();
    const backup = new BackupMirror(local, slow, clock.timers);
    const launch = vi.fn();
    const reload = vi.fn();
    launchAfterRestore(backup, launch, reload, clock.timers);
    clock.fire();
    const game = watched(local, () => backup.touch(), () => backup.frozen);
    /** Let the backup store answer every read it has been asked, and the launch settle. */
    const answer = async () => {
      for (let i = 0; i < 12; i++) {
        answers.splice(0).forEach((go) => go());
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    };
    return { local, data, writes, backup, launch, reload, game, answer };
  }

  it('the game that started without an answer is unsure, so closing it now cannot cost the backup copy', async () => {
    const t = slowLaunch({ [PROGRESS_KEY]: BACKED_UP });
    expect(t.launch).toHaveBeenCalledTimes(1);
    new Progress(t.game).complete('letters', 'find-letter');
    expect(t.local.getItem(UNSURE_KEY)).toBe('1');
    expect(t.writes).toEqual([]);
    // The app is closed here. The next launch reads the backup and brings it back.
    const mirror = fakeMirror({ [PROGRESS_KEY]: BACKED_UP });
    expect(await new BackupMirror(t.local, mirror.store, fakeTimers().timers).start()).toBe('restored');
    expect(t.local.getItem(PROGRESS_KEY)).toBe(BACKED_UP);
    expect(mirror.sets).toEqual([]);
  });

  it('the copy comes back late: the page starts again, and the running game can no longer save over it', async () => {
    const t = slowLaunch({ [PROGRESS_KEY]: BACKED_UP, [LADDER_KEY]: LADDER });
    const fresh = new Progress(t.game);
    fresh.complete('letters', 'find-letter');
    await t.answer();
    expect(t.reload).toHaveBeenCalledTimes(1);
    expect(t.local.getItem(PROGRESS_KEY)).toBe(BACKED_UP);
    expect(t.local.getItem(UNSURE_KEY)).toBeNull();
    // A tap that lands before the page has gone: the fresh game saves, and the save is dropped.
    fresh.complete('numbers', 'count-tap');
    t.game.setItem(LADDER_KEY, '{"v":1,"children":{}}');
    expect(t.local.getItem(PROGRESS_KEY)).toBe(BACKED_UP);
    expect(t.local.getItem(LADDER_KEY)).toBe(LADDER);
    await t.backup.flush();
    expect(t.writes).toEqual([]);
    expect(t.data.get(PROGRESS_KEY)).toBe(BACKED_UP);
    // A key that is not mirrored still saves.
    t.game.setItem(PIN_KEY, 'x');
    expect(t.local.getItem(PIN_KEY)).toBe('x');
  });

  it('the backup answers late and holds nothing: the game goes on, sure of its own progress', async () => {
    const t = slowLaunch({});
    new Progress(t.game).complete('letters', 'find-letter');
    const own = t.local.getItem(PROGRESS_KEY);
    await t.answer();
    expect(t.reload).not.toHaveBeenCalled();
    expect(t.launch).toHaveBeenCalledTimes(1);
    expect(t.local.getItem(UNSURE_KEY)).toBeNull();
    await t.backup.flush();
    expect(t.data.get(PROGRESS_KEY)).toBe(own);
  });

  it('a device with its own progress is not made unsure by a slow backup store', async () => {
    const local = deviceStore({ [PROGRESS_KEY]: OWN });
    const never: MirrorStore = { get: () => new Promise(() => undefined), set: async () => undefined, remove: async () => undefined };
    const clock = fakeTimers();
    const launch = vi.fn();
    launchAfterRestore(new BackupMirror(local, never, clock.timers), launch, vi.fn(), clock.timers);
    clock.fire();
    expect(launch).toHaveBeenCalledTimes(1);
    expect(local.getItem(UNSURE_KEY)).toBeNull();
  });
});

describe('a grown-up’s Undo back to no progress', () => {
  it('takes the backup copy out too, so the undone copy does not come back at the next launch', async () => {
    const local = deviceStore();
    const mirror = fakeMirror();
    const backup = new BackupMirror(local, mirror.store, fakeTimers().timers);
    expect(await backup.start()).toBe('nothing');
    // A copy is brought back on a tablet that had saved nothing, and mirrored.
    local.setItem(PROGRESS_KEY, BACKED_UP);
    local.setItem(LADDER_KEY, LADDER);
    await backup.flush();
    expect(mirror.data.get(PROGRESS_KEY)).toBe(BACKED_UP);
    // Undo: the device is back to nothing.
    local.removeItem(PROGRESS_KEY);
    local.removeItem(LADDER_KEY);
    await backup.forget();
    expect(mirror.data.size).toBe(0);
    expect(await new BackupMirror(local, mirror.store, fakeTimers().timers).start()).toBe('nothing');
    expect(local.getItem(PROGRESS_KEY)).toBeNull();
  });

  it('does nothing while the device has progress the game can read', async () => {
    const local = deviceStore({ [PROGRESS_KEY]: OWN });
    const mirror = fakeMirror({ [PROGRESS_KEY]: OWN });
    const backup = new BackupMirror(local, mirror.store, fakeTimers().timers);
    await backup.start();
    await backup.forget();
    expect(mirror.removes).toEqual([]);
    expect(mirror.data.get(PROGRESS_KEY)).toBe(OWN);
  });

  it('never takes out a backup copy it could not read this launch', async () => {
    const local = deviceStore();
    const broken = brokenMirror();
    const backup = new BackupMirror(local, broken.store, fakeTimers().timers);
    await backup.start();
    await backup.forget();
    expect(broken.writes).toEqual([]);
  });
});
