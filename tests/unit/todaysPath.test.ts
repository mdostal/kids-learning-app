import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AreaLockStore } from '../../src/core/areaLock';
import { findLearningNode, learningCatalog } from '../../src/core/learningGraph';
import { LearningSessionStore, type ActivityClosed } from '../../src/core/learningSession';
import { Progress } from '../../src/core/progress';
import type { SoundGate } from '../../src/core/sound';
import { pinnedStops, READING_PATH_KEY } from '../../src/core/todaysPath';
import { LearningTrailOverlay, PATH_HELLO_LINE } from '../../src/ui/learningTrailOverlay';

/**
 * Today's path (ui-redo slice 4; triage t-035): the child's sheet is pictures
 * and spoken words. No timer, no preset name, no steer words. Opening it shows
 * today's stops (varied across places and subjects) and starts nothing; a stop
 * starts only when the child picks it; a done stop has its star; a chevron on
 * the hand side goes back.
 */

function memoryStore() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

const DAY = 86_400_000;

function won(worldId: string, kind: ActivityClosed['kind'], activityId: string = kind): ActivityClosed {
  return { worldId, activityId, kind, earned: true, durationMs: 60_000, rounds: ['first', 'first', 'first'], firstCount: 3, hintCount: 0, glowCount: 0, fromTrail: true };
}

function setup() {
  document.body.replaceChildren();
  const host = document.createElement('div');
  host.id = 'game';
  document.body.append(host);
  const progress = new Progress(memoryStore());
  const learning = new LearningSessionStore(memoryStore());
  const areaLock = new AreaLockStore(memoryStore());
  const sound = { play: vi.fn() } as unknown as SoundGate;
  const say = vi.fn(() => true);
  const launchGame = vi.fn();
  const openParent = vi.fn();
  const clock = { t: 1_700_000_000_000 };
  const trail = new LearningTrailOverlay(host, {
    progress,
    learning,
    areaLock,
    visitor: () => ({ painted: true, locked: areaLock.locked }),
    sound,
    readLadder: () => undefined,
    launchGame,
    openParent,
    say,
    now: () => clock.t,
  });
  return { host, progress, learning, areaLock, say, launchGame, openParent, clock, trail };
}

const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(`#learning-trail ${sel}`);
const qa = (sel: string) => [...document.querySelectorAll<HTMLElement>(`#learning-trail ${sel}`)];

