/**
 * The parent area: plain DOM and CSS (README stack), behind the grown-up gate.
 * Grown-ups manage up to four children (badge, name, band, print or cursive,
 * Easy or Hard, hand, fewer animations), see each child's Progress page, turn
 * sound on or off, and reset progress.
 * Nothing here talks to the network; everything stays on the device.
 */

import { GrownUpGate, type Rng } from '../core/gate';
import { PinStore, PIN_MIN, PIN_MAX, validPin } from '../core/pin';
import { BADGE_NAME, BADGES, HANDS, MAX_CHILDREN, MAX_NAME, MODES, STYLES, type Badge, type Child, type Hand, type Mode, type Progress, type Style } from '../core/progress';
import { childReport, dayWords } from '../core/report';
import { BANDS, isBigKid, type Band } from '../core/skills';
import { BREATH_COUNTS, TEMPOS, type Tempo } from '../core/tune';
import { MAX_PICTURES, type Pictures, type SavedPicture } from '../core/pictures';
import { BUILD } from '../core/update';
import { PRIVACY_POLICY, PRIVACY_UPDATED } from './privacy';
import { SEASON_CHOICES, type SeasonChoice, type SeasonSetting } from '../core/season';
import { nameFor } from '../core/activities/writing/words';
import { gameName } from '../core/gameList';
import { isOpen, PLACES } from '../core/places';
import { allActivities, findWorld } from '../core/worlds';

/** WR-19 and WR-20 use the child's first name; with none we can draw, the animal's name stands in. */
const nameNote = (c: Child): string => {
  const n = nameFor(c);
  if (!n.fromBadge) return 'Optional. Stays on this device. My name and greeting cards use it.';
  return c.name
    ? `Optional. Stays on this device. My name can't draw every letter of this name yet, so it uses ${n.name} for now.`
    : `Optional. Stays on this device. Add one for My name and greeting cards; until then they use ${n.name}.`;
};

export interface SoundSetting {
  readonly muted: boolean;
  setMuted(muted: boolean): void;
}

export interface ParentAreaDeps {
  progress: Progress;
  sound: SoundSetting;
  /** Clock in ms (performance.now in the browser; a fake in tests). */
  now?: () => number;
  rng?: Rng;
  /** Frame loop for the hold ring; tests leave it out and drive the clock directly. */
  frame?: (cb: () => void) => void;
  /** The optional grown-up PIN store (device-only). Without it the gate always uses the sum. */
  pinStore?: PinStore;
  /**
   * Grown-up quick jump: one tap to a place or a game, then the area closes.
   * Without it the Jump section is hidden (tests, and any host that has no navigator).
   */
  jump?: {
    place(placeId: string): void;
    activity(worldId: string, activityId: string): void;
  };
  /**
   * Optional on-device playtest & feedback report tool (src/core/feedback.ts).
   * Hidden when omitted (existing unit tests).
   */
  feedback?: {
    enabled(): boolean;
    setEnabled(on: boolean): void;
    openTray(): void;
    counts(): Promise<{ total: number; unsent: number }>;
  };
  /**
   * Called when the area closes: `reset` is true if progress was reset while it
   * was open, `changed` if anything about the children changed (who is
   * playing, a setting, a child added or removed, the season), so the game can redraw.
   */
  onClose?: (result: { reset: boolean; changed: boolean }) => void;
  /** Picture for a badge (the same SVG the game draws); without it the buttons show the animal's name. */
  badgeUrl?: (badge: Badge) => string;
  /** The big-kid mark SVG (docs/art/big-kid.svg): shown on a D/E child's badge. */
  bigKidUrl?: () => string;
  onOpen?: () => void;
  /** Saved decorating pictures; grown-ups can remove them to make room. */
  pictures?: Pictures;
  /** The hub tree's season (device date, or a grown-up's pick). */
  season?: SeasonSetting;
  /**
   * A saved greeting card drawn as a PNG data URL (src/parent/cardExport.ts), for the Print and
   * Save image buttons. Without it a card has no such buttons. Drawn on the device; nothing is sent.
   */
  cardImage?: (p: SavedPicture) => Promise<string>;
}

const MODE_LABEL: Record<Mode, string> = { easy: 'Easy', hard: 'Hard', play: 'Play' };
const MODE_HELP: Record<Mode, string> = {
  easy: 'Easy: letters and pictures are shown to copy from, numbers up to 5.',
  hard: 'Hard: no letters to copy, numbers up to 20.',
  play: 'Play: no ladder and no wrong-answer pressure. The child explores, and still earns the star by finishing.',
};
const CONFIRM_MS = 4000;

