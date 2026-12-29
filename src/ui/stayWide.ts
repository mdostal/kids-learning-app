import { pageSizeIn, rectToPage, rememberWide, toPage, turnFor, type Held, type PageRect, type Size, type Turn } from '../core/stayWide';

/**
 * Turns the page's content so the game stays wide however the device is held (src/core/stayWide.ts for
 * the sums, src/style.css "The game stays wide" for the drawing, docs/dev.md for the whole of it).
 *
 * This is the one place that knows of the turn. Everything that needs where a finger or a thing is asks
 * here: `pagePoint`, `pageRect`, `pageSize`. tests/unit/stayWidePlaces.test.ts fails when other code reads
 * the browser's own numbers.
 */
let turn: Turn = 0;
let win: Size = { width: 0, height: 0 };
let wideAngle: number | null = null;
let angleNow: number | null = null;
const listeners = new Set<() => void>();

/** A sheet that stands the way the keyboard does while the page is turned (`standUp`). */
const UPRIGHT = 'data-upright';
const SHEETS = '#parent, #feedback-ui .fb-overlay';
const TYPED = 'textarea, input:not([type=file], [type=checkbox], [type=radio], [type=range], [type=button])';

const turnAt = (el?: Element | null): Turn => (turn !== 0 && el?.closest(`[${UPRIGHT}]`) ? 0 : turn);

/** How far the page is turned now. */
export function pageTurn(): Turn {
  return turn;
}

/** Where a pointer or a touch is, in the page's own px. `el`: what the place is for (a sheet standing upright is not turned). */
export function pagePoint(e: { clientX: number; clientY: number }, el?: Element | null): { x: number; y: number } {
  return toPage(turnAt(el), win, e.clientX, e.clientY);
}

/** Where an element is, in the page's own px. */
export function pageRect(el: Element): PageRect {
  return rectToPage(turnAt(el), win, el.getBoundingClientRect());
}

/** The page's own size. */
export function pageSize(): Size {
  return pageSizeIn(turn, { width: window.innerWidth, height: window.innerHeight });
}

/** Run `fn` after the page was measured again (turned, or another size). Returns the way to stop. */
export function onPageChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function held(): Held {
  const root = document.documentElement;
  const o = window.screen.orientation as ScreenOrientation | undefined;
  // Safari before 16.4 has only the old number: 0 and 180 are upright on every iPad and iPhone.
  const old = (window as { orientation?: number }).orientation;
  return {
    width: root.clientWidth,
    height: root.clientHeight,
    finger: window.matchMedia('(pointer: coarse)').matches,
    angle: o?.angle ?? old ?? null,
    screenWide: o?.type ? o.type.startsWith('landscape') : old === undefined ? null : old % 180 !== 0,
  };
}

function measure(): void {
  const now = held();
  // A keyboard can leave a window wider than tall. While someone types, only a real turn of the device counts.
  if (angleNow === now.angle && document.activeElement?.matches(TYPED)) return;
  angleNow = now.angle;
  // A browser may have moved the whole page to show a text box above the keyboard. The page itself never scrolls.
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  wideAngle = rememberWide(now, wideAngle);
  const next = turnFor(now, wideAngle);
  const root = document.documentElement;
  if (root.dataset.turn === String(next) && win.width === now.width && win.height === now.height) return;
  turn = next;
  win = { width: now.width, height: now.height };
  const page = pageSizeIn(turn, win);
  root.style.setProperty('--page-w', `${page.width}px`);
  root.style.setProperty('--page-h', `${page.height}px`);
  root.dataset.turn = String(turn);
  for (const fn of [...listeners]) fn();
}

/**
 * The keyboard belongs to the system and comes up the way the device is held, so words typed on a turned
 * page would lie on their side above it. The sheet with the text box stands up to face the same way, until
 * it is closed: turning back as the box loses the focus would move a search result from under the finger.
 */
function standUp(e: FocusEvent): void {
  const box = e.target;
  if (turn === 0 || !(box instanceof Element) || !box.matches(TYPED)) return;
  const sheet = box.closest(SHEETS);
  if (!sheet || sheet.hasAttribute(UPRIGHT)) return;
  sheet.setAttribute(UPRIGHT, '');
  aboveKeyboard();
  const closed = new MutationObserver(() => {
    sheet.removeAttribute(UPRIGHT);
    closed.disconnect();
  });
  closed.observe(sheet, { attributeFilter: ['hidden'] });
}

/** How much of the glass the keyboard leaves: the card of a sheet that stands up ends there, with the text box in it showing. */
function aboveKeyboard(): void {
  const sheet = document.querySelector(`[${UPRIGHT}]`);
  if (!sheet || !window.visualViewport) return;
  document.documentElement.style.setProperty('--seen-h', `${Math.round(window.visualViewport.height)}px`);
  const box = document.activeElement;
  if (box?.matches(TYPED) && sheet.contains(box)) box.scrollIntoView({ block: 'nearest' });
}

/** The developer's text pages (sound audit, Voice Studio) are never turned. */
export function neverTurn(): void {
  document.documentElement.dataset.turn = '0';
}

/** Start: before the game is made, so the page hears a turn before Phaser does. */
export function startStayWide(): void {
  measure();
  let late = 0;
  const again = (): void => {
    measure();
    // Safari can tell of a turn before the window has its new size.
    window.clearTimeout(late);
    late = window.setTimeout(measure, 350);
  };
  window.addEventListener('resize', again);
  window.addEventListener('orientationchange', again);
  window.screen.orientation?.addEventListener?.('change', again);
  document.addEventListener('focusin', standUp);
  document.addEventListener('focusout', again);
  window.visualViewport?.addEventListener('resize', aboveKeyboard);
  // The installed web app may hold the screen wide itself (Android). A browser that will not says so, and the page turns.
  const lock = (window.screen.orientation as { lock?: (to: string) => Promise<void> } | undefined)?.lock;
  if (lock && window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches)
    void lock.call(window.screen.orientation, 'landscape').catch(() => {});
}