describe("Today's path: the child's sheet", () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it('has no grown-up words: no timer, no preset name, no subject steer, no "Learning Trail" heading', () => {
    s.trail.open();
    const text = q('.lt-card')!.textContent ?? '';
    expect(text).not.toMatch(/min left|Auto-Mix|Learning Trail|More Reading|More Math|Play Next|Village|Step \d/i);
    expect(q('.lt-timer-pill')).toBeNull();
    expect(q('.lt-preset-pill')).toBeNull();
    expect(qa('[data-trail-steer]')).toEqual([]);
    expect(s.host.dataset.trail).toBe('open');
  });

  it('every button is a picture with a spoken name, and none carries words to read', () => {
    s.trail.open();
    for (const b of qa('button')) {
      expect(b.getAttribute('aria-label')).toBeTruthy();
      expect((b.textContent ?? '').trim()).toBe('');
      expect(b.querySelector('svg, img')).not.toBeNull();
    }
    expect(q('.lt-play-btn')!.getAttribute('aria-label')).toBe('Play');
    expect(q('[data-trail-guide]')!.getAttribute('aria-label')).toBe('Hear it again');
  });

  it("opening it never starts a game: it shows today's stops, each a place's signpost with a star slot", () => {
    s.trail.open();
    expect(s.launchGame).not.toHaveBeenCalled();
    expect(s.host.dataset.trail).toBe('open');
    const stops = qa('[data-trail-stop]');
    expect(stops.length).toBe(4); // a 10-minute path
    for (const stop of stops) {
      expect(stop.querySelector('img.lt-stop-sign')!.getAttribute('src')).toMatch(/^assets\/lantern\/signs\/\w+\.webp$/);
      expect(stop.querySelector('.lt-stop-star svg')).not.toBeNull();
      expect(stop.classList.contains('is-done')).toBe(false);
    }
    expect(s.host.dataset.trailStops!.split(' ')).toEqual(stops.map((b) => b.dataset.trailStop));
    // The lantern hangs over the first stop, and play starts that one.
    expect(stops[0]!.querySelector('.lt-stop-lantern')).not.toBeNull();
    expect(s.host.dataset.trailNext).toBe(stops[0]!.dataset.trailStop);
    expect(q('.lt-play-btn')!.dataset.trailPlay).toBe(stops[0]!.dataset.trailStop);
    s.trail.close();
    s.trail.open();
    expect(s.launchGame).not.toHaveBeenCalled();
  });

  it('the stops are varied: reading, counting and writing on a mixed path, each at a different place', () => {
    s.trail.open();
    const keys = s.host.dataset.trailStops!.split(' ');
    const nodes = keys.map((k) => findLearningNode(k)!);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(nodes.map((n) => n.subject))).toEqual(new Set(['read', 'math', 'write']));
    expect(new Set(nodes.map((n) => n.worldId)).size).toBe(keys.length);
    expect(nodes.filter((n) => n.worldId === 'letters').length).toBeLessThanOrEqual(1);
  });

  it('the first stop takes turns day by day, so the path does not always open on letters', () => {
    const firsts = new Set<string>();
    for (let day = 0; day < 3; day++) {
      const child = s.progress.child;
      const store = new LearningSessionStore(memoryStore());
      firsts.add(store.todaysPath(child, undefined, { nowMs: s.clock.t + day * DAY }).stops[0]!.subject);
    }
    expect(firsts).toEqual(new Set(['read', 'math', 'write']));
  });

  it("the stops follow the grown-ups' mix: one subject only still visits more than one place", () => {
    const child = s.progress.child;
    for (const presetId of ['read-only', 'math-only'] as const) {
      const store = new LearningSessionStore(memoryStore());
      store.setConfig(child.id, { presetId });
      const { stops } = store.todaysPath(child, undefined, { nowMs: s.clock.t });
      const subject = presetId === 'read-only' ? 'read' : 'math';
      expect(stops.every((n) => n.subject === subject)).toBe(true);
      expect(new Set(stops.map((n) => n.worldId)).size).toBeGreaterThan(1);
      expect(new Set(stops.map((n) => n.key)).size).toBe(stops.length);
    }
    // 5 or 15 minutes make 3 or 5 stops.
    const store = new LearningSessionStore(memoryStore());
    store.setConfig(child.id, { sessionMinutes: 5 });
    expect(store.todaysPath(child, undefined, { nowMs: s.clock.t }).stops.length).toBe(3);
    store.setConfig(child.id, { sessionMinutes: 15 });
    expect(store.todaysPath(child, undefined, { nowMs: s.clock.t }).stops.length).toBe(5);
  });

  it('Reading Only opens on the reading path every day (the Sound Bench first, after any lit stops); other mixes keep taking turns', () => {
    const child = s.progress.child;
    for (let day = 0; day < 3; day++) {
      const store = new LearningSessionStore(memoryStore());
      store.setConfig(child.id, { presetId: 'read-only' });
      const { stops } = store.todaysPath(child, undefined, { nowMs: s.clock.t + day * DAY });
      expect(stops[0]!.key).toBe(READING_PATH_KEY);
      expect(stops.filter((n) => n.key === READING_PATH_KEY)).toHaveLength(1);
      expect(new Set(stops.map((n) => n.worldId)).size).toBeGreaterThan(1);
    }
    // Lit stops keep their places in front; the bench comes right after them.
    const lit = learningCatalog().find((n) => n.subject === 'read' && n.key !== READING_PATH_KEY && n.worldId !== 'letters')!;
    const front = pinnedStops({ presetId: 'read-only', child }, 4, [lit]);
    expect(front.map((n) => n.key)).toEqual([lit.key, READING_PATH_KEY]);
    // Not twice, not past the goal, and not on other mixes.
    expect(pinnedStops({ presetId: 'read-only', child }, 4, front)).toHaveLength(2);
    expect(pinnedStops({ presetId: 'read-only', child }, 1, [lit])).toEqual([lit]);
    expect(pinnedStops({ presetId: 'auto-mix', child }, 4, [])).toEqual([]);
  });

  it('Reading Only never marks the bench done before it is played (the same game lit twice before the plan)', () => {
    const child = s.progress.child;
    const store = new LearningSessionStore(memoryStore());
    store.setConfig(child.id, { presetId: 'read-only' });
    const twice = learningCatalog().find((n) => n.subject === 'read' && n.key !== READING_PATH_KEY)!;
    for (let k = 0; k < 2; k++) store.recordClosed(child, won(twice.worldId, twice.kind, twice.activityId), undefined, true, s.clock.t);
    const path = store.todaysPath(child, undefined, { nowMs: s.clock.t });
    expect(path.done.has(READING_PATH_KEY)).toBe(false);
    expect(path.stops[0]!.key).toBe(twice.key);
  });

  it('the guide says what the path is the first time a new path opens, then names the stop the lantern points to', () => {
    s.trail.open();
    expect(s.say).toHaveBeenLastCalledWith(PATH_HELLO_LINE);
    s.trail.close();
    s.trail.open();
    expect(s.host.dataset.trailSaid).toMatch(/^games\.name\./);
    q('[data-trail-guide]')!.click();
    expect(s.say).toHaveBeenLastCalledWith(PATH_HELLO_LINE);
    expect(s.launchGame).not.toHaveBeenCalled();
  });

  it('picking a stop names it and moves play to it; play (or the picked stop again) opens that game', () => {
    s.trail.open();
    const third = qa('[data-trail-stop]')[2]!;
    const key = third.dataset.trailStop!;
    third.click();
    expect(s.launchGame).not.toHaveBeenCalled();
    expect(s.host.dataset.trailPick).toBe(key);
    expect(s.host.dataset.trailSaid).toBe(`games.name.${findLearningNode(key)!.kind}`);
    expect(q(`[data-trail-stop="${key}"]`)!.getAttribute('aria-pressed')).toBe('true');
    expect(q('.lt-game-title')!.textContent).toBe(findLearningNode(key)!.name);
    expect(q('.lt-play-btn')!.dataset.trailPlay).toBe(key);
    q('.lt-play-btn')!.click();
    expect(s.launchGame).toHaveBeenCalledTimes(1);
    expect(s.launchGame.mock.calls[0]![0].node.key).toBe(key);
    expect(s.host.dataset.trail).toBe('playing');

    s.trail.open();
    const second = qa('[data-trail-stop]')[1]!.dataset.trailStop!;
    q(`[data-trail-stop="${second}"]`)!.click();
    q(`[data-trail-stop="${second}"]`)!.click();
    expect(s.launchGame).toHaveBeenCalledTimes(2);
    expect(s.launchGame.mock.calls[1]![0].node.key).toBe(second);
  });

  it('a won stop gets its star; a done stop says its name and does not start', () => {
    s.trail.open();
    const keys = s.host.dataset.trailStops!.split(' ');
    const n = findLearningNode(keys[1]!)!;
    s.learning.recordClosed(s.progress.child, won(n.worldId, n.kind, n.activityId), undefined, true, s.clock.t);
    s.trail.open({ justWon: true });
    expect(s.host.dataset.trailStops).toBe(keys.join(' ')); // the same path
    expect(s.host.dataset.trailStones).toBe('1/4');
    const done = q(`[data-trail-stop="${keys[1]}"]`)!;
    expect(done.classList.contains('is-done')).toBe(true);
    expect(done.classList.contains('is-new-star')).toBe(true);
    expect(done.getAttribute('aria-label')).toMatch(/, done$/);
    // The lantern still points at the first stop not done.
    expect(s.host.dataset.trailNext).toBe(keys[0]);
    s.clock.t += 800;
    done.click();
    expect(s.launchGame).not.toHaveBeenCalled();
    expect(s.host.dataset.trailSaid).toBe(`games.name.${n.kind}`);
  });

  it('done stones keep their game picture with a star; a win from before the plan is its first stop', () => {
    s.learning.recordClosed(s.progress.child, won('numbers', 'ten-frame'), undefined, true, s.clock.t);
    s.trail.open();
    const stops = qa('.lt-stop');
    expect(stops.length).toBe(4);
    expect(s.host.dataset.trailStones).toBe('1/4');
    expect(stops[0]!.dataset.trailStop).toBe('numbers/ten-frame');
    expect(stops[0]!.classList.contains('is-done')).toBe(true);
    expect(stops[0]!.querySelector('img')).not.toBeNull();
    expect(stops[1]!.classList.contains('is-next')).toBe(true);
    expect(stops[1]!.classList.contains('is-picked')).toBe(true);
  });

  it('a finished path lights the lantern and shows the hearts as pictures; play starts a new path', () => {
    s.trail.open();
    for (const key of s.host.dataset.trailStops!.split(' ')) {
      const n = findLearningNode(key)!;
      s.learning.recordClosed(s.progress.child, won(n.worldId, n.kind, n.activityId), undefined, true, s.clock.t);
    }
    s.trail.open({ chapterCompleted: true, earnedBonusHearts: 2 });
    expect(s.host.dataset.trailView).toBe('done');
    expect(qa('.lt-heart svg').length).toBe(2);
    expect(qa('.lt-stop.is-done').length).toBe(4);
    expect(q('.lt-celebrate')!.textContent?.trim()).toBe('');
    q('[data-trail-next-chapter]')!.click();
    expect(s.host.dataset.trailView).toBe('next');
    expect(s.host.dataset.trailStones).toBe('0/4');
    expect(s.launchGame).not.toHaveBeenCalled();
  });

  it('after a win, a quick second tap does nothing (stray-tap lockout)', () => {
    s.trail.open({ justWon: true });
    q('.lt-play-btn')!.click();
    qa('[data-trail-stop]')[1]!.click();
    expect(s.launchGame).not.toHaveBeenCalled();
    s.clock.t += 800;
    q('.lt-play-btn')!.click();
    expect(s.launchGame).toHaveBeenCalledTimes(1);
  });

  it('the chevron sits on the hand side and goes back to play; so does a tap on the dark around the sheet', () => {
    s.trail.open();
    expect(q('.lt-chevron')!.classList.contains('lt-chevron-right')).toBe(true);
    s.trail.close();
    s.progress.updateChild(s.progress.child.id, { hand: 'left' });
    s.trail.open();
    const back = q('.lt-chevron')!;
    expect(back.classList.contains('lt-chevron-left')).toBe(true);
    expect(back.getAttribute('aria-label')).toBe('Back to play');
    back.click();
    expect(s.host.dataset.trail).toBe('closed');
    s.trail.open();
    q('.lt-card')!.click();
    expect(s.host.dataset.trail).toBe('open');
    document.querySelector<HTMLElement>('#learning-trail')!.click();
    expect(s.host.dataset.trail).toBe('closed');
    expect(s.launchGame).not.toHaveBeenCalled();
  });

  it('locked to the path: no chevron, a padlock picture opens the grown-ups gate', () => {
    s.areaLock.set({ kind: 'learning', presetId: 'auto-mix' });
    s.trail.open();
    expect(q('.lt-chevron')).toBeNull();
    expect(s.host.dataset.trailLocked).toBe('1');
    const lock = q('[data-trail-parent]')!;
    expect(lock.getAttribute('aria-label')).toBe('Grown-ups');
    lock.click();
    expect(s.openParent).toHaveBeenCalledTimes(1);
    s.trail.close();
    document.querySelector<HTMLElement>('#learning-trail')!.click();
    expect(s.host.dataset.trail).toBe('open');
  });
});

