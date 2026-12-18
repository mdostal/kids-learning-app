/**
 * Cozy storybook child UX for the Adaptive Learning Trail.
 *
 * Plain DOM overlay (like ParentArea) mounted inside `#game` below `#parent`
 * (z-index 18 vs 20) so the Grown-ups' gate always opens cleanly on top.
 *
 * Features:
 * - 3–5 glowing stepping stones per chapter (gold stars + pulsing lantern)
 * - Recommended game card with sticker art, world pill, and big "Play Next" CTA
 * - Minimal 1-tap Child Steer (More Reading / More Math / Another)
 * - 750 ms post-win stray-tap lockout so excited double-taps don't misfire
 * - Chapter Completion celebration awarding +2 Cozy Shop Hearts (`trail-keepsake`)
 * - Parent-Locked Trail mode (`areaLock.lock?.kind === 'learning'`) hides the
 *   Village exit button while keeping a subtle top-right Grown-ups padlock.
 */

import { worldLabel, type AreaLockStore } from '../core/areaLock';
import { gamePicture } from '../core/gameList';
import { findPreset, type LearningPresetId, type LearningSubject } from '../core/learningGraph';
import type { ScoredCandidate, SelectionResult } from '../core/learningEngine';
import { stonesPerChapter, type LearningSessionStore } from '../core/learningSession';
import type { LadderRecord } from '../core/activities/letters/phonemeLadder';
import type { Progress } from '../core/progress';
import { Tones, type SoundGate } from '../core/sound';
import { STICKER_TEX } from '../scenes/stickers';
import { artUrl } from '../scenes/textures';

const STRAY_TAP_LOCK_MS = 750;

const SUBJECT_BADGE: Record<LearningSubject, { icon: string; label: string; color: string }> = {
  read: { icon: '📖', label: 'Reading', color: '#9c2d5e' },
  math: { icon: '🔢', label: 'Math', color: '#1b6d9c' },
  write: { icon: '✏️', label: 'Writing', color: '#8f5217' },
  explore: { icon: '🌿', label: 'Explore', color: '#2b7a4b' },
  play: { icon: '✨', label: 'Cozy Breather', color: '#6b4c9a' },
  holidays: { icon: '🏮', label: 'Holidays', color: '#b44825' },
};

export interface LearningTrailDeps {
  progress: Progress;
  learning: LearningSessionStore;
  areaLock: AreaLockStore;
  sound: SoundGate;
  readLadder: (childId: string) => LadderRecord | undefined;
  launchGame: (candidate: ScoredCandidate) => void;
  openParent: () => void;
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

function formatMinutesLeft(ms: number): string {
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  return `${mins} min left`;
}

export class LearningTrailOverlay {
  readonly root: HTMLDivElement;
  private visible = false;
  private subjectBias: LearningSubject | null = null;
  private skippedKeys: string[] = [];
  private currentResult: SelectionResult | null = null;
  private lockedUntil = 0;
  private chapterDoneBanner = false;
  private bonusHeartsShown = 0;
  /** Elapsed active play ms within the current trail session (paused when hidden or in Parent Area). */
  private elapsedMs = 0;
  private activeTimerStart: number | null = null;
  private timerTickId: number | null = null;
  private readonly now: () => number;

