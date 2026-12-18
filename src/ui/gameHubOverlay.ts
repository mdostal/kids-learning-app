/**
 * Mario Party-style Quick-Hop Game Hub + Parent Subject Focus Lock overlay.
 *
 * Plain DOM & CSS over the Phaser canvas (same pattern as ParentArea), reusing
 * the existing sticker SVG art URLs so it adds zero image bytes to the install budget.
 */

import type { AreaLockStore } from '../core/areaLock';
import {
  ALL_CATALOG_GAMES,
  findGameSection,
  GAME_SECTIONS,
  gamesInSection,
  pickSurpriseGame,
  type CatalogGame,
  type GameSectionId,
} from '../core/gameSections';
import type { Progress } from '../core/progress';
import { Tones, type SoundGate } from '../core/sound';
import { markState } from '../services';

export interface GameHubDeps {
  progress: Progress;
  areaLock: AreaLockStore;
  sound: SoundGate;
  artUrl: (key: string) => string;
  /** Launch any game directly by `(worldId, activityId)`. */
  launchGame: (worldId: string, activityId: string) => void;
  /** Open the grown-up gate (and switch straight to the Lock tab once passed). */
  openParentLock: () => void;
  /** Whether a game ActivityScene is currently open on top of the world. */
  isActivityOpen: () => boolean;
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

export class GameHubOverlay {
  readonly launcher: HTMLButtonElement;
  readonly modal: HTMLDivElement;

  private activeSection: GameSectionId = 'read';
  private activeTrack = 'all';
  private query = '';
  private openState = false;
  private cleanups: Array<() => void> = [];

