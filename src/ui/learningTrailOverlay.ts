/**
 * Today's path: the child-facing sheet for the Adaptive Learning Trail
 * (ui-redo slice 4; made to explain itself in triage t-035).
 *
 * Plain DOM overlay (like ParentArea) mounted inside `#game` below `#parent`
 * (z-index 18 vs 20) so the Grown-ups' gate always opens cleanly on top.
 *
 * What a child sees is pictures and spoken words, never things to read:
 * - The guide at the top, saying what this is the first time a path is opened
 *   ("Here's today's adventure! Pick a stop, or follow the lantern."); tap the
 *   guide to hear it again. The caption bar shows the words when it is on.
 * - Today's 3 to 5 stops in a row (src/core/todaysPath.ts plans them, varied
 *   across places and subjects): each is the place's own signpost picture with
 *   the game's sticker on it and a star slot under it. A done stop has its star.
 *   A little lantern hangs over the stop it suggests (the first one not done).
 * - Tapping a stop picks it: the guide says its name, the name is written under
 *   the row, and the big green play button starts it. Tapping the picked stop
 *   again starts it too. Nothing starts until the child taps.
 * - A cream chevron on the child's hand side (or a tap on the dark around the
 *   sheet) goes back to play.
 * - A finished path: a lit lantern, the hearts earned as heart pictures, and
 *   the play button for a new path.
 * The grown-up details (which mix, how many minutes, time left) live behind
 * the gate in the Grown-ups' area, not here.
 *
 * A 750 ms stray-tap lockout after a win stops an excited double tap from
 * starting the next game. When a grown-up locks the device to the path the
 * chevron goes away and a padlock picture opens the Grown-ups' gate.
 */

import { line } from '../content';
import { type AreaLockStore } from '../core/areaLock';
import { gameNameLine, gamePicture } from '../core/gameList';
import { LANTERN_ASSET_ROOT } from '../core/lantern/assets';
import type { Visitor } from '../core/lantern/homeMap';
import { spotForActivity } from '../core/lantern/signRooms';
import { type LearningNode, type LearningPresetId } from '../core/learningGraph';
import type { ScoredCandidate } from '../core/learningEngine';
import type { LearningSessionStore, TodaysPath } from '../core/learningSession';
import type { LadderRecord } from '../core/activities/letters/phonemeLadder';
import type { Progress } from '../core/progress';
import { Tones, type SoundGate } from '../core/sound';
import type { ActivityKind } from '../core/worlds';
import { STICKER_TEX } from '../scenes/stickers';
import { artUrl } from '../scenes/textures';

const STRAY_TAP_LOCK_MS = 750;
/** What the guide says the first time a new path is opened. */
export const PATH_HELLO_LINE = line('lantern.path.hello');

export interface LearningTrailDeps {
  progress: Progress;
  learning: LearningSessionStore;
  areaLock: AreaLockStore;
  /** Who is looking for a game: a stop shows the sign its game is at for this child (ow-14). */
  visitor: () => Visitor;
  sound: SoundGate;
  readLadder: (childId: string) => LadderRecord | undefined;
  /** Start a stop's game (only ever after the child taps it, or play). */
  launchGame: (candidate: Pick<ScoredCandidate, 'node'>) => void;
  openParent: () => void;
  /** Speak a line by id (the guide's voice). Returns false while muted or before the first tap. */
  say?: (lineId: string) => boolean;
  onVisibilityChange?: (open: boolean) => void;
  now?: () => number;
}

