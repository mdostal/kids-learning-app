import { lineGroup } from '../content';
import type { LinePlayer } from '../core/lines';
import { pagePoint, pageRect } from './stayWide';

/** Make an element with a class and append it. */
export function add<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, css = '') {
  const el = document.createElement(tag);
  el.className = css;
  parent.append(el);
  return el;
}

/**
 * For the browser tests and the table check only (navigator.webdriver): a studio writes what it is
 * doing on its dialog, squares and buttons as data attributes, so a tool reads the state and not
 * the picture (docs/dev.md "The table check"). Nothing a player sees depends on them. A value is
 * written only when it changed; undefined takes the attribute away.
 */
export function markStudio(el: HTMLElement, state: Record<string, string | number | undefined>): void {
  if (!navigator.webdriver) return;
  let was = marked.get(el);
  if (!was) marked.set(el, (was = {}));
  for (const [key, value] of Object.entries(state)) {
    const now = value === undefined ? undefined : String(value);
    if (was[key] === now) continue;
    was[key] = now;
    if (now === undefined) delete el.dataset[key];
    else el.dataset[key] = now;
  }
}
/** What markStudio last wrote on each element, so an unchanged value costs the page nothing. */
const marked = new WeakMap<HTMLElement, Record<string, string | undefined>>();

/** A large button with a spoken name and a picture. */
export function control(parent: HTMLElement, name: string, picture = '', css = '') {
  const el = add('button', parent, css);
  el.ariaLabel = name;
  el.innerHTML = picture;
  return el;
}

/**
 * Keep a touch on `el` from becoming a click. `el` acts on the finger itself (its press and its
 * lift), and its lift can put something else under the finger: the click a browser sends after a
 * touch would land on that. The touch is refused where it lands, so no click follows it.
 *
 * Never refuse the lift alone. The game under a dialog hears every touch on the page that is not
 * refused, and a finger it heard land and never heard lift it counts as down for good; it counts
 * three, and then answers none (src/core/lostFingers.ts, docs/dev.md "Dialogs and the game's fingers").
 */
export function noClickAfterTouch(el: HTMLElement): void {
  el.addEventListener('touchstart', (e) => {
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
}

/**
 * A studio's voice: `say` speaks one of its `prefix` lines with slots filled, then runs `next`
 * once the line ends (straight away when nothing is spoken). With `always`, `next` also runs
 * when the line does not exist. `hush` drops the pending `next` and stops listening.
 */
export function studioVoice(lines: LinePlayer, prefix: string, always = false) {
  let then: { id: string; next: () => void } | undefined;
  const cues = lineGroup(prefix);
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });
  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = prefix + key;
    if (!cues.includes(id)) return always ? next?.() : undefined;
    for (const [k, v] of Object.entries(slots)) lines.setSlot(k, v);
    const spoken = lines.say(id);
    for (const k of Object.keys(slots)) lines.setSlot(k, '');
    if (next) {
      if (spoken) then = { id, next };
      else next();
    }
  }
  return {
    say,
    hush() {
      then = undefined;
      offSpeak();
    },
  };
}

