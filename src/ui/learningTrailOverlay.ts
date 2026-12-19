/**
 * Today's path: the child-facing sheet for the Adaptive Learning Trail
 * (ui-redo slice 4).
 *
 * Plain DOM overlay (like ParentArea) mounted inside `#game` below `#parent`
 * (z-index 18 vs 20) so the Grown-ups' gate always opens cleanly on top.
 *
 * What a child sees is pictures and spoken words, never things to read:
 * - 3 to 5 stepping stones. A done stone keeps the picture of the game that lit
 *   it, with a star sticker pressed on; the next stone glows with the next game.
 * - The next game as one big picture (tap it to hear its name again), its name
 *   spoken when it appears, one big green play button and a round "another"
 *   button with turning arrows.
 * - A cream chevron on the child's hand side goes back to play.
 * - A finished path: a lit lantern, the hearts earned as heart pictures, and
 *   the play button for a new path.
 * The grown-up details (which mix, how many minutes, time left) live behind
 * the gate in the Grown-ups' area, not here.
 *
 * A 750 ms stray-tap lockout after a win stops an excited double tap from
 * starting the next game. When a grown-up locks the device to the path the
 * chevron goes away and a padlock picture opens the Grown-ups' gate.
 */

import { type AreaLockStore } from '../core/areaLock';
import { gameNameLine, gamePicture } from '../core/gameList';
import { type LearningPresetId } from '../core/learningGraph';
import type { ScoredCandidate, SelectionResult } from '../core/learningEngine';
import type { LearningSessionStore } from '../core/learningSession';
import type { LadderRecord } from '../core/activities/letters/phonemeLadder';
import type { Progress } from '../core/progress';
import { Tones, type SoundGate } from '../core/sound';
import type { ActivityKind } from '../core/worlds';
import { STICKER_TEX } from '../scenes/stickers';
import { artUrl } from '../scenes/textures';

const STRAY_TAP_LOCK_MS = 750;

export interface LearningTrailDeps {
  progress: Progress;
  learning: LearningSessionStore;
  areaLock: AreaLockStore;
  sound: SoundGate;
  readLadder: (childId: string) => LadderRecord | undefined;
  launchGame: (candidate: ScoredCandidate) => void;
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
  const b = el('button', { type: 'button', className });
  b.setAttribute('aria-label', label);
  b.innerHTML = svg;
  return b;
}