  constructor(
    private readonly host: HTMLElement,
    private readonly deps: LearningTrailDeps,
  ) {
    this.now = deps.now ?? (() => Date.now());
    this.root = el('div', { id: 'learning-trail', hidden: true });
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Learning Trail');
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove']) {
      this.root.addEventListener(type, (e) => e.stopPropagation());
    }
    this.host.append(this.root);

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
    if (this.timerTickId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timerTickId);
      this.timerTickId = null;
    }
  }

  /** Resume elapsed session clock when returning to active trail. */
  resumeTimer(): void {
    if (this.activeTimerStart === null) {
      this.activeTimerStart = this.now();
    }
    if (this.timerTickId === null && typeof window !== 'undefined') {
      this.timerTickId = window.setInterval(() => {
        if (this.visible && !this.chapterDoneBanner) this.updateTimerPill();
      }, 15_000);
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
    this.subjectBias = null;
    this.chapterDoneBanner = Boolean(opts.chapterCompleted);
    this.bonusHeartsShown = opts.earnedBonusHearts ?? 0;

    if (opts.justWon) {
      this.lockedUntil = this.now() + STRAY_TAP_LOCK_MS;
    } else {
      this.lockedUntil = 0;
    }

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

  private updateTimerPill(): void {
    const pill = this.root.querySelector<HTMLElement>('.lt-timer-pill');
    if (!pill) return;
    const rem = this.remainingMs();
    if (rem === null) {
      pill.hidden = true;
    } else {
      pill.hidden = false;
      pill.textContent = rem <= 0 ? 'Wrapping up ✨' : `⏱ ${formatMinutesLeft(rem)}`;
    }
  }

  private pickImageUrl(candidate: ScoredCandidate): string {
    const art = gamePicture(candidate.node.kind, candidate.node.worldId);
    const tex = STICKER_TEX[art];
    try {
      return artUrl(tex);
    } catch {
      return '';
    }
  }

  private render(): void {
    const child = this.deps.progress.child;
    const presetId = this.activePresetId();
    const preset = findPreset(presetId);
    const cfg = this.deps.learning.getConfig(child.id);
    const chapter = this.deps.learning.chapterProgress(child.id);
    const goal = stonesPerChapter(cfg.sessionMinutes);
    const locked = this.isLockedToTrail();
    const rem = this.remainingMs();

    // ── Header row ──
    const presetBadge = el('span', { className: 'lt-pill lt-preset-pill', textContent: `${preset.icon} ${preset.label}` });
    const timerBadge = el('span', {
      className: 'lt-pill lt-timer-pill',
      textContent: rem === null ? '' : rem <= 0 ? 'Wrapping up ✨' : `⏱ ${formatMinutesLeft(rem)}`,
    });
    timerBadge.hidden = rem === null;

    const rightControls: HTMLElement[] = [];
    if (locked) {
      const parentBtn = el('button', {
        type: 'button',
        className: 'lt-icon-btn lt-parent-btn',
        textContent: '🔒 Grown-ups',
      });
      parentBtn.setAttribute('aria-label', 'Grown-ups settings');
      parentBtn.dataset.trailParent = '1';
      parentBtn.addEventListener('click', () => {
        this.deps.sound.play(Tones.tap);
        this.pauseTimer();
        this.deps.openParent();
      });
      rightControls.push(parentBtn);
    } else {
      const exitBtn = el('button', {
        type: 'button',
        className: 'lt-icon-btn lt-exit-btn',
        textContent: '✕ Village',
      });
      exitBtn.setAttribute('aria-label', 'Back to Ramble Hollow village');
      exitBtn.dataset.trailClose = '1';
      exitBtn.addEventListener('click', () => {
        if (this.isStrayTapLocked()) return;
        this.deps.sound.play(Tones.tap);
        this.close();
      });
      rightControls.push(exitBtn);
    }

    const header = el(
      'header',
      { className: 'lt-head' },
      el('div', { className: 'lt-title-group' }, el('span', { className: 'lt-lantern', textContent: '🏮' }), el('h1', { textContent: 'Learning Trail' }), presetBadge, timerBadge),
      el('div', { className: 'lt-head-actions' }, ...rightControls),
    );

    // ── Stepping Stones track ──
    const stones: HTMLElement[] = [];
    const doneCount = this.chapterDoneBanner ? goal : Math.min(goal, chapter.done);
    for (let i = 0; i < goal; i++) {
      const isDone = i < doneCount;
      const isCurrent = !this.chapterDoneBanner && i === doneCount;
      const stone = el(
        'div',
        {
          className: `lt-stone${isDone ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}`,
          textContent: isDone ? '★' : isCurrent ? '🏮' : String(i + 1),
        },
      );
      stone.setAttribute('aria-label', isDone ? `Step ${i + 1} complete` : isCurrent ? `Current step ${i + 1}` : `Step ${i + 1}`);
      stones.push(stone);
      if (i < goal - 1) {
        stones.push(el('span', { className: `lt-stone-link${isDone ? ' is-done' : ''}` }));
      }
    }
    const track = el('div', { className: 'lt-stones', role: 'list' }, ...stones);

    // ── Body: Chapter Completion Celebration OR Next Recommended Activity ──
    const bodyChildren: (Node | string)[] = [];
    if (this.chapterDoneBanner) {
      const heartsText = this.bonusHeartsShown > 0 ? `+${this.bonusHeartsShown} ❤️ Cozy Shop Hearts!` : '+2 ❤️ Cozy Shop Hearts!';
      const nextChapterBtn = el('button', {
        type: 'button',
        className: 'lt-play-btn',
        textContent: '🏮 Start Next Trail',
      });
      nextChapterBtn.dataset.trailNextChapter = '1';
      nextChapterBtn.addEventListener('click', () => {
        if (this.isStrayTapLocked()) return;
        this.deps.sound.play(Tones.tap);
        this.deps.learning.startNewChapter(child.id);
        this.elapsedMs = 0;
        this.activeTimerStart = this.now();
        this.chapterDoneBanner = false;
        this.skippedKeys = [];
        this.subjectBias = null;
        this.render();
      });

      const celebrationActions: HTMLElement[] = [nextChapterBtn];
      if (!locked) {
        const homeBtn = el('button', {
          type: 'button',
          className: 'lt-steer-btn',
          textContent: '🏡 Back to Village',
        });
        homeBtn.addEventListener('click', () => {
          if (this.isStrayTapLocked()) return;
          this.deps.sound.play(Tones.tap);
          this.deps.learning.startNewChapter(child.id);
          this.close();
        });
        celebrationActions.push(homeBtn);
      }

      bodyChildren.push(
        el(
          'div',
          { className: 'lt-celebrate' },
          el('div', { className: 'lt-celebrate-badge', textContent: '🌟✨🏮✨🌟' }),
          el('h2', { textContent: 'Trail Complete!' }),
          el('p', { className: 'lt-celebrate-hearts', textContent: heartsText }),
          el('p', { className: 'lt-celebrate-sub', textContent: 'Every lantern stone is glowing bright!' }),
          el('div', { className: 'lt-celebrate-actions' }, ...celebrationActions),
        ),
      );
    } else {
      const ladder = this.deps.readLadder(child.id);
      const res = this.deps.learning.recommend(child, ladder, {
        nowMs: this.now(),
        subjectBias: this.subjectBias,
        excludeKeys: this.skippedKeys,
        remainingMs: rem,
        presetOverride: presetId,
      });
      this.currentResult = res;
      const pick = res.pick;

      if (pick) {
        const subj = SUBJECT_BADGE[pick.node.subject];
        const imgUrl = this.pickImageUrl(pick);
        const imgEl = imgUrl
          ? el('img', { className: 'lt-game-art', src: imgUrl, alt: pick.node.name, draggable: false })
          : el('span', { className: 'lt-game-art-fallback', textContent: subj.icon });

        const subjectChip = el('span', {
          className: 'lt-subject-chip',
          textContent: `${subj.icon} ${subj.label}`,
        });
        subjectChip.style.background = subj.color;

        const worldChip = el('span', {
          className: 'lt-world-chip',
          textContent: worldLabel(pick.node.worldId),
        });

        const playBtn = el('button', {
          type: 'button',
          className: 'lt-play-btn',
          textContent: '▶ Play Next',
        });
        playBtn.dataset.trailPlay = pick.node.key;
        playBtn.addEventListener('click', () => {
          if (this.isStrayTapLocked()) return;
          this.deps.sound.play(Tones.tap);
          this.hideForActivity();
          this.deps.launchGame(pick);
        });

        const gameCard = el(
          'div',
          { className: 'lt-game-card' },
          el('div', { className: 'lt-art-medallion' }, imgEl),
          el(
            'div',
            { className: 'lt-game-meta' },
            el('div', { className: 'lt-chips' }, subjectChip, worldChip),
            el('h2', { className: 'lt-game-title', textContent: pick.node.name }),
            res.inRecovery
              ? el('p', { className: 'lt-gentle-note', textContent: 'Take a cozy breather ✨' })
              : el('p', { className: 'lt-gentle-note', textContent: `Step ${Math.min(goal, chapter.done + 1)} of ${goal} on your trail` }),
            playBtn,
          ),
        );
        bodyChildren.push(gameCard);

        // ── Minimal 1-Tap Child Steer ──
        const steerButtons: HTMLElement[] = [];
        const hasMultiSubject = preset.subjects.length > 1;
        if (hasMultiSubject && preset.subjects.includes('read')) {
          const readBtn = el('button', {
            type: 'button',
            className: `lt-steer-btn${this.subjectBias === 'read' ? ' is-active' : ''}`,
            textContent: '📖 More Reading',
          });
          readBtn.dataset.trailSteer = 'read';
          readBtn.addEventListener('click', () => {
            if (this.isStrayTapLocked()) return;
            this.deps.sound.play(Tones.tap);
            this.subjectBias = this.subjectBias === 'read' ? null : 'read';
            this.skippedKeys = [];
            this.render();
          });
          steerButtons.push(readBtn);
        }
        if (hasMultiSubject && preset.subjects.includes('math')) {
          const mathBtn = el('button', {
            type: 'button',
            className: `lt-steer-btn${this.subjectBias === 'math' ? ' is-active' : ''}`,
            textContent: '🔢 More Math',
          });
          mathBtn.dataset.trailSteer = 'math';
          mathBtn.addEventListener('click', () => {
            if (this.isStrayTapLocked()) return;
            this.deps.sound.play(Tones.tap);
            this.subjectBias = this.subjectBias === 'math' ? null : 'math';
            this.skippedKeys = [];
            this.render();
          });
          steerButtons.push(mathBtn);
        }
        const anotherBtn = el('button', {
          type: 'button',
          className: 'lt-steer-btn',
          textContent: '↻ Another',
        });
        anotherBtn.dataset.trailSteer = 'another';
        anotherBtn.addEventListener('click', () => {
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
        steerButtons.push(anotherBtn);

        bodyChildren.push(el('div', { className: 'lt-steer-row', role: 'group' }, ...steerButtons));
      }
    }

    const card = el('div', { className: 'lt-card' }, header, track, ...bodyChildren);
    this.root.replaceChildren(card);
  }
}