const BAND_LABEL: Record<Band, string> = { a: 'A (3 to 5)', b: 'B (5 to 7)', c: 'C (7 to 9)', d: 'D (9 to 11)', e: 'E (11 and up)' };
const BAND_HELP: Record<Band, string> = {
  a: 'Band A: no reading. Every choice is a picture, a shape or a sound.',
  b: 'Band B: letters and numbers, always spoken.',
  c: 'Band C: reading short words is part of the game; everything is still spoken.',
  d: 'Band D: starts each game at its top level. Their badge wears a small big-kid mark.',
  e: 'Band E: the oldest band, also at the top level. Their badge wears the big-kid mark.',
};
const STYLE_LABEL: Record<Style, string> = { print: 'Print', cursive: 'Cursive' };
const HAND_LABEL: Record<Hand, string> = { right: 'Right', left: 'Left' };
const TEMPO_LABEL: Record<Tempo, string> = { normal: 'Normal', slow: 'Slow' };
const SEASON_LABEL: Record<SeasonChoice, string> = { auto: 'By date', winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' };
/** What a child is called on this page: their name, else their animal. */
const childName = (c: Child): string => c.name ?? BADGE_NAME[c.badge];

/** Names for the saved pictures list ("world/activity" to words). */
const PICTURE_NAME: Record<string, string> = {
  'christmas/trim-the-tree': 'Big tree',
  'christmas/gingerbread-house': 'Gingerbread house',
  'christmas/snow-friend': 'Snow friend',
  'christmas/sticker-scene': 'Sticker scene',
  'hanukkah/window': 'Hanukkah window',
  'kwanzaa/table': 'Kwanzaa table',
  'calm/coloring': 'Coloring page',
  'calm/free-draw': 'Drawing',
  'writing/greeting-card': 'Card',
};
/** A coloring page also names its page ("Coloring page: Fish"). */
const pictureName = (p: SavedPicture): string => {
  const base = PICTURE_NAME[p.activity] ?? 'Picture';
  return typeof p.scene.name === 'string' ? `${base}: ${p.scene.name}` : base;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

/** The privacy policy, folded until a grown-up opens it (the stores ask for it inside the app). */
function privacySection(): HTMLElement {
  const details = el(
    'details',
    { className: 'p-privacy' },
    el('summary', { textContent: 'Privacy policy' }),
    el('p', { className: 'p-help', textContent: `Updated ${PRIVACY_UPDATED}.` }),
  );
  for (const part of PRIVACY_POLICY) {
    details.append(el('h3', { textContent: part.heading }), ...part.text.map((t) => el('p', { textContent: t })));
  }
  return el('section', {}, el('h2', { textContent: 'Privacy' }), details);
}

export class ParentArea {
  readonly root: HTMLDivElement;
  private gate: GrownUpGate;
  private readonly now: () => number;
  private didReset = false;
  /** The hub tree's season was changed while the area was open (the hub redraws). */
  private seasonChanged = false;
  private confirmUntil = 0;
  private removeUntil = 0;
  /** The children as they were when the area opened, to tell whether anything changed. */
  private before = '';
  private holdRing!: HTMLDivElement;

  constructor(
    private readonly host: HTMLElement,
    private readonly deps: ParentAreaDeps,
  ) {
    this.now = deps.now ?? (() => performance.now());
    this.gate = new GrownUpGate(deps.rng, deps.pinStore);
    this.root = el('div', { id: 'parent', hidden: true });
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Grown-ups');
    // Taps inside the parent area never reach the game underneath.
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove'])
      this.root.addEventListener(type, (e) => e.stopPropagation());
    host.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  get unlocked(): boolean {
    return this.gate.isOpen;
  }

  /** Show the gate. The settings appear only after the gate is passed. */
  open(): void {
    if (this.isOpen) return;
    this.gate.close();
    this.didReset = false;
    this.seasonChanged = false;
    this.before = this.childrenKey();
    this.root.hidden = false;
    this.host.dataset.parent = 'gate';
    this.renderGate();
    this.deps.onOpen?.();
  }

  close(): void {
    if (!this.isOpen) return;
    this.gate.close();
    this.root.hidden = true;
    this.root.replaceChildren();
    this.host.dataset.parent = 'closed';
    this.deps.onClose?.({ reset: this.didReset, changed: this.didReset || this.seasonChanged || this.childrenKey() !== this.before });
  }

  /** Who is playing and every child's settings (not their stars or skills, which only play changes). */
  private childrenKey(): string {
    const p = this.deps.progress;
    return JSON.stringify([p.child.id, p.children.map((c) => [c.id, c.badge, c.name, c.band, c.style, c.mode, c.hand, c.calm, c.tempo, c.breaths])]);
  }

  /** A row of toggle buttons; the pressed one is `current`. */
  private toggles<T extends string>(attr: string, values: readonly T[], label: (v: T) => string, current: T, pick: (v: T) => void): HTMLElement {
    const buttons = values.map((v) => {
      const b = el('button', { type: 'button', className: 'p-toggle', textContent: label(v) });
      b.dataset[attr] = v;
      b.setAttribute('aria-pressed', String(v === current));
      b.addEventListener('click', () => {
        pick(v);
        this.renderSettings();
      });
      return b;
    });
    return el('div', { className: 'p-row', role: 'group' }, ...buttons);
  }

  private badgeButton(badge: Badge, className: string, opts: { bigKid?: boolean } = {}): HTMLButtonElement {
    const b = el('button', { type: 'button', className });
    b.setAttribute('aria-label', BADGE_NAME[badge]);
    const url = this.deps.badgeUrl?.(badge);
    if (url) b.append(el('img', { src: url, alt: '', draggable: false }));
    else b.textContent = BADGE_NAME[badge];
    if (opts.bigKid) {
      const mark = this.deps.bigKidUrl?.();
      if (mark) b.append(el('img', { src: mark, alt: '', draggable: false, className: 'p-big-kid' }));
      b.dataset.bigKid = '1';
    }
    return b;
  }

  /** The children on this tablet: tap one to make them the player (and edit them); add one while there is room. */
  private childrenRow(then: () => void): HTMLElement {
    const { progress } = this.deps;
    const me = progress.child;
    const kids = progress.children.map((c) => {
      const b = this.badgeButton(c.badge, 'p-child', { bigKid: isBigKid(c.band) });
      b.dataset.child = c.id;
      b.setAttribute('aria-pressed', String(c.id === me.id));
      b.append(el('span', { textContent: childName(c) }));
      b.setAttribute('aria-label', childName(c));
      b.addEventListener('click', () => {
        progress.selectChild(c.id);
        this.removeUntil = 0;
        then();
      });
      return b;
    });
    const free = progress.freeBadges();
    if (progress.children.length < MAX_CHILDREN && free[0]) {
      const add = el('button', { type: 'button', className: 'p-add', textContent: '+ Add a child' });
      add.addEventListener('click', () => {
        const id = progress.addChild(free[0]!, { mode: progress.mode });
        if (id) progress.selectChild(id);
        then();
      });
      kids.push(add);
    }
    return el('div', { className: 'p-row p-children', role: 'group' }, ...kids);
  }

  private closeButton(text: string): HTMLButtonElement {
    const b = el('button', { type: 'button', className: 'p-close', textContent: text });
    b.addEventListener('click', () => this.close());
    return b;
  }

  private renderGate(): void {
    const s = this.gate.state;
    if (s === 'open') return this.renderSettings();
    if (s === 'question') return this.renderQuestion();
    if (s === 'pin') return this.renderPin();

    this.holdRing = el('div', { className: 'p-ring' });
    const hold = el('button', { type: 'button', className: 'p-hold', textContent: 'Hold' });
    hold.prepend(this.holdRing);
    hold.addEventListener('pointerdown', (e) => {
      const id = (e as PointerEvent).pointerId;
      try {
        if (id !== undefined) hold.setPointerCapture(id); // keep the hold even if the finger wobbles off
      } catch {
        // not a real pointer (tests): fine
      }
      this.gate.press(this.now());
      this.watchHold();
    });
    const letGo = () => {
      if (this.gate.state !== 'holding') return;
      this.gate.release(this.now());
      this.renderGate();
    };
    hold.addEventListener('pointerup', letGo);
    hold.addEventListener('pointercancel', letGo);
    hold.addEventListener('pointerleave', letGo);
    hold.addEventListener('contextmenu', (e) => e.preventDefault());

    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-gate' },
        el('h1', { textContent: 'Grown-ups only' }),
        el('p', { textContent: 'Press and hold the button for 3 seconds.' }),
        hold,
        this.closeButton('Back to play'),
      ),
    );
  }

  /** Redraw the ring each frame while held, and move on as soon as 3 seconds have passed. */
  private watchHold(): void {
    const step = () => {
      if (!this.isOpen || this.gate.state !== 'holding') return;
      const state = this.gate.tick(this.now());
      if (state !== 'holding') return this.renderGate();
      this.holdRing.style.setProperty('--p', String(this.gate.holdProgress(this.now())));
      this.deps.frame?.(step);
    };
    step();
  }

  private renderQuestion(wrong = false): void {
    const sum = this.gate.sum!;
    const buttons = sum.choices.map((n) => {
      const b = el('button', { type: 'button', className: 'p-choice', textContent: String(n) });
      b.addEventListener('click', () => {
        if (this.gate.answer(n)) this.renderSettings();
        else if (this.gate.state === 'question') this.renderQuestion(true);
        else this.renderGate(); // too many wrong: back to the hold
      });
      return b;
    });
    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-gate' },
        el('h1', { textContent: 'Grown-ups only' }),
        el('p', { className: 'p-sum', textContent: `What is ${sum.a} + ${sum.b}?` }),
        el('div', { className: 'p-choices' }, ...buttons),
        el('p', { className: 'p-help p-wrong', hidden: !wrong, textContent: 'Not quite. Here is another one.' }),
        this.closeButton('Back to play'),
      ),
    );
  }

  /** The PIN keypad: big digit buttons, dots for what's typed, backspace and OK. */
  private renderPin(wrong = false): void {
    let typed = '';
    const dots = el('p', { className: 'p-pin-dots', textContent: '' });
    const wrongMsg = el('p', { className: 'p-help p-wrong', hidden: !wrong, textContent: 'Not quite. Try again.' });
    const update = () => {
      dots.textContent = typed.split('').map(() => '●').join(' ');
    };
    const submit = async () => {
      if (!validPin(typed)) return;
      const ok = await this.gate.answerPin(typed);
      if (ok) return this.renderSettings();
      if (this.gate.state === 'pin') {
        this.renderPin(true);
      } else {
        this.renderGate(); // too many wrong: back to the hold
      }
    };
    const digit = (d: string) => {
      const b = el('button', { type: 'button', className: 'p-pin-key', textContent: d });
      b.addEventListener('click', () => {
        if (typed.length < PIN_MAX) {
          typed += d;
          update();
        }
      });
      return b;
    };
    const backspace = el('button', { type: 'button', className: 'p-pin-key p-pin-back', textContent: '⌫' });
    backspace.setAttribute('aria-label', 'Delete last digit');
    backspace.addEventListener('click', () => {
      typed = typed.slice(0, -1);
      update();
    });
    const ok = el('button', { type: 'button', className: 'p-pin-key p-pin-ok', textContent: 'OK' });
    ok.addEventListener('click', () => void submit());
    const keys = [
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit),
      backspace,
      digit('0'),
      ok,
    ];

    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-gate' },
        el('h1', { textContent: 'Grown-ups only' }),
        el('p', { textContent: 'Type your PIN.' }),
        dots,
        el('div', { className: 'p-pin-pad' }, ...keys),
        wrongMsg,
        this.closeButton('Back to play'),
      ),
    );
  }

  private renderSettings(): void {
    this.host.dataset.parent = 'settings';
    const { progress, sound } = this.deps;
    const me = progress.child;
    const set = (settings: Parameters<Progress['updateChild']>[1]) => progress.updateChild(me.id, settings);

    const badges = BADGES.map((badge) => {
      const b = this.badgeButton(badge, 'p-badge', { bigKid: badge === me.badge && isBigKid(me.band) });
      b.dataset.badge = badge;
      b.setAttribute('aria-pressed', String(badge === me.badge));
      b.disabled = badge !== me.badge && !progress.freeBadges().includes(badge);
      b.addEventListener('click', () => {
        set({ badge });
        this.renderSettings();
      });
      return b;
    });

    const name = document.createElement('input');
    name.type = 'text';
    name.className = 'p-name';
    name.value = me.name ?? '';
    name.maxLength = MAX_NAME;
    name.placeholder = 'Optional';
    name.spellcheck = false;
    name.setAttribute('autocomplete', 'off');
    name.setAttribute('aria-label', 'First name');
    name.addEventListener('change', () => {
      set({ name: name.value });
      this.renderSettings();
    });

    const removing = this.now() < this.removeUntil;
    const remove = el('button', {
      type: 'button',
      className: `p-reset p-remove-child${removing ? ' p-confirm' : ''}`,
      textContent: removing ? `Tap again to remove ${childName(me)} and their stars` : `Remove ${childName(me)}`,
    });
    remove.hidden = progress.children.length <= 1;
    remove.addEventListener('click', () => {
      if (this.now() < this.removeUntil) {
        progress.removeChild(me.id);
        this.removeUntil = 0;
      } else {
        this.removeUntil = this.now() + CONFIRM_MS;
      }
      this.renderSettings();
    });

    const soundButtons = this.toggles('sound', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), sound.muted ? 'off' : 'on', (v) => sound.setMuted(v === 'off'));

    const confirming = this.now() < this.confirmUntil;
    const reset = el('button', {
      type: 'button',
      className: `p-reset${confirming ? ' p-confirm' : ''}`,
      textContent: confirming ? `Tap again to erase ${childName(me)}'s stars, stickers and finds` : 'Reset progress',
    });
    reset.addEventListener('click', () => {
      if (this.now() < this.confirmUntil) {
        progress.reset();
        this.didReset = true;
        this.confirmUntil = 0;
      } else {
        this.confirmUntil = this.now() + CONFIRM_MS;
      }
      this.renderSettings();
    });

    const seeProgress = el('button', { type: 'button', className: 'p-see', textContent: 'See progress' });
    seeProgress.dataset.view = 'progress';
    seeProgress.addEventListener('click', () => this.renderProgress());

    const stars = progress.totalStars;
    const section = (title: string, ...kids: (Node | string)[]) => el('section', {}, el('h2', { textContent: title }), ...kids);
    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-settings' },
        el('h1', { textContent: 'Grown-ups' }),
        section(
          'Children',
          this.childrenRow(() => this.renderSettings()),
          el('p', { className: 'p-help', textContent: `Up to ${MAX_CHILDREN}. With more than one, each child taps their own animal when the app starts.` }),
        ),
        el(
          'section',
          { className: 'p-child-settings' },
          el('h2', { textContent: `${childName(me)}'s settings` }),
          el('h3', { textContent: 'Animal' }),
          el('div', { className: 'p-row p-badges', role: 'group' }, ...badges),
          el('h3', { textContent: 'First name' }),
          name,
          el('p', { className: 'p-help p-name-note', textContent: nameNote(me) }),
          el('h3', { textContent: 'Age band' }),
          this.toggles('band', BANDS, (b) => BAND_LABEL[b], me.band, (band) => set({ band })),
          el('p', { className: 'p-help', textContent: BAND_HELP[me.band] }),
          el('h3', { textContent: 'Letters' }),
          this.toggles('style', STYLES, (v) => STYLE_LABEL[v], me.style, (style) => set({ style })),
          el('h3', { textContent: 'Mode' }),
          this.toggles('mode', MODES, (v) => MODE_LABEL[v], me.mode, (mode) => progress.setMode(mode)),
          el('p', { className: 'p-help', textContent: MODE_HELP[me.mode] }),
          el('h3', { textContent: 'Hand' }),
          this.toggles('hand', HANDS, (v) => HAND_LABEL[v], me.hand, (hand) => set({ hand })),
          el('h3', { textContent: 'Fewer animations' }),
          this.toggles('calm', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), me.calm ? 'on' : 'off', (v) => set({ calm: v === 'on' })),
          el('h3', { textContent: 'Music Pond drums' }),
          this.toggles('tempo', TEMPOS, (v) => TEMPO_LABEL[v], me.tempo, (tempo) => set({ tempo })),
          el('p', { className: 'p-help', textContent: 'Slow gives more time between beats and a wider window for each tap.' }),
          el('h3', { textContent: 'Breaths with Nubbin' }),
          this.toggles('breaths', BREATH_COUNTS.map(String), (v) => v, String(me.breaths), (v) => set({ breaths: Number(v) as (typeof BREATH_COUNTS)[number] })),
          remove,
        ),
        section('Sound', soundButtons),
        this.pinSection(),
        this.seasonSection(),
        this.jumpSection(),
        section(
          'Progress',
          el('p', { className: 'p-help p-stars', textContent: `${childName(me)}: ${stars} ${stars === 1 ? 'star' : 'stars'} earned so far.` }),
          seeProgress,
          reset,
          el('p', {
            className: 'p-help',
            textContent: 'Progress is saved on this device only. Nothing is sent anywhere: no accounts, no ads, no tracking.',
          }),
        ),
        this.picturesSection(),
        this.feedbackSection(),
        privacySection(),
        el('p', { className: 'p-help p-build', textContent: `Version ${BUILD}` }),
        this.closeButton('Back to play'),
      ),
    );
  }

  /** Playtest & feedback report tool: toggle the floating capture button or open saved reports. */
  private feedbackSection(): HTMLElement | string {
    const fb = this.deps.feedback;
    if (!fb) return '';
    const open = el('button', { type: 'button', className: 'p-see', textContent: 'Open feedback tray' });
    open.dataset.view = 'feedback';
    open.addEventListener('click', () => {
      this.close();
      fb.openTray();
    });
    const note = el('p', {
      className: 'p-help',
      textContent: 'Take mini screenshots and add comments while playing. Saved on this device only until you choose to export or share.',
    });
    void fb.counts().then(({ total, unsent }) => {
      if (total > 0) open.textContent = `Open feedback tray (${unsent} unsent · ${total} saved)`;
    });
    return el(
      'section',
      { className: 'p-feedback' },
      el('h2', { textContent: 'Feedback & playtest' }),
      el('h3', { textContent: 'Screenshot button on screen' }),
      this.toggles('feedback', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), fb.enabled() ? 'on' : 'off', (v) => fb.setEnabled(v === 'on')),
      open,
      note,
    );
  }

  /** The season the hub's tree shows: the device date, or a grown-up's pick (for the southern hemisphere, say). */
  private seasonSection(): HTMLElement | string {
    const season = this.deps.season;
    if (!season) return '';
    return el(
      'section',
      {},
      el('h2', { textContent: 'Season' }),
      this.toggles('season', SEASON_CHOICES, (v) => SEASON_LABEL[v], season.choice, (v) => {
        season.set(v);
        this.seasonChanged = true;
      }),
      el('p', { className: 'p-help', textContent: "The tree on Learning Lane follows this device's date (northern seasons). Pick a season to change it." }),
    );
  }

  /**
   * Every place, and under each its games. A tap closes this area and jumps.
   * Closed places ("coming soon") are listed and marked; jumping goes to their door.
   * Hidden when no jump dep was given.
   */
  private jumpSection(): HTMLElement | string {
    const jump = this.deps.jump;
    if (!jump) return '';
    const places = PLACES.map((place) => {
      const open = isOpen(place);
      const world = findWorld(place.id);
      const go = el('button', {
        type: 'button',
        className: 'p-jump-place',
        textContent: open ? place.name : `${place.name} (coming soon)`,
      });
      go.dataset.place = place.id;
      go.dataset.open = open ? '1' : '0';
      go.addEventListener('click', () => {
        this.close();
        jump.place(place.id);
      });
      const acts = (world ? allActivities(world) : []).map((a) => {
        const name = a.kind ? gameName(a.kind) : a.id;
        const b = el('button', { type: 'button', className: 'p-jump-act', textContent: name });
        b.dataset.place = place.id;
        b.dataset.activity = a.id;
        b.addEventListener('click', () => {
          this.close();
          jump.activity(place.id, a.id);
        });
        return b;
      });
      return el('div', { className: 'p-jump-group' }, go, acts.length ? el('div', { className: 'p-jump-acts' }, ...acts) : '');
    });
    return el(
      'section',
      { className: 'p-jumps' },
      el('h2', { textContent: 'Jump to a place' }),
      el('p', { className: 'p-help', textContent: 'One tap takes you there, then this page closes. A coming-soon place goes to its door. Nothing here unlocks a game.' }),
      ...places,
    );
  }

  /**
   * The grown-up PIN section: set, change or remove the optional PIN that replaces
   * the sum on the gate. Setting or changing asks for the PIN twice to confirm.
   * Removing is a settings action (already behind the gate).
   */
  private pinSection(): HTMLElement | string {
    const store = this.deps.pinStore;
    if (!store) return '';
    const hasPin = store.hasPin;

    const section = el('section', {}, el('h2', { textContent: 'Grown-up PIN' }));

    if (hasPin) {
      section.append(
        el('p', { className: 'p-help', textContent: 'A PIN is set. The gate asks for it instead of a sum.' }),
      );
      const change = el('button', { type: 'button', className: 'p-see', textContent: 'Change PIN' });
      change.addEventListener('click', () => this.renderPinSetup(store, 'change'));
      const remove = el('button', { type: 'button', className: 'p-reset', textContent: 'Remove PIN' });
      remove.addEventListener('click', () => {
        store.clear();
        this.renderSettings();
      });
      section.append(el('div', { className: 'p-row' }, change, remove));
    } else {
      section.append(
        el('p', { className: 'p-help', textContent: 'No PIN set. The gate asks a sum. Set a PIN so older children cannot open settings.' }),
      );
      const set = el('button', { type: 'button', className: 'p-see', textContent: 'Set a PIN' });
      set.addEventListener('click', () => this.renderPinSetup(store, 'set'));
      section.append(set);
    }
    section.append(
      el('p', { className: 'p-help', textContent: `${PIN_MIN} to ${PIN_MAX} digits. Stored on this device only, as a hash — never plaintext. If you forget it, clear the app's storage to start over.` }),
    );
    return section;
  }

  /** The set/change PIN form: type the new PIN twice, then save. */
  private renderPinSetup(store: PinStore, mode: 'set' | 'change'): void {
    let first = '';
    let second = '';
    let step: 'first' | 'second' = 'first';

    const dots = el('p', { className: 'p-pin-dots', textContent: '' });
    const prompt = el('p', { textContent: mode === 'set' ? 'Choose a PIN.' : 'Type the new PIN.' });
    const error = el('p', { className: 'p-help p-wrong', hidden: true, textContent: '' });
    const update = () => {
      const current = step === 'first' ? first : second;
      dots.textContent = current.split('').map(() => '●').join(' ');
    };
    const submit = async () => {
      const current = step === 'first' ? first : second;
      if (!validPin(current)) {
        error.textContent = `The PIN must be ${PIN_MIN} to ${PIN_MAX} digits.`;
        error.hidden = false;
        return;
      }
      if (step === 'first') {
        step = 'second';
        prompt.textContent = 'Type it again to confirm.';
        error.hidden = true;
        update();
        return;
      }
      if (first !== second) {
        error.textContent = 'The two PINs do not match. Start over.';
        error.hidden = false;
        first = '';
        second = '';
        step = 'first';
        prompt.textContent = mode === 'set' ? 'Choose a PIN.' : 'Type the new PIN.';
        update();
        return;
      }
      await store.set(first);
      this.renderSettings();
    };
    const digit = (d: string) => {
      const b = el('button', { type: 'button', className: 'p-pin-key', textContent: d });
      b.addEventListener('click', () => {
        const current = step === 'first' ? first : second;
        if (current.length < PIN_MAX) {
          if (step === 'first') first += d;
          else second += d;
          update();
        }
      });
      return b;
    };
    const backspace = el('button', { type: 'button', className: 'p-pin-key p-pin-back', textContent: '⌫' });
    backspace.setAttribute('aria-label', 'Delete last digit');
    backspace.addEventListener('click', () => {
      if (step === 'first') first = first.slice(0, -1);
      else second = second.slice(0, -1);
      update();
    });
    const ok = el('button', { type: 'button', className: 'p-pin-key p-pin-ok', textContent: 'OK' });
    ok.addEventListener('click', () => void submit());
    const keys = [
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit),
      backspace,
      digit('0'),
      ok,
    ];
    const cancel = el('button', { type: 'button', className: 'p-close', textContent: 'Cancel' });
    cancel.addEventListener('click', () => this.renderSettings());

    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-gate' },
        el('h1', { textContent: mode === 'set' ? 'Set a PIN' : 'Change PIN' }),
        prompt,
        dots,
        el('div', { className: 'p-pin-pad' }, ...keys),
        error,
        cancel,
      ),
    );
  }

  /** The Progress page (plan section 3): per place and per skill, for one child at a time. */
  private renderProgress(): void {
    this.host.dataset.parent = 'progress';
    const me = this.deps.progress.child;
    const report = childReport(me);

    const head = el('tr', {}, ...['Place', 'Stars', 'At top level', 'Last played'].map((t) => el('th', { textContent: t, scope: 'col' })));
    const rows = report.areas.map((a) => {
      const tr = el(
        'tr',
        {},
        el('th', { textContent: a.name, scope: 'row' }),
        el('td', { textContent: `${a.stars} of ${a.total}` }),
        el('td', { textContent: `${a.atTop} of ${a.activities}` }),
        el('td', { textContent: a.lastDay ? dayWords(a.lastDay) : 'Not yet' }),
      );
      tr.dataset.area = a.id;
      return tr;
    });

    const skills = report.skills.map((sk) => {
      const li = el(
        'li',
        {},
        el('strong', { textContent: sk.label }),
        el('span', { textContent: `Now at ${sk.level}.` }),
        el('span', { className: 'p-help', textContent: `Recently: ${sk.recent.map((r) => `${r.name} (${dayWords(r.day)})`).join(', ')}.` }),
      );
      li.dataset.skill = sk.id;
      return li;
    });

    const back = el('button', { type: 'button', className: 'p-back', textContent: 'Back to settings' });
    back.dataset.view = 'settings';
    back.addEventListener('click', () => this.renderSettings());

    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-progress' },
        el('h1', { textContent: 'Progress' }),
        this.childrenRow(() => this.renderProgress()),
        nameFor(me).fromBadge
          ? el('p', { className: 'p-help p-name-note', textContent: `No first name we can draw: My name practises ${nameFor(me).name}. Add one in settings, under First name.` })
          : '',
        el('h2', { textContent: `${childName(me)}: places` }),
        el('table', { className: 'p-table' }, el('thead', {}, head), el('tbody', {}, ...rows)),
        el('h2', { textContent: `${childName(me)}: skills` }),
        skills.length
          ? el('ul', { className: 'p-skills' }, ...skills)
          : el('p', { className: 'p-help', textContent: 'Nothing played yet. Skills show up here after the first game.' }),
        el('p', { className: 'p-help', textContent: 'Levels go up after 4 of 5 rounds right first time, and down after 3 of 5 needed help. A change starts the next time the game opens.' }),
        back,
        this.closeButton('Back to play'),
      ),
    );
  }

  /** My pictures: how many are saved, and a remove button for each (filled in when the list loads). */
  private picturesSection(): HTMLElement {
    const list = el('ul', { className: 'p-pictures' });
    const help = el('p', { className: 'p-help p-picture-count', textContent: 'Loading…' });
    const section = el('section', {}, el('h2', { textContent: 'My pictures' }), help, list);
    const pictures = this.deps.pictures;
    if (!pictures) {
      section.hidden = true;
      return section;
    }
    const fill = (all: SavedPicture[]) => {
      help.textContent = `${all.length} of ${MAX_PICTURES} saved. ${all.length >= MAX_PICTURES ? 'Full: remove some to make room for new ones.' : 'Saved on this device only.'}`;
      list.replaceChildren(
        ...all.map((p, i) => {
          const remove = el('button', { type: 'button', className: 'p-remove', textContent: 'Remove' });
          remove.dataset.picture = p.id;
          remove.addEventListener('click', () => {
            remove.disabled = true;
            void pictures.remove(p.id).then(() => pictures.list().then(fill));
          });
          return el('li', {}, el('span', { textContent: `${i + 1}. ${pictureName(p)}` }), ...this.cardButtons(p), remove);
        }),
      );
    };
    void pictures.list().then(fill);
    return section;
  }

  /**
   * A greeting card can be printed or saved as an image: grown-ups only (this page is behind the
   * gate). The image is drawn on the device and handed to the browser's own print or download.
   */
  private cardButtons(p: SavedPicture): HTMLElement[] {
    const draw = this.deps.cardImage;
    if (!draw || p.activity !== 'writing/greeting-card') return [];
    const print = el('button', { type: 'button', className: 'p-card-print', textContent: 'Print' });
    const save = el('button', { type: 'button', className: 'p-card-save', textContent: 'Save image' });
    print.dataset.picture = p.id;
    save.dataset.picture = p.id;
    const run = (button: HTMLButtonElement, use: (url: string) => void) => {
      button.disabled = true;
      void draw(p)
        .then(use)
        .catch(() => (button.textContent = 'Not on this device'))
        .finally(() => (button.disabled = false));
    };
    print.addEventListener('click', () => run(print, printImage));
    save.addEventListener('click', () => run(save, (url) => downloadImage(url, 'card.png')));
    return [el('span', { className: 'p-row p-card-actions' }, print, save)];
  }
}

/** Print one image: only it shows on the printed page (style.css, body.p-printing). */
function printImage(url: string): void {
  const sheet = el('div', { id: 'p-print' }, el('img', { src: url, alt: 'Greeting card' }));
  document.body.append(sheet);
  document.body.classList.add('p-printing');
  const done = () => {
    document.body.classList.remove('p-printing');
    sheet.remove();
  };
  window.addEventListener('afterprint', done, { once: true });
  window.print();
  // Browsers without afterprint (or where print returns at once) still tidy up.
  setTimeout(done, 60_000);
}

/** Save an image to the device through the browser's own download. */
function downloadImage(url: string, file: string): void {
  const a = el('a', { href: url, download: file });
  document.body.append(a);
  a.click();
  a.remove();
}