const SVG = {
  play: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 11 L37 24 L17 37 Z" fill="currentColor" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/></svg>',
  another:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M37 18 A14 14 0 0 0 11 20"/><path d="M11 30 A14 14 0 0 0 37 28"/></g><path d="M38 9 L39 20 L28 19 Z M10 39 L9 28 L20 29 Z" fill="currentColor"/></svg>',
  chevron:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 19 L24 30 L35 19" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  padlock:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M15 22 V16 A9 9 0 0 1 33 16 V22" fill="none" stroke="currentColor" stroke-width="5"/><rect x="10" y="21" width="28" height="21" rx="5" fill="currentColor"/><circle cx="24" cy="31" r="3.5" fill="#fff6e3"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 L14.8 8.6 L21.4 9.3 L16.4 13.8 L17.9 20.4 L12 17 L6.1 20.4 L7.6 13.8 L2.6 9.3 L9.2 8.6 Z" fill="#ffd34d" stroke="#a8641a" stroke-width="1.6" stroke-linejoin="round"/></svg>',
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

export class LearningTrailOverlay {
  readonly root: HTMLDivElement;
  private visible = false;
  private skippedKeys: string[] = [];
  private currentResult: SelectionResult | null = null;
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
   * Resume elapsed session clock when returning to active trail. The clock only
   * steers which game comes next (a calm one near the end); it is never shown to
   * the child, the minutes are the grown-ups' detail.
   */
  resumeTimer(): void {
    if (this.activeTimerStart === null) {
      this.activeTimerStart = this.now();
    }
  }

  private remainingMs(): number | null {
    const child = this.deps.progress.child;
    const cfg = this.deps.learning.getConfig(child.id);
    if (cfg.sessionMinutes <= 0) return null;
    const live = this.activeTimerStart !== null ? Math.max(0, this.now() - this.activeTimerStart) : 0;
    return Math.max(0, cfg.sessionMinutes * 60_000 - (this.elapsedMs + live));
  }

  open(opts: OpenTrailOptions = {}): void {
    const child = this.deps.progress.child;
    if (opts.presetId) {
      this.deps.learning.setConfig(child.id, { presetId: opts.presetId });
    }
    this.skippedKeys = [];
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
    this.render();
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

  /** Say a game's name; the name under its picture is the words for a child who can't hear it. */
  private sayName(kind: ActivityKind): void {
    const id = gameNameLine(kind);
    this.markState('trailSaid', id);
    this.deps.say?.(id);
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

  /** The stepping stones: done ones keep their game's picture with a star sticker, the next one glows. */
  private stones(goal: number, done: number, next: ScoredCandidate | null): HTMLElement {
    const games = this.deps.learning.chapterProgress(this.deps.progress.child.id).games;
    const offset = done - games.length; // older saves: the first stones have no game recorded
    const kids: HTMLElement[] = [];
    for (let i = 0; i < goal; i++) {
      const isDone = i < done;
      const isNext = !isDone && i === done && next !== null;
      const stone = el('li', { className: `lt-stone${isDone ? ' is-done' : ''}${isNext ? ' is-current' : ''}` });
      const game = isDone ? games[i - offset] : isNext ? { kind: next!.node.kind, worldId: next!.node.worldId } : undefined;
      const url = game ? pictureUrl(game.kind, game.worldId) : '';
      if (url) stone.append(el('img', { className: 'lt-stone-art', src: url, alt: '', draggable: false }));
      if (isDone) {
        const seal = el('span', { className: 'lt-stone-star' });
        seal.innerHTML = SVG.star;
        stone.append(seal);
      }
      stone.setAttribute('aria-label', isDone ? `Stone ${i + 1}, done` : isNext ? `Stone ${i + 1}, next` : `Stone ${i + 1}`);
      kids.push(stone);
      if (i < goal - 1) {
        const link = el('li', { className: `lt-stone-link${isDone ? ' is-done' : ''}` });
        link.setAttribute('aria-hidden', 'true');
        kids.push(link);
      }
    }
    const list = el('ol', { className: 'lt-stones' }, ...kids);
    list.setAttribute('aria-label', `${done} of ${goal} stones`);
    return list;
  }

  private render(): void {
    const child = this.deps.progress.child;
    const presetId = this.activePresetId();
    const chapter = this.deps.learning.chapterProgress(child.id);
    const goal = chapter.goal;
    const locked = this.isLockedToTrail();
    const done = this.chapterDoneBanner ? goal : Math.min(goal, chapter.done);
    this.markState('trailStones', `${done}/${goal}`);
    this.markState('trailLocked', locked ? '1' : '0');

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
      this.currentResult = null;
      this.markState('trailPick', null);
      sheetKids.push(this.stones(goal, done, null));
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
        this.skippedKeys = [];
        this.render();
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
      const res = this.deps.learning.recommend(child, this.deps.readLadder(child.id), {
        nowMs: this.now(),
        subjectBias: null,
        excludeKeys: this.skippedKeys,
        remainingMs: this.remainingMs(),
        presetOverride: presetId,
      });
      this.currentResult = res;
      const pick = res.pick;
      sheetKids.push(this.stones(goal, done, pick));
      this.markState('trailView', 'next');
      this.markState('trailPick', pick ? pick.node.key : null);

      if (pick) {
        const url = pictureUrl(pick.node.kind, pick.node.worldId);
        const art = pictureButton('lt-next-art', pick.node.name, '');
        if (url) art.append(el('img', { src: url, alt: '', draggable: false }));
        const hear = el('span', { className: 'lt-hear-mark' });
        hear.innerHTML = SVG.speaker;
        art.append(hear);
        art.dataset.trailHear = '1';
        art.addEventListener('click', () => {
          if (this.isStrayTapLocked()) return;
          this.sayName(pick.node.kind);
          art.classList.remove('is-heard');
          void art.offsetWidth;
          art.classList.add('is-heard');
        });

        const another = pictureButton('lt-another-btn', 'Another game', SVG.another);
        another.dataset.trailSteer = 'another';
        another.addEventListener('click', () => {
          if (this.isStrayTapLocked()) return;
          this.deps.sound.play(Tones.tap);
          if (this.currentResult?.pick) {
            this.skippedKeys.push(this.currentResult.pick.node.key);
            if (this.skippedKeys.length >= Math.max(1, this.currentResult.poolSize - 1)) {
              this.skippedKeys = [this.currentResult.pick.node.key];
            }
          }
          this.render();
        });

        const play = pictureButton('lt-play-btn', 'Play', SVG.play);
        play.dataset.trailPlay = pick.node.key;
        play.addEventListener('click', () => {
          if (this.isStrayTapLocked()) return;
          this.deps.sound.play(Tones.tap);
          this.hideForActivity();
          this.deps.launchGame(pick);
        });

        sheetKids.push(
          el(
            'div',
            { className: 'lt-next' },
            art,
            el('p', { className: 'lt-game-title', textContent: pick.node.name }),
            el('div', { className: 'lt-actions' }, another, play),
          ),
        );
        this.sayName(pick.node.kind);
      }
      if (!locked) sheetKids.push(this.chevron(() => this.close()));
    }

    const sheet = el('div', { className: `lt-card lt-hand-${child.hand === 'left' ? 'left' : 'right'}` }, ...sheetKids);
    // A redraw replaces every button: for a keyboard, focus goes to the same kind of button again (or play, or the first).
    const was = typeof document !== 'undefined' && this.root.contains(document.activeElement) ? (document.activeElement as HTMLElement).classList[0] : undefined;
    this.root.replaceChildren(sheet);
    if (this.keys) {
      const target = (was ? this.root.querySelector<HTMLElement>(`button.${was}`) : null) ?? this.root.querySelector<HTMLElement>('.lt-play-btn') ?? this.root.querySelector<HTMLElement>('button');
      target?.focus({ preventScroll: true });
    }
  }
}
