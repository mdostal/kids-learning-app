import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AreaLockStore } from '../../src/core/areaLock';
import { LearningSessionStore, type ActivityClosed } from '../../src/core/learningSession';
import { Progress } from '../../src/core/progress';
import type { SoundGate } from '../../src/core/sound';
import { LearningTrailOverlay } from '../../src/ui/learningTrailOverlay';

/**
 * Today's path (ui-redo slice 4): the child's sheet is pictures and spoken
 * words. No timer, no preset name, no steer words; a done stone keeps its
 * game's picture with a star pressed on; a chevron on the hand side goes back.
 */

function memoryStore() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

function won(worldId: string, kind: ActivityClosed['kind']): ActivityClosed {
  return { worldId, activityId: kind, kind, earned: true, durationMs: 60_000, rounds: ['first', 'first', 'first'], firstCount: 3, hintCount: 0, glowCount: 0, fromTrail: true };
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
    expect(qa('[data-trail-steer]').map((b) => b.dataset.trailSteer)).toEqual(['another']);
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
    expect(q('.lt-another-btn')!.getAttribute('aria-label')).toBe('Another game');
  });

  it("says the next game's name when it appears, and again when its picture is tapped; the name is written under it too", () => {
    s.trail.open();
    expect(s.host.dataset.trailPick).toBeTruthy();
    expect(s.say).toHaveBeenCalledTimes(1);
    expect(s.host.dataset.trailSaid).toMatch(/^games\.name\./);
    expect(q('.lt-game-title')!.textContent).toBe(q('.lt-next-art')!.getAttribute('aria-label'));
    q('.lt-next-art')!.click();
    expect(s.say).toHaveBeenCalledTimes(2);
  });

  it('the play button starts the game and hides the sheet', () => {
    s.trail.open();
    q('.lt-play-btn')!.click();
    expect(s.launchGame).toHaveBeenCalledTimes(1);
    expect(s.host.dataset.trail).toBe('playing');
  });

  it('"another" shows a different game', () => {
    s.trail.open();
    const first = s.host.dataset.trailPick;
    q('.lt-another-btn')!.click();
    expect(s.host.dataset.trailPick).not.toBe(first);
  });

  it('the chevron sits on the hand side and goes back to play', () => {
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
  });

  it('done stones keep their game picture with a star sticker; the next stone glows', () => {
    s.learning.recordClosed(s.progress.child, won('numbers', 'ten-frame'), undefined, true, s.clock.t);
    s.trail.open();
    const stones = qa('.lt-stone');
    expect(stones.length).toBe(4); // a 10-minute path
    expect(s.host.dataset.trailStones).toBe('1/4');
    expect(stones[0].classList.contains('is-done')).toBe(true);
    expect(stones[0].querySelector('.lt-stone-star svg')).not.toBeNull();
    expect(stones[0].querySelector('img')).not.toBeNull();
    expect(stones[1].classList.contains('is-current')).toBe(true);
    expect(stones[2].querySelector('.lt-stone-star')).toBeNull();
  });

  it('a finished path lights the lantern and shows the hearts as pictures; play starts a new path', () => {
    for (let i = 0; i < 4; i++) s.learning.recordClosed(s.progress.child, won('numbers', 'ten-frame'), undefined, true, s.clock.t);
    s.trail.open({ chapterCompleted: true, earnedBonusHearts: 2 });
    expect(s.host.dataset.trailView).toBe('done');
    expect(qa('.lt-heart svg').length).toBe(2);
    expect(qa('.lt-stone.is-done').length).toBe(4);
    expect(q('.lt-celebrate')!.textContent?.trim()).toBe('');
    q('[data-trail-next-chapter]')!.click();
    expect(s.host.dataset.trailView).toBe('next');
    expect(s.host.dataset.trailStones).toBe('0/4');
  });

  it('after a win, a quick second tap does nothing (stray-tap lockout)', () => {
    s.trail.open({ justWon: true });
    q('.lt-play-btn')!.click();
    expect(s.launchGame).not.toHaveBeenCalled();
    s.clock.t += 800;
    q('.lt-play-btn')!.click();
    expect(s.launchGame).toHaveBeenCalledTimes(1);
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
    expect(s.host.dataset.trail).toBe('open');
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