/** Tap to pick up or slide onto a large seat. Resolve overlapping margins by distance. */
export function rackItem(button: HTMLButtonElement, targets: HTMLElement[], pick: () => void, drop: (i: number) => void) {
  // Where the finger landed, in the page's own px: a turn of the tablet in mid-carry does not move it.
  let start: { id: number; x: number; y: number } | undefined;
  button.onpointerdown = e => {
    if (!e.isPrimary) return;
    start = { id: e.pointerId, ...pagePoint(e) };
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove = e => {
    if (start?.id !== e.pointerId) return;
    const at = pagePoint(e);
    button.style.translate = (at.x - start.x) + 'px ' + (at.y - start.y) + 'px';
    button.style.zIndex = '5';
  };
  button.onlostpointercapture = () => {
    start = undefined;
    button.style.translate = button.style.zIndex = '';
  };
  button.onpointerup = e => {
    if (start?.id !== e.pointerId) return;
    const at = pagePoint(e);
    if (Math.hypot(at.x - start.x, at.y - start.y) < 32) return pick();
    let best = -1, nearest = Infinity;
    targets.forEach((target, i) => {
      const r = pageRect(target);
      const dx = Math.abs(at.x - r.x - r.width / 2);
      const dy = Math.abs(at.y - r.y - r.height / 2);
      if (dx <= r.width / 2 + 36 && dy <= r.height / 2 + 36 && dx < nearest) {
        nearest = dx;
        best = i;
      }
    });
    if (best >= 0) drop(best);
  };
  button.onclick = e => { if (!e.detail) pick(); };
}

/** Tap anywhere on a tile or drag it into the generously padded work area. */
export function rackTile(tile: HTMLButtonElement, target: HTMLElement, choose: () => void) {
  let start: { id: number; x: number; y: number } | undefined;
  tile.onpointerdown = e => {
    if (!e.isPrimary) return;
    start = { id: e.pointerId, ...pagePoint(e) };
    tile.setPointerCapture(e.pointerId);
  };
  tile.onpointermove = e => {
    if (start?.id !== e.pointerId) return;
    const at = pagePoint(e);
    tile.style.zIndex = '2';
    tile.style.transform = `translate(${at.x-start.x}px,${at.y-start.y}px)`;
  };
  tile.onlostpointercapture = () => {
    tile.style.transform = tile.style.zIndex = '';
    start = undefined;
  };
  tile.onpointerup = e => {
    if (start?.id !== e.pointerId) return;
    const at = pagePoint(e);
    const r = pageRect(target);
    const near = at.x >= r.left-56 && at.x <= r.right+56 && at.y >= r.top-56 && at.y <= r.bottom+56;
    if (near || Math.hypot(at.x-start.x, at.y-start.y) <= 60) choose();
  };
  tile.onclick = e => { if (!e.detail) choose(); };
}

/** Big picture buttons support a tap anywhere on the tile or a forgiving drop on the board. */
export function studioRack<T extends string>(
  rack: HTMLElement,
  board: HTMLElement,
  choices: readonly T[],
  paint: (ctx: CanvasRenderingContext2D, choice: T) => void,
  choose: (choice: T, point?: { x: number; y: number }) => void,
): void {
  for (const choice of choices) {
    const tile = document.createElement('button');
    tile.ariaLabel = choice;
    const picture = document.createElement('canvas');
    picture.width = picture.height = 100;
    paint(picture.getContext('2d')!, choice);
    tile.append(picture);
    rack.append(tile);
    let start: { pointerId: number; x: number; y: number } | undefined;
    tile.onpointerdown = (e) => {
      if (!e.isPrimary) return;
      start = { pointerId: e.pointerId, ...pagePoint(e) };
      tile.setPointerCapture(e.pointerId);
      tile.style.zIndex = '1';
    };
    tile.onpointermove = (e) => {
      if (start?.pointerId !== e.pointerId) return;
      const at = pagePoint(e);
      picture.style.translate = at.x - start.x + 'px ' + (at.y - start.y) + 'px';
    };
    tile.onlostpointercapture = () => {
      start = undefined;
      picture.style.translate = '';
      tile.style.zIndex = '';
    };
    tile.onpointerup = (e) => {
      if (start?.pointerId !== e.pointerId) return;
      const at = pagePoint(e);
      if (Math.hypot(at.x - start.x, at.y - start.y) < 24) return choose(choice);
      const box = pageRect(board);
      const norm = (v: number) => Math.max(-1, Math.min(1, v));
      if (at.x >= box.x - 48 && at.x <= (box.x + box.width) + 48 && at.y >= box.y - 48 && at.y <= (box.y + box.height) + 48)
        choose(choice, {
          x: norm((4 * (at.x - box.x)) / box.width - 2),
          y: norm((4 * (at.y - box.y)) / box.height - 2),
        });
    };
    tile.onclick = (e) => {
      if (e.detail === 0) choose(choice);
    };
  }
}
