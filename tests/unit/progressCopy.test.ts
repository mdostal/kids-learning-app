import { describe, expect, it } from 'vitest';
import { LADDER_KEY } from '../../src/core/activities/letters/phonemeLadder';
import { ADAPTIVE_STORAGE_KEY } from '../../src/core/learningSession';
import { PIN_KEY, PinStore } from '../../src/core/pin';

/** A grown-up PIN as the device keeps it: a salt and a hash, never the digits (src/core/pin.ts). */
const PIN_RECORD = JSON.stringify({ salt: 'ab'.repeat(16), hash: 'cd'.repeat(32) });
import { parseProgress, Progress, PROGRESS_KEY, PROGRESS_VERSION, readProgress } from '../../src/core/progress';
import {
  applyCopy,
  checkCopy,
  COPY_APP,
  COPY_KEYS,
  COPY_KIND,
  COPY_MAX_BYTES,
  COPY_VERSION,
  copyFileName,
  copyText,
  holdsWords,
  makeCopy,
  REFUSAL_WORDS,
  savedWords,
  summarize,
  undoCopy,
  type CopyRefusal,
} from '../../src/core/progressCopy';

function memoryStore(seed: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(seed));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const NOW = new Date(2026, 11, 23, 9, 30);

/** A device with two children who have played, a reading path, a learning trail, and a grown-up PIN. */
function played() {
  const store = memoryStore();
  const progress = new Progress(store);
  progress.updateChild('c1', { name: 'Mia' });
  progress.complete('letters', 'find-letter');
  progress.complete('letters', 'letter-pairs');
  const owl = progress.addChild('owl')!;
  progress.selectChild(owl);
  progress.complete('numbers', 'count-to-five');
  store.setItem(LADDER_KEY, JSON.stringify({ v: 1, children: { c1: { sittings: 3, sounds: {}, path: { 'u1-s': 2 } } } }));
  store.setItem(ADAPTIVE_STORAGE_KEY, JSON.stringify({ c1: { stonesDone: 2 } }));
  store.setItem(PIN_KEY, PIN_RECORD);
  return { store, progress };
}

const refusal = (text: string): CopyRefusal | 'ok' => {
  const c = checkCopy(text);
  return c.ok ? 'ok' : c.reason;
};

describe('the copy file', () => {
  it('is named for the app, what it is, and the day', () => {
    expect(copyFileName(NOW)).toBe('ramble-hollow-progress-2026-12-23.json');
    expect(copyFileName(new Date(2027, 0, 5))).toBe('ramble-hollow-progress-2027-01-05.json');
  });

  it('holds the app, the kind, a version, when it was saved, and the progress as an object', () => {
    const { store } = played();
    const copy = JSON.parse(copyText(makeCopy(store, NOW)));
    expect(copy.app).toBe('ramble-hollow');
    expect(copy.kind).toBe('progress');
    expect(copy.version).toBe(COPY_VERSION);
    expect(copy.savedAt).toBe(NOW.toISOString());
    expect(copy.progress).toEqual(JSON.parse(JSON.stringify(parseProgress(store.getItem(PROGRESS_KEY)))));
    expect(copy.progress.v).toBe(PROGRESS_VERSION);
    expect(copy.progress.children.map((c: { done: string[] }) => c.done.length)).toEqual([2, 1]);
  });

  it('carries the reading path and the learning trail, which are joined to the children by id', () => {
    const { store } = played();
    const copy = makeCopy(store, NOW);
    expect(copy.phonics).toEqual(JSON.parse(store.getItem(LADDER_KEY)!));
    expect(copy.learning).toEqual(JSON.parse(store.getItem(ADAPTIVE_STORAGE_KEY)!));
  });

  it('never holds the grown-up PIN, or anything but the three records', () => {
    const { store } = played();
    store.setItem('kla.muted', '1');
    store.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'world', worldId: 'letters' }));
    const text = copyText(makeCopy(store, NOW));
    // The device does have a PIN, and it is a real one the gate accepts as set.
    expect(new PinStore(store).hasPin).toBe(true);
    expect(text).not.toContain('ab'.repeat(16));
    expect(text).not.toContain('cd'.repeat(32));
    expect(text).not.toContain(PIN_KEY);
    expect(text).not.toMatch(/"(pin|salt|hash)"/i);
    expect(text).not.toContain('areaLock');
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['app', 'kind', 'learning', 'phonics', 'progress', 'savedAt', 'version']);
    expect(COPY_KEYS).not.toContain(PIN_KEY);
  });

  it('a device that has saved nothing yet gives a copy of a fresh start', () => {
    const copy = makeCopy(memoryStore(), NOW);
    expect(copy.progress.children).toHaveLength(1);
    expect(copy.phonics).toBeUndefined();
    expect(copy.learning).toBeUndefined();
    expect(checkCopy(copyText(copy)).ok).toBe(true);
  });

  it('a copy made here is read back whole', () => {
    const { store } = played();
    const made = makeCopy(store, NOW);
    const checked = checkCopy(copyText(made));
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.copy).toEqual(made);
    expect(checked.summary.children).toEqual([
      { name: 'Mia', stars: 2 },
      { name: 'Owl', stars: 1 },
    ]);
    expect(checked.summary.stars).toBe(3);
    expect(checked.summary.savedAt?.getTime()).toBe(NOW.getTime());
  });
});

