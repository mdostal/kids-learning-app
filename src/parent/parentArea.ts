/**
 * The parent area: plain DOM and CSS (README stack), behind the grown-up gate.
 * Grown-ups can pick Easy or Hard, turn sound on or off, and reset progress.
 * Nothing here talks to the network; everything stays on the device.
 */

import { GrownUpGate, type Rng } from '../core/gate';
import { MODES, type Mode, type Progress } from '../core/progress';
import { MAX_PICTURES, type Pictures, type SavedPicture } from '../core/pictures';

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
  /** Called when the area closes; `reset` is true if progress was reset while it was open. */
  onClose?: (result: { reset: boolean }) => void;
  onOpen?: () => void;
  /** Saved decorating pictures; grown-ups can remove them to make room. */
  pictures?: Pictures;
}

const MODE_LABEL: Record<Mode, string> = { easy: 'Easy', hard: 'Hard' };
const MODE_HELP: Record<Mode, string> = {
  easy: 'Easy: letters and pictures are shown to copy from, numbers up to 5.',
  hard: 'Hard: no letters to copy, numbers up to 20.',
};
const CONFIRM_MS = 4000;

/** Names for the saved pictures list ("world/activity" to words). */
const PICTURE_NAME: Record<string, string> = {
  'christmas/trim-the-tree': 'Big tree',
  'christmas/gingerbread-house': 'Gingerbread house',
  'christmas/snow-friend': 'Snow friend',
  'christmas/sticker-scene': 'Sticker scene',
  'hanukkah/window': 'Hanukkah window',
  'kwanzaa/table': 'Kwanzaa table',
};
const pictureName = (p: SavedPicture): string => PICTURE_NAME[p.activity] ?? 'Picture';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

export class ParentArea {
  readonly root: HTMLDivElement;
  private gate: GrownUpGate;
  private readonly now: () => number;
  private didReset = false;
  private confirmUntil = 0;
  private holdRing!: HTMLDivElement;

  constructor(
    private readonly host: HTMLElement,
    private readonly deps: ParentAreaDeps,
  ) {
    this.now = deps.now ?? (() => performance.now());
    this.gate = new GrownUpGate(deps.rng);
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
    this.deps.onClose?.({ reset: this.didReset });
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

  private renderSettings(): void {
    this.host.dataset.parent = 'settings';
    const { progress, sound } = this.deps;

    const modeButtons = MODES.map((m) => {
      const b = el('button', { type: 'button', className: 'p-toggle', textContent: MODE_LABEL[m] });
      b.dataset.mode = m;
      b.setAttribute('aria-pressed', String(progress.mode === m));
      b.addEventListener('click', () => {
        progress.setMode(m);
        this.renderSettings();
      });
      return b;
    });

    const soundButtons = (['on', 'off'] as const).map((v) => {
      const b = el('button', { type: 'button', className: 'p-toggle', textContent: v === 'on' ? 'On' : 'Off' });
      b.dataset.sound = v;
      b.setAttribute('aria-pressed', String(sound.muted === (v === 'off')));
      b.addEventListener('click', () => {
        sound.setMuted(v === 'off');
        this.renderSettings();
      });
      return b;
    });

    const confirming = this.now() < this.confirmUntil;
    const reset = el('button', {
      type: 'button',
      className: `p-reset${confirming ? ' p-confirm' : ''}`,
      textContent: confirming ? 'Tap again to erase all stars, stickers and finds' : 'Reset progress',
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

    const stars = progress.totalStars;
    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-settings' },
        el('h1', { textContent: 'Grown-ups' }),
        el(
          'section',
          {},
          el('h2', { textContent: 'Mode' }),
          el('div', { className: 'p-row', role: 'group' }, ...modeButtons),
          el('p', { className: 'p-help', textContent: MODE_HELP[progress.mode] }),
        ),
        el('section', {}, el('h2', { textContent: 'Sound' }), el('div', { className: 'p-row', role: 'group' }, ...soundButtons)),
        el(
          'section',
          {},
          el('h2', { textContent: 'Progress' }),
          el('p', { className: 'p-help p-stars', textContent: `${stars} ${stars === 1 ? 'star' : 'stars'} earned so far.` }),
          reset,
          el('p', {
            className: 'p-help',
            textContent: 'Progress is saved on this device only. Nothing is sent anywhere: no accounts, no ads, no tracking.',
          }),
        ),
        this.picturesSection(),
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
          return el('li', {}, el('span', { textContent: `${i + 1}. ${pictureName(p)}` }), remove);
        }),
      );
    };
    void pictures.list().then(fill);
    return section;
  }
}