describe("LearningSessionStore: today's path is kept", () => {
  const nodeOf = (key: string) => findLearningNode(key)!;

  it('the same stops on every look, across a reload, until the path ends', () => {
    const child = new Progress(memoryStore()).child;
    const kv = memoryStore();
    const store = new LearningSessionStore(kv);
    const t = 1_700_000_000_000;
    const keys = store.todaysPath(child, undefined, { nowMs: t }).stops.map((n) => n.key);
    expect(store.todaysPath(child, undefined, { nowMs: t + 60_000 }).stops.map((n) => n.key)).toEqual(keys);
    expect(new LearningSessionStore(kv).todaysPath(child, undefined, { nowMs: t }).stops.map((n) => n.key)).toEqual(keys);
    store.startNewChapter(child.id);
    expect(store.todaysPath(child, undefined, { nowMs: t }).done.size).toBe(0);
  });

  it('a new day brings a new path unless a stop on it is done; a new mix plans again and keeps the stars', () => {
    const child = new Progress(memoryStore()).child;
    const store = new LearningSessionStore(memoryStore());
    const t = 1_700_000_000_000;
    const first = store.todaysPath(child, undefined, { nowMs: t }).stops.map((n) => n.key);
    expect(store.todaysPath(child, undefined, { nowMs: t + DAY }).stops.map((n) => n.key)).not.toEqual(first);

    const keys = store.todaysPath(child, undefined, { nowMs: t + DAY }).stops.map((n) => n.key);
    const n = nodeOf(keys[0]!);
    store.recordClosed(child, won(n.worldId, n.kind, n.activityId), undefined, true, t + DAY);
    expect(store.todaysPath(child, undefined, { nowMs: t + 2 * DAY }).stops.map((m) => m.key)).toEqual(keys);

    store.setConfig(child.id, { presetId: 'math-only' });
    const math = store.todaysPath(child, undefined, { nowMs: t + 2 * DAY });
    expect(math.stops[0]!.key).toBe(keys[0]);
    expect(math.done.has(keys[0]!)).toBe(true);
    expect(math.stops.slice(1).every((m) => m.subject === 'math')).toBe(true);
  });

  it('a replayed done stop lights no new stone; a game off the plan takes the first open stop', () => {
    const child = new Progress(memoryStore()).child;
    const store = new LearningSessionStore(memoryStore());
    const keys = store.todaysPath(child, undefined).stops.map((n) => n.key);
    const n = nodeOf(keys[0]!);
    store.recordClosed(child, won(n.worldId, n.kind, n.activityId), undefined, true);
    store.recordClosed(child, won(n.worldId, n.kind, n.activityId), undefined, true);
    expect(store.chapterProgress(child.id).done).toBe(1);
    const off = learningCatalog().find((m) => m.subject === 'math' && !keys.includes(m.key))!;
    store.recordClosed(child, won(off.worldId, off.kind, off.activityId), undefined, true);
    const path = store.todaysPath(child, undefined);
    expect(store.chapterProgress(child.id).done).toBe(2);
    expect(path.stops[1]!.key).toBe(off.key);
    expect(path.done.has(off.key)).toBe(true);
  });

  it("the lantern glows for a path the child hasn't opened, and stops once they have", () => {
    const child = new Progress(memoryStore()).child;
    const store = new LearningSessionStore(memoryStore());
    const t = 1_700_000_000_000;
    expect(store.pathIsNew(child.id, t)).toBe(true);
    expect(store.todaysPath(child, undefined, { nowMs: t }).fresh).toBe(true);
    expect(store.pathIsNew(child.id, t)).toBe(true);
    store.markPathSeen(child.id);
    expect(store.pathIsNew(child.id, t)).toBe(false);
    expect(store.todaysPath(child, undefined, { nowMs: t }).fresh).toBe(false);
    expect(store.pathIsNew(child.id, t + DAY)).toBe(true);
    store.startNewChapter(child.id);
    expect(store.pathIsNew(child.id, t)).toBe(true);
  });
});