describe('what a grown-up is shown before replacing', () => {
  it('says how many children and stars, and each child when there are several', () => {
    const { store, progress } = played();
    expect(holdsWords(summarize(progress.snapshot()))).toBe('2 children and 3 stars (Mia 2, Owl 1)');
    expect(holdsWords(summarize(parseProgress(null)))).toBe('1 child and 0 stars');
    progress.removeChild('c1');
    expect(holdsWords(summarize(parseProgress(store.getItem(PROGRESS_KEY))))).toBe('1 child and 1 star');
  });

  it('says the day the copy was saved, or nothing when the file does not say', () => {
    expect(savedWords(summarize(parseProgress(null), NOW))).toBe('23 December 2026');
    expect(savedWords(summarize(parseProgress(null), null))).toBe('');
  });
});

describe('bringing a copy back: what is refused', () => {
  const good = () => JSON.parse(copyText(makeCopy(played().store, NOW)));
  const text = (change: (copy: Record<string, unknown>) => void): string => {
    const copy = good();
    change(copy);
    return JSON.stringify(copy);
  };

  it('an empty file', () => {
    expect(refusal('')).toBe('empty');
    expect(refusal('  \n ')).toBe('empty');
  });

  it('a huge file, without reading into it', () => {
    expect(refusal('x'.repeat(COPY_MAX_BYTES + 1))).toBe('too-big');
    // A real copy padded past the limit is refused all the same.
    expect(refusal(JSON.stringify(good()) + ' '.repeat(COPY_MAX_BYTES))).toBe('too-big');
  });

  it('junk that is not JSON', () => {
    expect(refusal('hello')).toBe('not-json');
    expect(refusal('{"app":"ramble-hollow",')).toBe('not-json');
    expect(refusal('\u0000\u0001\u0002PNG')).toBe('not-json');
  });

  it('JSON that is not a Ramble Hollow file', () => {
    expect(refusal('null')).toBe('not-ours');
    expect(refusal('[]')).toBe('not-ours');
    expect(refusal('"ramble-hollow"')).toBe('not-ours');
    expect(refusal('{}')).toBe('not-ours');
    expect(refusal(text((c) => (c.app = 'some-other-game')))).toBe('not-ours');
    expect(refusal(text((c) => delete c.app))).toBe('not-ours');
    // The bare saved progress, without the copy around it, is not a copy either.
    expect(refusal(JSON.stringify(good().progress))).toBe('not-ours');
  });

  it('a Ramble Hollow file of another kind', () => {
    expect(refusal(text((c) => (c.kind = 'pictures')))).toBe('wrong-kind');
    expect(refusal(text((c) => delete c.kind))).toBe('wrong-kind');
  });

  it('a copy from a newer version of the game', () => {
    expect(refusal(text((c) => (c.version = COPY_VERSION + 1)))).toBe('newer');
    expect(refusal(text((c) => ((c.progress as { v: number }).v = PROGRESS_VERSION + 1)))).toBe('newer');
    expect(REFUSAL_WORDS.newer).toContain('Update the game');
  });

  it('a copy with no version this build knows', () => {
    for (const version of [0, -1, 1.5, '1', null, undefined]) {
      expect(refusal(text((c) => (c.version = version)))).toBe('not-ours');
    }
  });

  it('a progress that parseProgress would turn into a fresh start', () => {
    for (const progress of [undefined, null, 'x', 7, [], {}, { v: PROGRESS_VERSION }, { v: PROGRESS_VERSION, children: [] }, { v: PROGRESS_VERSION, children: 'c1' }, { v: PROGRESS_VERSION, children: [{ id: 'nobody' }], current: 'c1' }, { v: 1, done: ['letters/find-letter'] }]) {
      const t = text((c) => (c.progress = progress));
      expect(refusal(t), JSON.stringify(progress)).toBe('no-progress');
    }
    // The same values as the game's own save would load as a fresh start, never as an error.
    expect(parseProgress('{"v":2,"children":[]}').children).toHaveLength(1);
    expect(readProgress('{"v":2,"children":[]}')).toBeNull();
  });

  it('a progress that would lose a child on the way in', () => {
    const twoFoxes = text((c) => {
      const p = c.progress as { children: { id: string; badge: string }[] };
      p.children[1].badge = p.children[0].badge;
    });
    expect(refusal(twoFoxes)).toBe('no-progress');
    const oneBroken = text((c) => {
      const p = c.progress as { children: unknown[] };
      p.children[1] = { id: 'c2' };
    });
    expect(refusal(oneBroken)).toBe('no-progress');
    const fiveChildren = text((c) => {
      const p = c.progress as { children: { id: string; badge: string }[] };
      p.children = ['fox', 'owl', 'bear', 'bunny', 'cat'].map((badge, i) => ({ id: `c${i + 1}`, badge }));
    });
    expect(refusal(fiveChildren)).toBe('no-progress');
  });

  it('every refusal has plain words that say nothing was changed', () => {
    for (const words of Object.values(REFUSAL_WORDS)) {
      expect(words).toMatch(/Nothing was changed\.$/);
      expect(words).not.toContain('!');
    }
  });

  it('a side record of the wrong shape is left out, not trusted and not a refusal', () => {
    const checked = checkCopy(text((c) => {
      c.phonics = 'x';
      c.learning = [1, 2];
    }));
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.copy.phonics).toBeUndefined();
    expect(checked.copy.learning).toBeUndefined();
  });

  it('keeps only what the game itself would keep from the progress', () => {
    const checked = checkCopy(text((c) => {
      const p = c.progress as { children: Record<string, unknown>[]; extra?: unknown };
      p.extra = { pin: '4821' };
      p.children[0].pin = '4821';
      p.children[0].done = ['letters/find-letter', 'NOT A KEY', 5];
      p.children[0].surprise = '<script>';
    }));
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.copy.progress.children[0].done).toEqual(['letters/find-letter']);
    expect(JSON.stringify(checked.copy)).not.toContain('4821');
    expect(JSON.stringify(checked.copy)).not.toContain('script');
  });

  it('a file with no readable date still comes in, without a day', () => {
    const checked = checkCopy(text((c) => (c.savedAt = 'last Tuesday')));
    expect(checked.ok && checked.summary.savedAt).toBeNull();
  });

  it('the file a device writes carries the format the docs name (docs/dev.md)', () => {
    const file = JSON.parse(copyText(makeCopy(played().store, NOW))) as Record<string, unknown>;
    expect([file.app, file.kind, file.version]).toEqual(['ramble-hollow', 'progress', 1]);
    expect([COPY_APP, COPY_KIND, COPY_VERSION]).toEqual([file.app, file.kind, file.version]);
    expect(Object.keys(file).sort()).toEqual(['app', 'kind', 'learning', 'phonics', 'progress', 'savedAt', 'version']);
  });
});

