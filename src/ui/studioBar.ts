/**
 * The shared bar of a studio (train table redo, story tt-05; design discussion 3.4): one row of real
 * buttons, each a plain picture with a short word under it. The word shows when the child's "Words
 * on signs" switch is on; nothing depends on reading it. Only the train table uses the bar so far.
 *
 * A bar button acts on a tap: a press and a lift on the same button. A finger that slides off before
 * it lifts cancels. A lift with no press before it does nothing, so the lift of the press that opened
 * the studio is swallowed: the finger that pressed the studio's sign is still down when the bar
 * appears under it.
 *
 * The bar knows no game. The studio says which buttons there are, draws each picture, and is told
 * which button was tapped.
 */
import { settle, wobble } from './steadyDom';

/**
 * Make `el` act on a tap: a press and a lift on it, by any finger. A slide off cancels; a lift alone
 * does nothing. While one finger is down on it a second finger on it is not a second press: a small
 * hand often lands on a button with two fingers, and two taps would start a thing and stop it again.
 * A button that is hidden while a finger is on it is not tapped by that finger's lift.
 * A key press (Enter or Space) and a click made by a tool count as a tap too.
 */
export function tappable(el: HTMLElement, tap: () => void): void {
  const down = new Set<number>();
  el.addEventListener('pointerdown', (e) => {
    // The first finger of a touch: no other can be down, so one still counted lost its lift.
    if (e.isPrimary) down.clear();
    if (e.button > 0 || down.size) return;
    down.add(e.pointerId);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // No capture (an old browser, a test page): the lift still reaches the button when the finger stays on it.
    }
  });
  el.addEventListener('pointerup', (e) => {
    if (!down.delete(e.pointerId)) return;
    // Taken off the screen while the finger was on it (another finger opened a lesson): not a tap.
    if (el.closest('[hidden]')) return;
    const r = el.getBoundingClientRect();
    // A page that lays nothing out (a test page) has no sizes: there the lift counts.
    const inside = !r.width || (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
    if (inside) tap();
  });
  const drop = (e: PointerEvent) => void down.delete(e.pointerId);
  el.addEventListener('pointercancel', drop);
  el.addEventListener('lostpointercapture', drop);
  // The browser's own click after a finger's tap has a count (detail); the tap above already acted on it.
  el.addEventListener('click', (e) => {
    if (!e.detail) tap();
  });
}

/** How long a press shows on a button. */
export const PRESS_SHOWS_MS = 320;

/**
 * Show for a moment that `el` was pressed: the class `name` for `ms`, and with motion allowed a
 * small move (`peaks`, from rest and back to rest: src/ui/steadyDom.ts). In Calm Mode nothing moves;
 * the class alone shows it (a ring).
 */
export function flash(el: HTMLElement, name: string, calm: boolean, peaks?: readonly string[], ms = PRESS_SHOWS_MS): void {
  const timers = flashes.get(el) ?? new Map<string, number>();
  flashes.set(el, timers);
  window.clearTimeout(timers.get(name));
  // Pressed again while the ring still shows: the ring is drawn wider, then as it was, so each press is seen.
  el.classList.toggle('again', el.classList.contains(name) && !el.classList.contains('again'));
  el.classList.add(name);
  timers.set(name, window.setTimeout(() => el.classList.remove(name, 'again'), ms));
  if (!calm && peaks) wobble(el, peaks, Math.min(ms, 260));
}
const flashes = new WeakMap<HTMLElement, Map<string, number>>();

/** End every press still showing on the buttons inside `root`: the studio is closing, and nothing of it may go on. */
export function endFlashes(root: HTMLElement): void {
  for (const el of root.querySelectorAll('button')) {
    for (const [name, timer] of flashes.get(el) ?? []) {
      window.clearTimeout(timer);
      el.classList.remove(name, 'again');
    }
    flashes.delete(el);
    settle(el);
  }
}

/** The small dip of a pressed button. */
export const DIP: readonly string[] = ['translateY(3px) scale(0.96)'];
/** A button that says no: it shakes its head. */
export const SHAKE: readonly string[] = ['translateX(-7px)', 'translateX(7px)', 'translateX(-4px)'];
/** A thing that hops to be seen. */
export const HOP: readonly string[] = ['translateY(-12px)'];

export interface BarItem {
  /** The button's own id, the same in every state of the studio. */
  id: string;
  /** What a screen reader says, and the word under the picture. */
  name: string;
}

