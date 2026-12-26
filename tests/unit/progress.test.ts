import { describe, expect, it, vi } from 'vitest';
import { cleanName, dayOf, freshProgress, newChild, parseProgress, Progress, PROGRESS_KEY, type ProgressData } from '../../src/core/progress';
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
const first = (store: ReturnType<typeof memoryStore>) => saved(store).children[0];

describe('Progress: save and load on the device', () => {
  it('starts fresh: one child, Easy mode, no stars', () => {
    const p = new Progress(memoryStore());
    expect(p.mode).toBe('easy');
    expect(p.totalStars).toBe(0);
    expect(p.snapshot()).toEqual(freshProgress());
    expect(p.snapshot()).toEqual({
      v: 2,
      children: [{ id: 'c1', badge: 'fox', band: 'a', style: 'print', mode: 'easy', hand: 'right', calm: false, tempo: 'normal', breaths: 5, done: [], skills: {}, finds: [], treasures: [], metFriends: [], heardGames: [] }],
      current: 'c1',
    });
  });

  it('finishing an activity saves a star right away, once', () => {
    const store = memoryStore();
    const p = new Progress(store);
    expect(p.complete('stub', 'star-1')).toBe(true);
    expect(p.complete('stub', 'star-1')).toBe(false);
    expect(p.isDone('stub', 'star-1')).toBe(true);
    expect(first(store).done).toEqual(['stub/star-1']);
  });

  it('a new session (app reopened) loads what was saved', () => {
    const store = memoryStore();
    const one = new Progress(store);
    one.complete('stub', 'star-1');
    one.complete('stub', 'star-3');
    one.complete('other', 'a');
    one.setMode('hard');

    const again = new Progress(store);
    expect(again.mode).toBe('hard');
    expect(again.totalStars).toBe(3);
    expect(again.starsIn('stub')).toBe(2);
    expect(again.starsIn('other')).toBe(1);
    expect(again.starsIn('st')).toBe(0); // world ids match whole, not by prefix
    expect(again.isDone('stub', 'star-2')).toBe(false);
  });

  it('an A/B/C save from before bands D/E existed loads unchanged', () => {
    // The shape `kla.progress` had when only A, B and C existed: same version, same fields.
    const legacy = JSON.stringify({
      v: 2,
      children: [
        { id: 'c1', badge: 'fox', band: 'a', style: 'print', mode: 'easy', hand: 'right', calm: false, tempo: 'normal', breaths: 5, done: [], skills: {}, finds: [], treasures: [] },
        { id: 'c2', badge: 'owl', band: 'b', style: 'print', mode: 'easy', hand: 'right', calm: false, tempo: 'normal', breaths: 5, done: [], skills: {}, finds: [], treasures: [] },
        { id: 'c3', badge: 'bear', band: 'c', style: 'cursive', mode: 'hard', hand: 'left', calm: true, tempo: 'slow', breaths: 10, done: [], skills: {}, finds: [], treasures: [] },
      ],
      current: 'c1',
    });
    const p = new Progress(memoryStore({ [PROGRESS_KEY]: legacy }));
    expect(p.children.map((c) => c.band)).toEqual(['a', 'b', 'c']);
    expect(p.children[2]).toMatchObject({ badge: 'bear', style: 'cursive', mode: 'hard', hand: 'left', calm: true });
  });

  it('bands D and E survive a save / load round-trip on the device', () => {
    const store = memoryStore();
    const one = new Progress(store);
    const d = one.addChild('owl', { band: 'd' })!;
    const e = one.addChild('bear', { band: 'e' })!;
    expect(d).toBeTruthy();
    expect(e).toBeTruthy();

    const again = new Progress(store);
    const byId = Object.fromEntries(again.children.map((c) => [c.id, c.band]));
    expect(byId[d]).toBe('d');
    expect(byId[e]).toBe('e');

    // Updating an existing child to a big-kid band also persists.
    again.updateChild('c1', { band: 'e' });
    expect(new Progress(store).children.find((c) => c.id === 'c1')?.band).toBe('e');
  });

  it('reset clears stars, stickers and levels but keeps the settings', () => {
    const store = memoryStore();
    const p = new Progress(store);
    p.setMode('hard');
    p.complete('stub', 'star-1');
    p.recordRound('letters', 'find-letter', 'find-letter', 'first');
    p.reset();
    expect(p.totalStars).toBe(0);
    expect(first(store)).toMatchObject({ mode: 'hard', done: [], finds: [], skills: {} });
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

  it('puts each kind of find on the shelf once, saves it, and reset clears it', () => {
    const store = memoryStore();
    const p = new Progress(store);
    expect(p.addFind('pinecone')).toBe(true);
    expect(p.addFind('pinecone')).toBe(false);
    expect(p.addFind('a-dragon')).toBe(false); // not on the shelf
    expect(p.hasFind('pinecone')).toBe(true);
    expect(p.findCount).toBe(1);
    expect(first(store).finds).toEqual(['pinecone']);
    expect(new Progress(store).hasFind('pinecone')).toBe(true);
    p.reset();
    expect(p.findCount).toBe(0);
    expect(first(store).finds).toEqual([]);
  });

  it('keeps each world treasure once, saves it, and reset clears it (W12)', () => {
    const store = memoryStore();
    const p = new Progress(store);
    expect(p.addTreasure('treasure-coin-market')).toBe(true);
    expect(p.addTreasure('treasure-coin-market')).toBe(false);
    expect(p.addTreasure('a-dragon')).toBe(false); // not a treasure
    expect(p.hasTreasure('treasure-coin-market')).toBe(true);
    expect(p.treasureCount).toBe(1);
    expect(first(store).treasures).toEqual(['treasure-coin-market']);
    expect(new Progress(store).hasTreasure('treasure-coin-market')).toBe(true);
    p.reset();
    expect(p.treasureCount).toBe(0);
    expect(first(store).treasures).toEqual([]);
  });

  it('drops unknown treasure ids on load, keeping the real ones (W12)', () => {
    const data = freshProgress();
    (data.children[0] as { treasures?: unknown }).treasures = ['treasure-coin-coast', 'junk', 7];
    const loaded = parseProgress(JSON.stringify(data))!.children[0];
    expect(loaded.treasures).toEqual(['treasure-coin-coast']);
  });

  it('remembers where the guide stood on the home map, per child, quietly, and reset forgets it', () => {
    const store = memoryStore();
    const p = new Progress(store);
    const heard = vi.fn();
    p.onChange(heard);
    expect(p.homeAt).toBeUndefined();
    p.setHomeAt('letters');
    expect(p.homeAt).toBe('letters');
    expect(first(store).homeAt).toBe('letters');
    expect(heard).not.toHaveBeenCalled(); // nothing on screen depends on it
    p.setHomeAt('not a word!');
    p.setHomeAt('x'.repeat(40));
    expect(p.homeAt).toBe('letters');
    expect(new Progress(store).homeAt).toBe('letters');

    // Each child has their own place.
    const second = p.addChild('owl')!;
    p.selectChild(second);
    expect(p.homeAt).toBeUndefined();
    p.setHomeAt('shore');
    p.selectChild('c1');
    expect(p.homeAt).toBe('letters');

    p.reset(); // with nothing else saved, the place alone is still forgotten
    expect(p.homeAt).toBeUndefined();
    expect(first(store).homeAt).toBeUndefined();
  });

  it('a saved place that is not a plain word is dropped on load', () => {
    const data = freshProgress();
    (data.children[0] as { homeAt?: unknown }).homeAt = '<script>';
    expect(parseProgress(JSON.stringify(data))!.children[0].homeAt).toBeUndefined();
    (data.children[0] as { homeAt?: unknown }).homeAt = 7;
    expect(parseProgress(JSON.stringify(data))!.children[0].homeAt).toBeUndefined();
    (data.children[0] as { homeAt?: unknown }).homeAt = 'plazaNE';
    expect(parseProgress(JSON.stringify(data))!.children[0].homeAt).toBe('plazaNE');
  });

  it('reset with only finds saved still clears them', () => {
    const store = memoryStore();
    const p = new Progress(store);
    p.addFind('gelt');
    const fn = vi.fn();
    p.onChange(fn);
    p.reset();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(p.findCount).toBe(0);
  });

  it('rejects bad activity ids instead of saving junk', () => {
    expect(() => new Progress(memoryStore()).complete('Stub World', 'x')).toThrow(/Bad activity key/);
  });
});

describe('Progress: "Words on signs" (triage t-008)', () => {
  it('is off for a new child and for an old save with no field', () => {
    expect(new Progress(memoryStore()).child.signWords).toBeUndefined();
    const old = memoryStore({ [PROGRESS_KEY]: JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] }) });
    expect(new Progress(old).child.signWords).toBeUndefined();
    // Anything but true reads as off.
    const odd = memoryStore({ [PROGRESS_KEY]: JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', signWords: 'yes' }] }) });
    expect(new Progress(odd).child.signWords).toBeUndefined();
  });

  it('turns on and off per child, is saved, survives a reload and a reset', () => {
    const store = memoryStore();
    const p = new Progress(store);
    const second = p.addChild('owl')!;
    p.updateChild('c1', { signWords: true });
    expect(p.child.signWords).toBe(true);
    expect(first(store).signWords).toBe(true);
    expect(saved(store).children.find((c) => c.id === second)!.signWords).toBeUndefined();
    expect(new Progress(store).child.signWords).toBe(true);
    p.complete('stub', 'star-1');
    p.reset();
    expect(p.child.signWords).toBe(true);
    p.updateChild('c1', { signWords: false });
    expect(p.child.signWords).toBeUndefined();
    expect('signWords' in first(store)).toBe(false);
    expect(new Progress(store).child.signWords).toBeUndefined();
  });
});

describe('Progress: up to four children', () => {
  it('adds children with their own badge, settings, stars and finds', () => {
    const store = memoryStore();
    const p = new Progress(store);
    p.complete('letters', 'find-letter');
    const id = p.addChild('owl', { name: '  Ada  ', band: 'b', style: 'cursive', hand: 'left', calm: true })!;
    expect(id).toBe('c2');
    expect(p.child.id).toBe('c1'); // adding does not switch
    expect(p.selectChild(id)).toBe(true);
    expect(p.child).toMatchObject({ badge: 'owl', name: 'Ada', band: 'b', style: 'cursive', hand: 'left', calm: true });
    expect(p.totalStars).toBe(0); // each child has their own stars
    p.addFind('gelt');
    expect(new Progress(store).child.id).toBe('c2'); // the current child is remembered
    p.selectChild('c1');
    expect(p.totalStars).toBe(1);
    expect(p.hasFind('gelt')).toBe(false);
  });

  it('allows at most four children, each with a different badge', () => {
    const p = new Progress(memoryStore());
    expect(p.addChild('fox')).toBeNull(); // the first child has the fox
    expect(p.addChild('owl')).toBe('c2');
    expect(p.addChild('bear')).toBe('c3');
    expect(p.addChild('cat')).toBe('c4');
    expect(p.addChild('duck')).toBeNull();
    expect(p.children).toHaveLength(4);
    expect(p.freeBadges()).toEqual(['bunny', 'hedgehog', 'turtle', 'duck']);
    p.updateChild('c2', { badge: 'bear' }); // taken: ignored
    expect(p.children[1].badge).toBe('owl');
  });

  it('removes a child (never the last one) and falls back to the first', () => {
    const p = new Progress(memoryStore());
    expect(p.removeChild('c1')).toBe(false);
    const id = p.addChild('owl')!;
    p.selectChild(id);
    expect(p.removeChild(id)).toBe(true);
    expect(p.child.id).toBe('c1');
    expect(p.addChild('bear')).toBe('c2'); // ids are reused
    expect(p.selectChild('c9')).toBe(false);
  });

  it('tidies names and drops anything that is not a name', () => {
    expect(cleanName('  Mia   Rose ')).toBe('Mia Rose');
    expect(cleanName("Zoë O'Neil-Smith")).toBe("Zoë O'Neil-Smith");
    expect(cleanName('')).toBeUndefined();
    expect(cleanName('<script>')).toBeUndefined();
    expect(cleanName('a'.repeat(40))).toHaveLength(20);
    const p = new Progress(memoryStore());
    p.updateChild('c1', { name: 'Sam' });
    expect(p.child.name).toBe('Sam');
    p.updateChild('c1', { name: '' });
    expect(p.child.name).toBeUndefined();
  });
});

describe('Progress: skill records and the adapting rule', () => {
  const day = new Date(2026, 11, 2, 15, 30);
  const make = (store = memoryStore()) => new Progress(store, () => day);

  it('keeps the level, the last 10 rounds and the day (only the day) per activity', () => {
    const store = memoryStore();
    const p = make(store);
    for (let i = 0; i < 12; i++) p.recordRound('letters', 'find-letter', 'find-letter', i % 2 ? 'hint' : 'glow');
    const rec = first(store).skills['letters/find-letter'];
    expect(rec.rounds).toHaveLength(10);
    expect(rec.day).toBe('2026-12-02');
    expect(dayOf(day)).toBe('2026-12-02');
  });

  it('goes up when 4 of the last 5 rounds were right first time, and says so', () => {
    const p = make();
    const r = () => p.recordRound('letters', 'find-letter', 'find-letter', 'first');
    expect(p.levelOf('letters', 'find-letter', 'find-letter')).toBe(0);
    p.recordRound('letters', 'find-letter', 'find-letter', 'glow');
    expect([r(), r(), r()]).toEqual([null, null, null]);
    expect(r()).toBe('up'); // glow, first, first, first, first
    expect(p.levelOf('letters', 'find-letter', 'find-letter')).toBe(1);
    // The window starts again at the new level: one more good round is not enough.
    expect(r()).toBeNull();
    expect([r(), r(), r()]).toEqual([null, null, 'up']);
    expect(p.levelOf('letters', 'find-letter', 'find-letter')).toBe(2);
    // No higher level: stays at the top.
    expect([r(), r(), r(), r(), r()].every((x) => x === null)).toBe(true);
    expect(p.levelOf('letters', 'find-letter', 'find-letter')).toBe(2);
  });

  it('goes down quietly when 3 of the last 5 needed the glow, never below the first level', () => {
    const p = make();
    p.setLevel('letters', 'spin-blocks', 'spin-blocks', 2);
    const r = (x: 'first' | 'hint' | 'glow') => p.recordRound('letters', 'spin-blocks', 'spin-blocks', x);
    expect([r('glow'), r('hint'), r('glow')]).toEqual([null, null, null]);
    expect(r('glow')).toBe('down');
    expect(p.levelOf('letters', 'spin-blocks', 'spin-blocks')).toBe(1);
    expect([r('glow'), r('glow'), r('glow')]).toEqual([null, null, 'down']);
    expect([r('glow'), r('glow'), r('glow')]).toEqual([null, null, null]);
    expect(p.levelOf('letters', 'spin-blocks', 'spin-blocks')).toBe(0);
  });

  it('starts a new activity at the band level, or the best level in the same skill', () => {
    const p = make();
    expect(p.levelOf('letters', 'letter-wheel', 'letter-wheel')).toBe(0); // band A
    p.updateChild('c1', { band: 'b' });
    expect(p.levelOf('letters', 'letter-wheel', 'letter-wheel')).toBe(1); // band B: the middle of 3
    expect(p.levelOf('christmas', 'count', 'count')).toBe(0); // the middle of 2, rounded down
    p.updateChild('c1', { band: 'c' });
    expect(p.levelOf('letters', 'letter-wheel', 'letter-wheel')).toBe(2);
    expect(p.levelOf('christmas', 'count', 'count')).toBe(1);

    // The big-kid bands D and E start at the top level too, like C.
    p.updateChild('c1', { band: 'd' });
    expect(p.levelOf('letters', 'letter-wheel', 'letter-wheel')).toBe(2);
    expect(p.levelOf('christmas', 'count', 'count')).toBe(1);
    p.updateChild('c1', { band: 'e' });
    expect(p.levelOf('letters', 'letter-wheel', 'letter-wheel')).toBe(2);
    expect(p.levelOf('christmas', 'count', 'count')).toBe(1);

    p.updateChild('c1', { band: 'a' });
    p.setLevel('letters', 'spin-blocks', 'spin-blocks', 2); // spell-cvc
    expect(p.levelOf('letters', 'letter-wheel', 'letter-wheel')).toBe(2); // spell-cvc too
    expect(p.levelOf('letters', 'missing-letter', 'missing-letter')).toBe(2);
    expect(p.levelOf('letters', 'picture-word', 'picture-word')).toBe(0); // read-cvc: another skill
  });

  it("starts new activities at the top with Hard as the child's default", () => {
    const p = make();
    p.setMode('hard');
    expect(p.levelOf('letters', 'find-letter', 'find-letter')).toBe(2);
    expect(p.levelOf('christmas', 'count', 'count')).toBe(1);
  });

  it('the Easy and Hard buttons jump to the lowest and the highest level', () => {
    const p = make();
    p.setLevel('christmas', 'ornament-hunt', 'ornament-hunt', 99);
    expect(p.levelOf('christmas', 'ornament-hunt', 'ornament-hunt')).toBe(2);
    p.setLevel('christmas', 'ornament-hunt', 'ornament-hunt', -3);
    expect(p.levelOf('christmas', 'ornament-hunt', 'ornament-hunt')).toBe(0);
    expect(p.skillOf('christmas', 'ornament-hunt')).toMatchObject({ level: 0, best: 2 });
  });

  it('skill records belong to one child', () => {
    const p = make();
    p.setLevel('letters', 'find-letter', 'find-letter', 2);
    p.selectChild(p.addChild('owl')!);
    expect(p.levelOf('letters', 'find-letter', 'find-letter')).toBe(0);
  });
});

describe('parseProgress: broken or old data never breaks the app', () => {
  it.each([
    ['nothing saved', null],
    ['not JSON', '{oops'],
    ['an array', '[1,2]'],
    ['a number', '7'],
    ['another version', JSON.stringify({ v: 99, mode: 'hard', done: ['stub/star-1'] })],
    ['version 2 without children', JSON.stringify({ v: 2, children: [], current: 'c1' })],
    ['version 2 with only broken children', JSON.stringify({ v: 2, children: [{ id: 'x', badge: 'dragon' }, 5], current: 'x' })],
  ])('%s loads as a fresh start', (_name, raw) => {
    expect(parseProgress(raw)).toEqual(freshProgress());
  });

  it('turns a version 1 save into the first child, keeping stars, finds and mode', () => {
    const raw = JSON.stringify({ v: 1, mode: 'hard', done: ['letters/find-letter', 'christmas/tree'], finds: ['gelt', 'gelt', 'unicorn'] });
    const p = new Progress(memoryStore({ [PROGRESS_KEY]: raw }));
    expect(p.snapshot()).toEqual({
      v: 2,
      // She has stars in two games, so their openings count as heard (story gdd-05: an older save has no list).
      children: [{ ...newChild('c1', 'fox'), mode: 'hard', done: ['letters/find-letter', 'christmas/tree'], finds: ['gelt'], heardGames: ['find-letter', 'decorate'] }],
      current: 'c1',
    });
    expect(p.totalStars).toBe(2);
  });

  it('loads a version 1 save from before the shelf, dropping bad parts', () => {
    const raw = JSON.stringify({ v: 1, mode: 'sideways', done: ['stub/star-1', 'stub/star-1', 42, 'no slash', 'stub/star-2'] });
    expect(parseProgress(raw).children[0]).toMatchObject({ mode: 'easy', done: ['stub/star-1', 'stub/star-2'], finds: [] });
  });

  it('keeps the good parts of a version 2 save and drops the bad ones', () => {
    const raw = JSON.stringify({
      v: 2,
      children: [
        { id: 'c1', badge: 'owl', name: 'Ada', band: 'z', style: 'cursive', mode: 'hard', hand: 'left', calm: true, tempo: 'slow', breaths: 10, done: ['a/b', 'a/b', 'bad'], finds: ['gelt', 'nope'], skills: { 'letters/find-letter': { level: 1, best: 2, rounds: ['first', 'oops', 'glow'], since: 9, day: '2026-12-01' }, 'Bad Key': { level: 1 }, 'a/c': { level: -1 } } },
        { id: 'c2', badge: 'owl' }, // same badge: dropped
        { id: 'c1', badge: 'cat' }, // same id: dropped
        { id: 'c3', badge: 'cat', name: '<b>', tempo: 'fast', breaths: 7 },
        { id: 'c4', badge: 'duck' },
        { id: 'c5', badge: 'bear' },
        { id: 'c6', badge: 'fox' }, // a fifth child: dropped
      ],
      current: 'c7',
    });
    const data = parseProgress(raw);
    expect(data.current).toBe('c1'); // unknown current: the first child
    expect(data.children.map((c) => c.id)).toEqual(['c1', 'c3', 'c4', 'c5']);
    expect(data.children[0]).toEqual({
      id: 'c1',
      badge: 'owl',
      name: 'Ada',
      band: 'a',
      style: 'cursive',
      mode: 'hard',
      hand: 'left',
      calm: true,
      tempo: 'slow',
      breaths: 10,
      done: ['a/b'],
      finds: ['gelt'],
      treasures: [],
      metFriends: [],
      skills: { 'letters/find-letter': { level: 1, best: 2, rounds: ['first', 'glow'], since: 2, day: '2026-12-01' } },
      // No list in the save, and a level record in one game: that game counts as heard (story gdd-05).
      heardGames: ['find-letter'],
    });
    expect(data.children[1].name).toBeUndefined();
    // Unknown drum speeds and breath counts fall back to the defaults.
    expect(data.children[1]).toMatchObject({ tempo: 'normal', breaths: 5 });
  });
});

describe("seenTutorials persistence", () => {
  it("tracks seen tutorials per child, persists them, and clears on reset", () => {
    const store = memoryStore();
    const p1 = new Progress(store);
    expect(p1.hasSeenTutorial("picture-word")).toBe(false);
    expect(p1.markTutorialSeen("picture-word")).toBe(true);
    expect(p1.markTutorialSeen("picture-word")).toBe(false);
    expect(p1.hasSeenTutorial("picture-word")).toBe(true);
    expect(p1.hasSeenTutorial("letter-tiles")).toBe(false);

    // Persists across reload
    const p2 = new Progress(store);
    expect(p2.hasSeenTutorial("picture-word")).toBe(true);
    expect(p2.hasSeenTutorial("letter-tiles")).toBe(false);

    // Separate per child
    const c2 = p2.addChild("owl")!;
    p2.selectChild(c2);
    expect(p2.hasSeenTutorial("picture-word")).toBe(false);
    p2.selectChild("c1");
    expect(p2.hasSeenTutorial("picture-word")).toBe(true);

    // Resetting clears seen tutorials so child can see them again
    p2.reset();
    expect(p2.hasSeenTutorial("picture-word")).toBe(false);
  });
});

describe('the heard mark (the question is heard, story gdd-05)', () => {
  it('is kept per child and game, saved, and cleared on reset', () => {
    const store = memoryStore();
    const p1 = new Progress(store);
    expect(p1.hasHeardGame('more-or-less')).toBe(false);
    expect(p1.markGameHeard('more-or-less')).toBe(true);
    expect(p1.markGameHeard('more-or-less')).toBe(false);
    expect(p1.hasHeardGame('more-or-less')).toBe(true);
    expect(p1.hasHeardGame('count')).toBe(false);

    const p2 = new Progress(store);
    expect(p2.hasHeardGame('more-or-less')).toBe(true);
    expect(p2.hasHeardGame('count')).toBe(false);

    // Another child has heard nothing yet.
    const c2 = p2.addChild('owl')!;
    p2.selectChild(c2);
    expect(p2.hasHeardGame('more-or-less')).toBe(false);
    p2.selectChild('c1');
    expect(p2.hasHeardGame('more-or-less')).toBe(true);

    p2.reset();
    expect(p2.hasHeardGame('more-or-less')).toBe(false);
  });
});

describe('a child who already plays does not sit through every opening again (story gdd-05, review finding 8)', () => {
  const old = (children: Record<string, unknown>[]) => memoryStore({ [PROGRESS_KEY]: JSON.stringify({ v: 2, current: 'c1', children }) });
  const child = (id: string, badge: string, more: Record<string, unknown> = {}) => ({ id, badge, band: 'a', style: 'print', mode: 'easy', hand: 'right', calm: false, tempo: 'normal', breaths: 5, done: [], skills: {}, finds: [], treasures: [], metFriends: [], ...more });
  const level = { level: 1, streak: 0, misses: 0, best: 1 };

  it('an older save with no "heard" list: the games she has a star or a level record in count as heard, once', () => {
    const store = old([child('c1', 'fox', { done: ['letters/find-letter'], skills: { 'numbers/hungry-fish': level } })]);
    const p = new Progress(store);
    expect(p.hasHeardGame('find-letter')).toBe(true);
    expect(p.hasHeardGame('hungry-fish')).toBe(true);
    // A game she has never played is still a first hearing.
    expect(p.hasHeardGame('count')).toBe(false);
    expect(p.hasHeardGame('more-or-less')).toBe(false);
    // The list is saved with the next thing saved, so it is not made again.
    p.markGameHeard('count');
    expect([...first(store).heardGames!].sort()).toEqual(['count', 'find-letter', 'hungry-fish']);
  });

  it('an older save with no records: nothing is heard, and the empty list is kept so it is never made from later records', () => {
    const store = old([child('c1', 'fox')]);
    const p = new Progress(store);
    expect(p.hasHeardGame('find-letter')).toBe(false);
    // She plays a game to its star with the sound off: that is not a hearing (ActivityScene), and it must not become one on the next launch.
    p.complete('letters', 'find-letter');
    expect(first(store).heardGames).toEqual([]);
    expect(new Progress(store).hasHeardGame('find-letter')).toBe(false);
  });

  it('a save that already has the list is left as it is, records or not', () => {
    const store = old([child('c1', 'fox', { done: ['letters/find-letter', 'numbers/hungry-fish'], heardGames: ['hungry-fish'] }), child('c2', 'owl', { done: ['letters/find-letter'], heardGames: [] })]);
    const p = new Progress(store);
    expect(p.hasHeardGame('hungry-fish')).toBe(true);
    expect(p.hasHeardGame('find-letter')).toBe(false);
    p.selectChild('c2');
    expect(p.hasHeardGame('find-letter')).toBe(false);
  });

  it('each child is seeded from her own records', () => {
    const store = old([child('c1', 'fox', { done: ['letters/find-letter'] }), child('c2', 'owl', { skills: { 'numbers/hungry-fish': level } })]);
    const p = new Progress(store);
    expect(p.hasHeardGame('find-letter')).toBe(true);
    expect(p.hasHeardGame('hungry-fish')).toBe(false);
    p.selectChild('c2');
    expect(p.hasHeardGame('find-letter')).toBe(false);
    expect(p.hasHeardGame('hungry-fish')).toBe(true);
  });

  it('a child made on this version starts with the empty list, so her first games are first hearings however they end', () => {
    const store = memoryStore();
    const p = new Progress(store);
    p.complete('letters', 'find-letter');
    expect(first(store).heardGames).toEqual([]);
    expect(new Progress(store).hasHeardGame('find-letter')).toBe(false);
    const c2 = p.addChild('owl')!;
    p.selectChild(c2);
    p.complete('numbers', 'hungry-fish');
    const again = new Progress(store);
    again.selectChild(c2);
    expect(again.hasHeardGame('hungry-fish')).toBe(false);
  });

  it('a version 1 save (one child, stars only) is seeded from its stars', () => {
    const store = memoryStore({ [PROGRESS_KEY]: JSON.stringify({ v: 1, mode: 'easy', done: ['letters/find-letter'], finds: [] }) });
    const p = new Progress(store);
    expect(p.hasHeardGame('find-letter')).toBe(true);
    expect(p.hasHeardGame('count')).toBe(false);
  });
});