  constructor(
    host: HTMLElement,
    private readonly deps: GameHubDeps,
  ) {
    // ── Bottom-center cozy Quick-Hop pill ──
    this.launcher = el('button', {
      id: 'game-hub-pill',
      type: 'button',
      className: 'gh-pill',
    });
    this.launcher.setAttribute('aria-label', 'Open Quick-Hop Game Hub');
    this.launcher.dataset.gameHubLauncher = '1';
    this.launcher.addEventListener('click', (e) => {
      e.stopPropagation();
      this.deps.sound.play(Tones.tap);
      this.open();
    });

    // ── Full-screen modal backdrop ──
    this.modal = el('div', { id: 'game-hub', hidden: true });
    this.modal.setAttribute('role', 'dialog');
    this.modal.setAttribute('aria-modal', 'true');
    this.modal.setAttribute('aria-label', 'Quick-Hop Game Hub');
    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal && !this.isLockedFocus) {
        this.deps.sound.play(Tones.tap);
        this.close();
      }
    });

    for (const node of [this.launcher, this.modal]) {
      for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove']) {
        node.addEventListener(type, (e) => e.stopPropagation());
      }
    }

    host.append(this.launcher, this.modal);

    this.cleanups.push(
      this.deps.progress.onChange(() => {
        if (this.openState) this.renderModal();
        this.syncLauncher();
      }),
      this.deps.areaLock.onChange((lock) => {
        if (lock?.kind === 'section') {
          this.activeSection = lock.sectionId;
          this.activeTrack = 'all';
          this.query = '';
        }
        this.syncLauncher();
        if (this.openState) this.renderModal();
      }),
    );

    this.syncLauncher();
    markState('gameHub', '0');
  }

  get isOpen(): boolean {
    return this.openState;
  }

  get isLockedFocus(): boolean {
    return this.deps.areaLock.sectionFocus !== null;
  }

  /** Open the Quick-Hop Game Hub, optionally pre-selecting a subject section. */
  open(sectionId?: GameSectionId): void {
    const focus = this.deps.areaLock.sectionFocus;
    if (focus) {
      this.activeSection = focus.sectionId;
      this.query = '';
    } else if (sectionId) {
      this.activeSection = sectionId;
      this.activeTrack = 'all';
    }
    this.openState = true;
    this.modal.hidden = false;
    markState('gameHub', focus ? `focus:${focus.sectionId}` : `open:${this.activeSection}`);
    this.renderModal();
    this.syncLauncher();
  }

  /** Close the Game Hub modal (blocked while Subject Focus Lock is active unless launching a game). */
  close(force = false): void {
    if (!force && this.isLockedFocus) return;
    this.openState = false;
    this.modal.hidden = true;
    markState('gameHub', '0');
    this.syncLauncher();
  }

  /** Refresh launcher pill visibility (e.g. hide while inside an open activity or world-lock). */
  syncLauncher(): void {
    const lock = this.deps.areaLock.lock;
    const activityOpen = this.deps.isActivityOpen();

    if (this.openState || activityOpen) {
      this.launcher.hidden = true;
      return;
    }

    // World/room/single-activity locks keep the child inside that locked world/game.
    if (lock && lock.kind !== 'section') {
      this.launcher.hidden = true;
      return;
    }

    this.launcher.hidden = false;
    const focus = this.deps.areaLock.sectionFocus;
    if (focus) {
      const sec = findGameSection(focus.sectionId);
      const done = this.deps.areaLock.sessionCompleted;
      const goalText = focus.goalGames ? ` · ${done}/${focus.goalGames}` : '';
      this.launcher.dataset.focus = focus.sectionId;
      this.launcher.style.setProperty('--gh-accent', sec.accent);
      this.launcher.replaceChildren(
        el('span', { className: 'gh-pill-icon', textContent: sec.icon }),
        el('span', { className: 'gh-pill-label', textContent: `${sec.label} Focus${goalText}` }),
      );
    } else {
      delete this.launcher.dataset.focus;
      this.launcher.style.removeProperty('--gh-accent');
      this.launcher.replaceChildren(
        el('span', { className: 'gh-pill-icon', textContent: '🎮' }),
        el('span', { className: 'gh-pill-label', textContent: 'Games' }),
      );
    }
  }

  destroy(): void {
    for (const off of this.cleanups) off();
    this.cleanups = [];
    this.launcher.remove();
    this.modal.remove();
  }

  private launch(game: CatalogGame): void {
    this.deps.sound.play(Tones.tap);
    this.close(true);
    this.deps.launchGame(game.worldId, game.activityId);
  }

  private renderModal(): void {
    const focus = this.deps.areaLock.sectionFocus;
    const sec = findGameSection(focus ? focus.sectionId : this.activeSection);
    const doneCount = this.deps.areaLock.sessionCompleted;
    const goal = focus?.goalGames;
    const goalReached = this.deps.areaLock.goalReached;

    const card = el('div', { className: focus ? 'gh-card gh-card-focus' : 'gh-card' });
    card.style.setProperty('--gh-accent', sec.accent);
    card.style.setProperty('--gh-soft', sec.softBg);

    // ── Header ──
    const titleWrap = el('div', { className: 'gh-title-wrap' });
    if (focus) {
      titleWrap.append(
        el('div', { className: 'gh-focus-kicker', textContent: '🔒 FOCUS SESSION ACTIVE' }),
        el('h1', { className: 'gh-title', textContent: `${sec.icon} ${sec.label}` }),
        el('p', {
          className: 'gh-sub',
          textContent: goalReached
            ? '🎉 Awesome work — you reached your goal! Keep playing or ask a grown-up to unlock.'
            : sec.tagline,
        }),
      );
    } else {
      titleWrap.append(
        el('h1', { className: 'gh-title', textContent: '🎮 Quick-Hop Game Hub' }),
        el('p', { className: 'gh-sub', textContent: 'Jump straight into any game by subject — or lock a subject for Focus Time!' }),
      );
    }

    const actions = el('div', { className: 'gh-head-actions' });

    // Surprise Me! button (Mario Party random picker)
    const surpriseBtn = el('button', {
      type: 'button',
      className: 'gh-btn gh-btn-surprise',
      textContent: '🎲 Surprise Me!',
    });
    surpriseBtn.dataset.hubSurprise = '1';
    surpriseBtn.addEventListener('click', () => {
      const picked = pickSurpriseGame({
        sectionId: sec.id,
        trackId: this.activeTrack,
        isDone: (w, a) => this.deps.progress.isDone(w, a),
      });
      if (picked) this.launch(picked);
    });
    actions.append(surpriseBtn);

    // Parent Focus Lock / Unlock button
    const lockBtn = el('button', {
      type: 'button',
      className: focus ? 'gh-btn gh-btn-unlock' : 'gh-btn gh-btn-lock',
      textContent: focus ? '🔓 Grown-Ups Unlock' : '🔒 Parent Focus Lock',
    });
    lockBtn.dataset.hubFocusLock = '1';
    lockBtn.addEventListener('click', () => {
      this.deps.sound.play(Tones.tap);
      this.deps.openParentLock();
    });
    actions.append(lockBtn);

    if (!focus) {
      const closeBtn = el('button', {
        type: 'button',
        className: 'gh-close',
        textContent: '✕',
      });
      closeBtn.setAttribute('aria-label', 'Close Game Hub');
      closeBtn.dataset.hubClose = '1';
      closeBtn.addEventListener('click', () => {
        this.deps.sound.play(Tones.tap);
        this.close();
      });
      actions.append(closeBtn);
    }

    const header = el('header', { className: 'gh-header' }, titleWrap, actions);
    card.append(header);

    // ── Focus Goal Progress Strip (when Focus Lock has a game-count goal) ──
    if (focus && goal) {
      const pips = el('div', { className: 'gh-goal-pips' });
      for (let i = 0; i < goal; i++) {
        const filled = i < doneCount;
        pips.append(
          el('span', {
            className: filled ? 'gh-goal-pip gh-goal-pip-done' : 'gh-goal-pip',
            textContent: filled ? '★' : '☆',
          }),
        );
      }
      const goalBar = el(
        'div',
        { className: goalReached ? 'gh-goal-bar gh-goal-bar-done' : 'gh-goal-bar' },
        el('span', {
          className: 'gh-goal-label',
          textContent: goalReached
            ? `Goal Complete! ${doneCount} / ${goal} games`
            : `Focus Goal: ${doneCount} of ${goal} ${goal === 1 ? 'game' : 'games'} finished`,
        }),
        pips,
      );
      goalBar.dataset.hubGoal = `${doneCount}/${goal}`;
      card.append(goalBar);
    }

    // ── Subject Section Tabs (free-play mode only) ──
    if (!focus) {
      const tabs = el('nav', { className: 'gh-sections' });
      tabs.setAttribute('aria-label', 'Game subjects');
      for (const s of GAME_SECTIONS) {
        const list = gamesInSection(s.id);
        const earned = list.filter((g) => this.deps.progress.isDone(g.worldId, g.activityId)).length;
        const selected = s.id === this.activeSection;
        const btn = el(
          'button',
          {
            type: 'button',
            className: selected ? 'gh-sec-tab gh-sec-tab-active' : 'gh-sec-tab',
          },
          el('span', { className: 'gh-sec-icon', textContent: s.icon }),
          el('span', { className: 'gh-sec-name', textContent: s.label }),
          el('span', { className: 'gh-sec-stars', textContent: `★ ${earned}/${list.length}` }),
        );
        btn.style.setProperty('--tab-accent', s.accent);
        btn.dataset.hubSection = s.id;
        btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
        btn.addEventListener('click', () => {
          this.deps.sound.play(Tones.tap);
          this.activeSection = s.id;
          this.activeTrack = 'all';
          this.query = '';
          markState('gameHub', `open:${s.id}`);
          this.renderModal();
        });
        tabs.append(btn);
      }
      card.append(tabs);
    }

    // ── Sub-Track Filter Chips + Search ──
    const controlsRow = el('div', { className: 'gh-controls' });
    const tracksWrap = el('div', { className: 'gh-tracks' });
    for (const tr of sec.tracks) {
      const active = this.activeTrack === tr.id && !this.query.trim();
      const chip = el('button', {
        type: 'button',
        className: active ? 'gh-track gh-track-active' : 'gh-track',
        textContent: tr.label,
      });
      chip.dataset.hubTrack = tr.id;
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
      chip.addEventListener('click', () => {
        this.deps.sound.play(Tones.tap);
        this.activeTrack = tr.id;
        this.query = '';
        this.renderModal();
      });
      tracksWrap.append(chip);
    }
    controlsRow.append(tracksWrap);

    if (!focus) {
      const search = el('input', {
        type: 'search',
        className: 'gh-search',
        placeholder: 'Search all games…',
        value: this.query,
      });
      search.setAttribute('aria-label', 'Search games');
      search.addEventListener('input', () => {
        this.query = search.value;
        this.renderGrid(grid, sec.accent);
      });
      controlsRow.append(search);
    }
    card.append(controlsRow);

    // ── Scrollable Mario Party Minigame Grid ──
    const grid = el('div', { className: 'gh-grid' });
    grid.dataset.hubGrid = sec.id;
    this.renderGrid(grid, sec.accent);
    card.append(grid);

    this.modal.replaceChildren(card);
  }

  private renderGrid(grid: HTMLElement, accent: string): void {
    const focus = this.deps.areaLock.sectionFocus;
    const q = this.query.trim().toLowerCase();

    let items: readonly CatalogGame[];
    if (q && !focus) {
      items = ALL_CATALOG_GAMES.filter((g) => {
        const hay = `${g.name} ${g.ask} ${g.skillTag} ${g.worldName} ${g.kind}`.toLowerCase();
        return hay.includes(q);
      });
    } else {
      items = gamesInSection(focus ? focus.sectionId : this.activeSection, this.activeTrack);
    }

    if (!items.length) {
      grid.replaceChildren(el('p', { className: 'gh-empty', textContent: 'No matching games found — try another filter!' }));
      return;
    }

    const cards = items.map((g) => {
      const done = this.deps.progress.isDone(g.worldId, g.activityId);
      const sec = findGameSection(g.sectionId);
      const art = el('img', {
        className: 'gh-game-art',
        src: this.deps.artUrl(g.artKey),
        alt: '',
        loading: 'lazy',
      });
      const iconCircle = el('div', { className: 'gh-game-icon' }, art);

      const badge = el('span', {
        className: done ? 'gh-game-status gh-game-status-done' : 'gh-game-status',
        textContent: done ? '★ Done' : '▶ Play',
      });

      const top = el('div', { className: 'gh-game-top' }, iconCircle, badge);
      const name = el('div', { className: 'gh-game-name', textContent: g.name });
      const ask = el('div', { className: 'gh-game-ask', textContent: g.ask });
      const meta = el(
        'div',
        { className: 'gh-game-meta' },
        el('span', { className: 'gh-game-skill', textContent: g.skillTag }),
        el('span', { className: 'gh-game-world', textContent: g.worldName }),
      );

      const btn = el('button', { type: 'button', className: done ? 'gh-game gh-game-done' : 'gh-game' }, top, name, ask, meta);
      btn.style.setProperty('--card-accent', q ? sec.accent : accent);
      btn.dataset.hubGame = `${g.worldId}:${g.activityId}`;
      btn.addEventListener('click', () => this.launch(g));
      return btn;
    });

    grid.replaceChildren(...cards);
  }
}