describe('bringing a copy back, and undo', () => {
  it('replaces the progress and its side records, and the game reads the new stars', () => {
    const from = played();
    const copy = checkCopy(copyText(makeCopy(from.store, NOW)));
    if (!copy.ok) throw new Error('the copy should be good');

    const here = memoryStore();
    const progress = new Progress(here);
    progress.complete('woods', 'leaf-match');
    here.setItem(LADDER_KEY, JSON.stringify({ v: 1, children: { c1: { sittings: 9, sounds: {} } } }));
    here.setItem(PIN_KEY, PIN_RECORD);

    applyCopy(here, copy.copy);
    progress.reload();
    expect(progress.children.map((c) => [c.name, c.done.length])).toEqual([
      ['Mia', 2],
      [undefined, 1],
    ]);
    expect(progress.childId).toBe('c2');
    expect(here.getItem(LADDER_KEY)).toBe(from.store.getItem(LADDER_KEY));
    expect(here.getItem(ADAPTIVE_STORAGE_KEY)).toBe(from.store.getItem(ADAPTIVE_STORAGE_KEY));
    // The grown-up PIN of this device is not touched by a copy from another one.
    expect(here.getItem(PIN_KEY)).toBe(PIN_RECORD);
  });

  it('a side record the copy does not have is removed, so it cannot stick to another child', () => {
    const here = memoryStore();
    new Progress(here).complete('woods', 'leaf-match');
    here.setItem(LADDER_KEY, JSON.stringify({ v: 1, children: { c1: { sittings: 9, sounds: {} } } }));
    here.setItem(ADAPTIVE_STORAGE_KEY, JSON.stringify({ c1: { stonesDone: 4 } }));
    const copy = checkCopy(copyText(makeCopy(memoryStore(), NOW)));
    if (!copy.ok) throw new Error('the copy should be good');
    applyCopy(here, copy.copy);
    expect(here.getItem(LADDER_KEY)).toBeNull();
    expect(here.getItem(ADAPTIVE_STORAGE_KEY)).toBeNull();
  });

  it('undo puts back exactly what was there, key by key', () => {
    const from = played();
    const copy = checkCopy(copyText(makeCopy(from.store, NOW)));
    if (!copy.ok) throw new Error('the copy should be good');

    const here = memoryStore();
    const progress = new Progress(here);
    progress.complete('woods', 'leaf-match');
    here.setItem(LADDER_KEY, '{"v":1,"children":{"c1":{"sittings":9,"sounds":{}}}}');
    const before = new Map(here.data);

    const replaced = applyCopy(here, copy.copy);
    expect(new Map(here.data)).not.toEqual(before);
    undoCopy(here, replaced);
    expect(new Map(here.data)).toEqual(before);
    progress.reload();
    expect(progress.totalStars).toBe(1);
    // The learning trail was not on this device before, and is gone again.
    expect(here.getItem(ADAPTIVE_STORAGE_KEY)).toBeNull();
  });

  it('undo on a device that had saved nothing leaves it with nothing saved', () => {
    const copy = checkCopy(copyText(makeCopy(played().store, NOW)));
    if (!copy.ok) throw new Error('the copy should be good');
    const here = memoryStore();
    const replaced = applyCopy(here, copy.copy);
    expect(here.data.size).toBe(3);
    undoCopy(here, replaced);
    expect(here.data.size).toBe(0);
  });

  it('a store that refuses the write is left as it was', () => {
    const copy = checkCopy(copyText(makeCopy(played().store, NOW)));
    if (!copy.ok) throw new Error('the copy should be good');
    const here = memoryStore({ [PROGRESS_KEY]: '{"v":2,"children":[{"id":"c1","badge":"cat","done":["woods/leaf-match"]}],"current":"c1"}' });
    const before = new Map(here.data);
    const full = {
      ...here,
      setItem: (k: string, v: string) => {
        if (k === LADDER_KEY) throw new Error('QuotaExceededError');
        here.setItem(k, v);
      },
    };
    expect(() => applyCopy(full, copy.copy)).toThrow();
    expect(new Map(here.data)).toEqual(before);
  });

  it('a store that fills up half-way is left as it was, even when the old progress only just fitted', () => {
    // A store with room for 1,500 characters, as a browser's has for about 5 million.
    const here = memoryStore();
    const used = (): number => [...here.data.values()].reduce((n, v) => n + v.length, 0);
    const small = {
      ...here,
      setItem: (k: string, v: string) => {
        if (used() - (here.data.get(k)?.length ?? 0) + v.length > 1500) throw new Error('QuotaExceededError');
        here.setItem(k, v);
      },
    };
    const many = Array.from({ length: 60 }, (_, i) => `letters/game-${i}`);
    small.setItem(PROGRESS_KEY, JSON.stringify({ v: PROGRESS_VERSION, children: [{ id: 'c1', badge: 'cat', done: many }], current: 'c1' }));
    expect(used()).toBeGreaterThan(900);
    const before = new Map(here.data);
    // The copy: a small progress and two side records that do not both fit.
    const file = { app: COPY_APP, kind: COPY_KIND, version: COPY_VERSION, savedAt: NOW.toISOString(), progress: { v: PROGRESS_VERSION, children: [{ id: 'c1', badge: 'fox', done: [] }], current: 'c1' }, phonics: { pad: 'p'.repeat(800) }, learning: { pad: 'l'.repeat(800) } };
    const copy = checkCopy(JSON.stringify(file));
    if (!copy.ok) throw new Error('the copy should be good');
    expect(() => applyCopy(small, copy.copy)).toThrow();
    expect(new Map(here.data)).toEqual(before);
  });
});