describe('LearningSessionStore: the games that lit the stones', () => {
  it('records each trail win in order, forgets them on a new path, and ignores games outside the trail', () => {
    const child = new Progress(memoryStore()).child;
    const store = new LearningSessionStore(memoryStore());
    store.recordClosed(child, won('numbers', 'ten-frame'), undefined, true);
    store.recordClosed(child, won('letters', 'find-letter'), undefined, true);
    store.recordClosed(child, won('letters', 'letter-wheel'), undefined, false);
    expect(store.chapterProgress(child.id).games).toEqual([
      { worldId: 'numbers', kind: 'ten-frame' },
      { worldId: 'letters', kind: 'find-letter' },
    ]);
    store.startNewChapter(child.id);
    expect(store.chapterProgress(child.id).games).toEqual([]);
  });

  it('keeps them across a reload, and an older save without them still loads', () => {
    const child = new Progress(memoryStore()).child;
    const kv = memoryStore();
    const store = new LearningSessionStore(kv);
    store.recordClosed(child, won('numbers', 'ten-frame'), undefined, true);
    expect(new LearningSessionStore(kv).chapterProgress(child.id).games).toEqual([{ worldId: 'numbers', kind: 'ten-frame' }]);

    const old = JSON.parse(kv.getItem('kla.adaptive.v1')!);
    delete old[child.id].stoneGames;
    kv.setItem('kla.adaptive.v1', JSON.stringify(old));
    const reloaded = new LearningSessionStore(kv).chapterProgress(child.id);
    expect(reloaded.done).toBe(1);
    expect(reloaded.games).toEqual([]);
  });
});