export interface BarBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BarOptions {
  /** Show each button's word under its picture. */
  words: boolean;
  /** Calm Mode, or the device asks for less motion: nothing moves. */
  calm: boolean;
  /**
   * Draw a button's picture, `w` by `h` CSS pixels, with its top left corner at (0, 0). Its shadow may
   * reach up to `BLEED` px past the button on every side. The word is real text, not drawn.
   */
  paint(id: string, g: CanvasRenderingContext2D, w: number, h: number): void;
  /** A button was tapped. */
  onTap(id: string): void;
}

export interface StudioBar {
  el: HTMLElement;
  button(id: string): HTMLButtonElement;
  /** Put the buttons where the studio's layout has them. A button that is not named is hidden. */
  place(boxes: readonly { id: string; box: BarBox }[]): void;
  /** Draw a button's picture again (all of them when no id is given). */
  repaint(id?: string): void;
  /** A button that cannot be used now looks switched off, and a tap on it does nothing. */
  setOff(id: string, off: boolean): void;
  /** The button says no. */
  shake(id: string): void;
}

/**
 * How far a button's canvas reaches past the button on each side, so the soft shadow under its
 * picture is not cut off square at the button's edge. The canvas takes no presses.
 */
export const BLEED = 12;

/** The most a canvas is sharpened for a dense screen. */
const sharp = (): number => Math.min(2, window.devicePixelRatio || 1);

/** Size a canvas for CSS pixels and hand back its context, ready to draw in CSS pixels. Null where a page cannot draw. */
export function canvasFor(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const k = sharp();
  if (canvas.width !== Math.round(w * k)) canvas.width = Math.round(w * k);
  if (canvas.height !== Math.round(h * k)) canvas.height = Math.round(h * k);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  let g: CanvasRenderingContext2D | null;
  try {
    g = canvas.getContext('2d');
  } catch {
    g = null;
  }
  if (!g || typeof g.setTransform !== 'function') return null;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

export function studioBar(parent: HTMLElement, items: readonly BarItem[], opts: BarOptions): StudioBar {
  const el = document.createElement('header');
  el.className = 'studio-bar';
  parent.append(el);
  const parts = new Map<string, { button: HTMLButtonElement; canvas: HTMLCanvasElement; word: HTMLElement; w: number; h: number }>();
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.ariaLabel = item.name;
    button.dataset.bar = item.id;
    button.dataset.pic = item.id;
    const canvas = document.createElement('canvas');
    canvas.ariaHidden = 'true';
    Object.assign(canvas.style, { position: 'absolute', left: -BLEED + 'px', top: -BLEED + 'px', pointerEvents: 'none' });
    const word = document.createElement('span');
    word.className = 'word';
    word.ariaHidden = 'true';
    word.textContent = item.name;
    word.hidden = !opts.words;
    button.append(canvas, word);
    el.append(button);
    parts.set(item.id, { button, canvas, word, w: 0, h: 0 });
    tappable(button, () => {
      if (button.ariaDisabled === 'true') return;
      flash(button, 'pressed', opts.calm, DIP);
      opts.onTap(item.id);
    });
  }
  const part = (id: string) => {
    const p = parts.get(id);
    if (!p) throw new Error(`the bar has no button "${id}"`);
    return p;
  };
  const paint = (id: string) => {
    const p = part(id);
    if (!p.w || p.button.hidden) return;
    const g = canvasFor(p.canvas, p.w + 2 * BLEED, p.h + 2 * BLEED);
    if (!g) return;
    g.translate(BLEED, BLEED);
    opts.paint(id, g, p.w, p.h);
  };
  return {
    el,
    button: (id) => part(id).button,
    place(boxes) {
      for (const [id, p] of parts) {
        const at = boxes.find((b) => b.id === id);
        p.button.hidden = !at;
        if (!at) continue;
        const { x, y, w, h } = at.box;
        Object.assign(p.button.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
        p.button.style.setProperty('--unit', h + 'px');
        p.w = w;
        p.h = h;
        paint(id);
      }
    },
    repaint(id) {
      if (id) paint(id);
      else for (const key of parts.keys()) paint(key);
    },
    setOff(id, off) {
      const { button } = part(id);
      if (off) button.ariaDisabled = 'true';
      else button.removeAttribute('aria-disabled');
    },
    shake: (id) => flash(part(id).button, 'no', opts.calm, SHAKE, 420),
  };
}