export interface OpenTrailOptions {
  presetId?: LearningPresetId;
  justWon?: boolean;
  chapterCompleted?: boolean;
  earnedBonusHearts?: number;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

/** A picture button: no words on it, its name for screen readers. */
function pictureButton(className: string, label: string, svg: string): HTMLButtonElement {
  // mt-press: the squeeze under the finger (motion.css), still under reduced motion and Calm.
  const b = el('button', { type: 'button', className: `${className} mt-press` });
  b.setAttribute('aria-label', label);
  b.innerHTML = svg;
  return b;
}

const SVG = {
  play: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 11 L37 24 L17 37 Z" fill="currentColor" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/></svg>',
  chevron:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 19 L24 30 L35 19" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  padlock:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M15 22 V16 A9 9 0 0 1 33 16 V22" fill="none" stroke="currentColor" stroke-width="5"/><rect x="10" y="21" width="28" height="21" rx="5" fill="currentColor"/><circle cx="24" cy="31" r="3.5" fill="#fff6e3"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 L14.8 8.6 L21.4 9.3 L16.4 13.8 L17.9 20.4 L12 17 L6.1 20.4 L7.6 13.8 L2.6 9.3 L9.2 8.6 Z" fill="#ffd34d" stroke="#a8641a" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  starSlot:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 L14.8 8.6 L21.4 9.3 L16.4 13.8 L17.9 20.4 L12 17 L6.1 20.4 L7.6 13.8 L2.6 9.3 L9.2 8.6 Z" fill="#f3e4c4" stroke="#a88b5e" stroke-width="1.6" stroke-dasharray="2.4 1.8" stroke-linejoin="round"/></svg>',
  heart:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 C5 15.5 2.5 12.2 2.5 8.6 A4.6 4.6 0 0 1 12 6.4 A4.6 4.6 0 0 1 21.5 8.6 C21.5 12.2 19 15.5 12 20.5 Z" fill="#e2475b" stroke="#8c1f2e" stroke-width="1.4"/></svg>',
  speaker:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9 H8 L13 5 V19 L8 15 H4 Z" fill="currentColor"/><path d="M16 9 A4 4 0 0 1 16 15 M18.5 6.5 A7.5 7.5 0 0 1 18.5 17.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  lantern:
    '<svg viewBox="0 0 120 140" aria-hidden="true"><path d="M60 6 V20" stroke="#5a3a1c" stroke-width="5" stroke-linecap="round"/><rect x="40" y="18" width="40" height="10" rx="4" fill="#7a4b25"/><ellipse cx="60" cy="72" rx="46" ry="44" fill="#d8402e" stroke="#7a1f14" stroke-width="4"/><path d="M60 28 C40 48 40 96 60 116 M60 28 C80 48 80 96 60 116 M18 72 H102" fill="none" stroke="#ffcf6b" stroke-width="3" opacity="0.8"/><ellipse cx="60" cy="72" rx="20" ry="28" fill="#ffd34d" opacity="0.55"/><rect x="42" y="112" width="36" height="10" rx="4" fill="#7a4b25"/><path d="M52 122 V136 M60 122 V138 M68 122 V136" stroke="#ffcf6b" stroke-width="3" stroke-linecap="round"/></svg>',
};

/** The sticker picture for a game, or '' when its art isn't packed. */
function pictureUrl(kind: ActivityKind, worldId: string): string {
  try {
    return artUrl(STICKER_TEX[gamePicture(kind, worldId)]);
  } catch {
    return '';
  }
}

/** The painted signpost a game is at for this child (the one standing on the home map), or '' for a place with none. */
export function signUrl(worldId: string, activityId: string, who: Visitor): string {
  const spot = spotForActivity(worldId, activityId, who);
  return spot ? `${LANTERN_ASSET_ROOT}signs/${spot.id}.webp` : '';
}

export class LearningTrailOverlay {
  readonly root: HTMLDivElement;
  private visible = false;
  /** The stop the child picked (its key), or null for the lantern's own pick. */
  private picked: string | null = null;
  /** The stop whose star was just won (it pops in). */
  private justDone: string | null = null;
  private lockedUntil = 0;
  private chapterDoneBanner = false;
  private bonusHeartsShown = 0;
  /** Elapsed active play ms within the current trail session (paused when hidden or in Parent Area). */
  private elapsedMs = 0;
  private activeTimerStart: number | null = null;
  private readonly now: () => number;
  /** A keyboard or a screen reader is in use here (the path was opened from a page mirror, or a key was pressed on it): focus follows the sheet. */
  private keys = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly deps: LearningTrailDeps,
  ) {
    this.now = deps.now ?? (() => Date.now());
    this.root = el('div', { id: 'learning-trail', hidden: true });
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', "Today's path");
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove']) {
      this.root.addEventListener(type, (e) => e.stopPropagation());
    }
    this.host.append(this.root);
    this.root.addEventListener('keydown', () => {
      this.keys = true;
    });
    // A tap on the dark around the sheet goes back to play, like the chevron.
    this.root.addEventListener('click', (e) => {
      if (e.target !== this.root || this.isLockedToTrail() || this.isStrayTapLocked() || !this.visible) return;
      this.deps.sound.play(Tones.tap);
      if (this.chapterDoneBanner) this.deps.learning.startNewChapter(this.deps.progress.child.id);
      this.close();
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.pauseTimer();
        else if (this.visible) this.resumeTimer();
      });
    }
  }

  get isOpen(): boolean {
    return this.visible;
  }

  /** Pause elapsed session clock (called when Parent Area opens or tab goes to background). */
  pauseTimer(): void {
    if (this.activeTimerStart !== null) {
      this.elapsedMs += Math.max(0, this.now() - this.activeTimerStart);
      this.activeTimerStart = null;
    }
  }

  /**
   * Resume elapsed session clock when returning to active trail. The clock is
   * never shown to the child (the minutes are the grown-ups' detail); the
   * path's length comes from the minutes the grown-ups set.
   */
  resumeTimer(): void {
    if (this.activeTimerStart === null) {
      this.activeTimerStart = this.now();
    }
  }

  open(opts: OpenTrailOptions = {}): void {
    const child = this.deps.progress.child;
    if (opts.presetId) {
      this.deps.learning.setConfig(child.id, { presetId: opts.presetId });
    }
    this.picked = null;
    this.chapterDoneBanner = Boolean(opts.chapterCompleted);
    this.bonusHeartsShown = opts.earnedBonusHearts ?? 0;

    if (opts.justWon) {
      this.lockedUntil = this.now() + STRAY_TAP_LOCK_MS;
    } else {
      this.lockedUntil = 0;
    }

    // Opened from the lantern's page mirror (ui-redo slice 5): focus goes into the sheet, not back to the page's body.
    if (typeof document !== 'undefined' && document.activeElement?.closest?.('#a11y-mirrors')) this.keys = true;
    this.visible = true;
    this.root.hidden = false;
    this.host.dataset.trail = 'open';
    this.resumeTimer();
    this.deps.onVisibilityChange?.(true);
    let path = this.path();
    if (!this.chapterDoneBanner && path.next === null) {
      // Every stop has its star but the path was put away before its party: a new path.
      this.deps.learning.startNewChapter(child.id);
      path = this.path();
    }
    this.justDone = opts.justWon ? this.lastDoneKey(path) : null;
    this.render(path);
    this.justDone = null; // the star pops in once, not again on the next redraw
    // The first look at a new path: the guide says what it is. After that, the stop the lantern points to.
    if (!this.chapterDoneBanner) {
      if (path.fresh) this.say(PATH_HELLO_LINE);
      else if (path.next) this.sayName(path.next.kind);
    }
    this.deps.learning.markPathSeen(child.id);
  }

  /** Hide the overlay without discarding session progress (e.g. while an activity is running). */
  hideForActivity(): void {
    this.visible = false;
    this.root.hidden = true;
    this.host.dataset.trail = 'playing';
  }

  /** Fully close the Learning Trail and return to the village (ignored if locked to Learning Trail). */
  close(): void {
    if (this.isLockedToTrail()) return;
    this.pauseTimer();
    this.visible = false;
    this.root.hidden = true;
    this.root.replaceChildren();
    this.host.dataset.trail = 'closed';
    this.keys = false;
    this.deps.onVisibilityChange?.(false);
  }

  /** Force-close (used when Parent Area clears lock or jumps elsewhere). */
  forceClose(): void {
    this.pauseTimer();
    this.visible = false;
    this.root.hidden = true;
    this.root.replaceChildren();
    this.host.dataset.trail = 'closed';
    this.deps.onVisibilityChange?.(false);
  }

  private isLockedToTrail(): boolean {
    return this.deps.areaLock.lock?.kind === 'learning';
  }

  private activePresetId(): LearningPresetId {
    const lock = this.deps.areaLock.lock;
    if (lock?.kind === 'learning') return lock.presetId;
    return this.deps.learning.getConfig(this.deps.progress.child.id).presetId;
  }

  private isStrayTapLocked(): boolean {
    return this.now() < this.lockedUntil;
  }

  private markState(key: string, value: string | null): void {
    if (value === null) delete this.host.dataset[key];
    else this.host.dataset[key] = value;
  }

  private say(lineId: string): void {
    this.markState('trailSaid', lineId);
    this.deps.say?.(lineId);
  }

  /** Say a game's name; the name under the row is the words for a child who can't hear it. */
  private sayName(kind: ActivityKind): void {
    this.say(gameNameLine(kind));
  }

  private path(): TodaysPath {
    const child = this.deps.progress.child;
    return this.deps.learning.todaysPath(child, this.deps.readLadder(child.id), { nowMs: this.now(), presetOverride: this.activePresetId() });
  }

  /** The stop whose star came last (the game the child just won). */
  private lastDoneKey(path: TodaysPath): string | null {
    const games = this.deps.learning.chapterProgress(this.deps.progress.child.id).games;
    const last = games[games.length - 1];
    if (!last) return null;
    return path.stops.find((n) => path.done.has(n.key) && n.worldId === last.worldId && n.kind === last.kind)?.key ?? null;
  }

  /** The stop that play starts: the child's pick, else the lantern's. */
  private chosen(path: TodaysPath): LearningNode | null {
    const picked = this.picked ? path.stops.find((n) => n.key === this.picked && !path.done.has(n.key)) : undefined;
    return picked ?? path.next;
  }

  private start(node: LearningNode): void {
    this.deps.sound.play(Tones.tap);
    this.hideForActivity();
    this.deps.launchGame({ node });
  }

  private chevron(onBack: () => void): HTMLButtonElement {
    const hand = this.deps.progress.child.hand === 'left' ? 'left' : 'right';
    const b = pictureButton(`lt-chevron lt-chevron-${hand}`, 'Back to play', SVG.chevron);
    b.dataset.trailClose = '1';
    b.addEventListener('click', () => {
      if (this.isStrayTapLocked()) return;
      this.deps.sound.play(Tones.tap);
      onBack();
    });
    return b;
  }

  /**
   * Today's stops in a row: each the place's signpost with the game's sticker on
   * it and a star slot under it. A done stop has its star; the lantern hangs over
   * the stop it suggests; the picked stop is ringed.
   */
  private stops(path: TodaysPath, chosen: LearningNode | null, allDone: boolean): HTMLElement {
    const kids: HTMLElement[] = [];
    path.stops.forEach((node, i) => {
      const isDone = allDone || path.done.has(node.key);
      const isNext = !isDone && path.next?.key === node.key;
      const isPicked = !isDone && chosen?.key === node.key;
      const cls = ['lt-stop', isDone ? 'is-done' : '', isNext ? 'is-next' : '', isPicked ? 'is-picked' : '', node.key === this.justDone ? 'is-new-star' : ''].filter(Boolean).join(' ');
      const b = pictureButton(cls, `${node.name}${isDone ? ', done' : ''}`, '');
      b.dataset.trailStop = node.key;
      b.dataset.trailPlace = node.worldId;
      b.dataset.trailKind = node.kind;
      if (isPicked) b.setAttribute('aria-pressed', 'true');
      if (isNext) {
        const lamp = el('span', { className: 'lt-stop-lantern' });
        lamp.innerHTML = SVG.lantern;
        b.append(lamp);
      }
      const sign = signUrl(node.worldId, node.activityId, this.deps.visitor());
      const game = pictureUrl(node.kind, node.worldId);
      const frame = el('span', { className: 'lt-stop-pic' });
      if (sign) frame.append(el('img', { className: 'lt-stop-sign', src: sign, alt: '', draggable: false }));
      if (game) frame.append(el('img', { className: sign ? 'lt-stop-game' : 'lt-stop-sign', src: game, alt: '', draggable: false }));
      b.append(frame);
      const star = el('span', { className: 'lt-stop-star' });
      star.innerHTML = isDone ? SVG.star : SVG.starSlot;
      b.append(star);
      b.addEventListener('click', () => {
        if (this.isStrayTapLocked()) return;
        if (isDone) {
          // A done stop: hear its name, see its star again; it doesn't start.
          this.sayName(node.kind);
          star.classList.remove('is-heard');
          void star.offsetWidth;
          star.classList.add('is-heard');
          return;
        }
        if (this.chosen(path)?.key === node.key && this.picked === node.key) {
          this.start(node);
          return;
        }
        this.deps.sound.play(Tones.tap);
        this.picked = node.key;
        this.render(path);
        this.sayName(node.kind);
      });
      kids.push(el('li', { className: 'lt-stop-slot' }, b));
      if (i < path.stops.length - 1) {
        // The path between two stops is gold once both have their stars.
        const both = isDone && (allDone || path.done.has(path.stops[i + 1]!.key));
        const link = el('li', { className: `lt-stone-link${both ? ' is-done' : ''}` });
        link.setAttribute('aria-hidden', 'true');
        kids.push(link);
      }
    });
    const done = allDone ? path.stops.length : path.done.size;
    const list = el('ol', { className: 'lt-stops' }, ...kids);
    list.dataset.count = String(path.stops.length);
    list.setAttribute('aria-label', `${done} of ${path.stops.length} stops done`);
    return list;
  }

  /** The guide at the top of the sheet: tap to hear what today's path is. */
  private guide(): HTMLButtonElement {
    const b = pictureButton('lt-guide', 'Hear it again', '');
    b.dataset.trailGuide = '1';
    const face = el('span', { className: 'lt-guide-face' });
    face.style.backgroundImage = `url("${LANTERN_ASSET_ROOT}plush/lantern.webp")`;
    const mark = el('span', { className: 'lt-hear-mark' });
    mark.innerHTML = SVG.speaker;
    b.append(face, mark);
    b.addEventListener('click', () => {
      if (this.isStrayTapLocked()) return;
      this.say(PATH_HELLO_LINE);
      b.classList.remove('is-heard');
      void b.offsetWidth;
      b.classList.add('is-heard');
    });
    return b;
  }

  private render(path: TodaysPath = this.path()): void {
    const child = this.deps.progress.child;
    const goal = path.goal;
    const locked = this.isLockedToTrail();
    const done = this.chapterDoneBanner ? goal : Math.min(goal, path.done.size);
    this.markState('trailStones', `${done}/${goal}`);
    this.markState('trailLocked', locked ? '1' : '0');
    this.markState('trailStops', path.stops.map((n) => n.key).join(' '));
    this.markState('trailNext', path.next?.key ?? null);

    const sheetKids: HTMLElement[] = [];
    if (locked) {
      // Locked to the path: no way out for the child, a padlock picture for the grown-up.
      const parentBtn = pictureButton('lt-parent-btn', 'Grown-ups', SVG.padlock);
      parentBtn.dataset.trailParent = '1';
      parentBtn.addEventListener('click', () => {
        this.deps.sound.play(Tones.tap);
        this.pauseTimer();
        this.deps.openParent();
      });
      sheetKids.push(parentBtn);
    }

    if (this.chapterDoneBanner) {
      this.markState('trailPick', null);
      sheetKids.push(this.stops(path, null, true));
      const hearts = this.bonusHeartsShown > 0 ? this.bonusHeartsShown : 2;
      const heartRow = el('div', { className: 'lt-hearts' });
      heartRow.setAttribute('aria-label', `${hearts} hearts`);
      for (let i = 0; i < hearts; i++) {
        const h = el('span', { className: 'lt-heart' });
        h.innerHTML = SVG.heart;
        heartRow.append(h);
      }
      const lantern = el('div', { className: 'lt-celebrate-lantern' });
      lantern.innerHTML = SVG.lantern;
      const newPath = pictureButton('lt-play-btn', 'New path', SVG.play);
      newPath.dataset.trailNextChapter = '1';
      newPath.addEventListener('click', () => {
        if (this.isStrayTapLocked()) return;
        this.deps.sound.play(Tones.tap);
        this.deps.learning.startNewChapter(child.id);
        this.elapsedMs = 0;
        this.activeTimerStart = this.now();
        this.chapterDoneBanner = false;
        this.picked = null;
        this.justDone = null;
        const next = this.path();
        this.render(next);
        this.say(PATH_HELLO_LINE);
        this.deps.learning.markPathSeen(child.id);
      });
      sheetKids.push(el('div', { className: 'lt-celebrate' }, lantern, heartRow, newPath));
      this.markState('trailView', 'done');
      if (!locked) {
        sheetKids.push(
          this.chevron(() => {
            this.deps.learning.startNewChapter(child.id);
            this.close();
          }),
        );
      }
    } else {
      const chosen = this.chosen(path);
      sheetKids.push(this.guide());
      sheetKids.push(this.stops(path, chosen, false));
      this.markState('trailView', 'next');
      this.markState('trailPick', chosen ? chosen.key : null);
      if (chosen) {
        const play = pictureButton('lt-play-btn', 'Play', SVG.play);
        play.dataset.trailPlay = chosen.key;
        play.addEventListener('click', () => {
          if (this.isStrayTapLocked()) return;
          this.start(chosen);
        });
        sheetKids.push(el('div', { className: 'lt-next' }, el('p', { className: 'lt-game-title', textContent: chosen.name }), play));
      }
      if (!locked) sheetKids.push(this.chevron(() => this.close()));
    }

    const sheet = el('div', { className: `lt-card lt-hand-${child.hand === 'left' ? 'left' : 'right'}` }, ...sheetKids);
    // A redraw replaces every button: for a keyboard, focus goes to the same kind of button again (or play, or the first).
    const active = typeof document !== 'undefined' && this.root.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    const was = active?.dataset.trailStop ? `[data-trail-stop="${active.dataset.trailStop}"]` : active ? `button.${active.classList[0]}` : null;
    this.root.replaceChildren(sheet);
    if (this.keys) {
      const target = (was ? this.root.querySelector<HTMLElement>(was) : null) ?? this.root.querySelector<HTMLElement>('.lt-play-btn') ?? this.root.querySelector<HTMLElement>('button');
      target?.focus({ preventScroll: true });
    }
  }
}
