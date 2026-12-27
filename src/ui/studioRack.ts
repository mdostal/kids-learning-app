import { lineGroup } from '../content';
import type { LinePlayer } from '../core/lines';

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

/** Rules a studio may turn on for its rack. With none, the rack is as every studio has it. */
export interface RackRules {
  /** A dragged item is laid only when it is let go inside a target: no slack round the targets. */
  inside?: boolean;
  /** False for a tool: it is picked by a tap (a press and a lift on it) and is never dragged. */
  drag?: boolean;
  /** Any finger may pick or drag the item, not only the first finger down. */
  anyFinger?: boolean;
}

/** Tap to pick up or slide onto a large seat. Resolve overlapping margins by distance. */
export function rackItem(button: HTMLButtonElement, targets: HTMLElement[], pick: () => void, drop: (i: number) => void, rules: RackRules = {}) {
  let start: PointerEvent | undefined;
  button.onpointerdown = e => {
    // The first finger of a touch: no other can be down, so one still counted lost its lift.
    if (rules.anyFinger && e.isPrimary) button.onlostpointercapture!(e);
    if (rules.anyFinger ? !!start || e.button > 0 : !e.isPrimary) return;
    start = e;
    if (rules.anyFinger) {
      try {
        button.setPointerCapture(e.pointerId);
      } catch {
        // No capture: the lift still reaches the item while the finger stays on it.
      }
    } else button.setPointerCapture(e.pointerId);
  };
  button.onpointermove = e => {
    if (start?.pointerId !== e.pointerId || rules.drag === false) return;
    button.style.translate = (e.clientX - start.clientX) + 'px ' + (e.clientY - start.clientY) + 'px';
    button.style.zIndex = '5';
  };
  button.onlostpointercapture = () => {
    start = undefined;
    button.style.translate = button.style.zIndex = '';
  };
  if (rules.anyFinger) button.onpointercancel = button.onlostpointercapture;
  button.onpointerup = e => {
    if (start?.pointerId !== e.pointerId) return;
    const from = start;
    if (rules.anyFinger) button.onlostpointercapture!(e);
    if (rules.drag === false) {
      // A tool: the lift must be on the tool itself. A page that lays nothing out has no sizes; there the lift counts.
      const r = button.getBoundingClientRect();
      if (!r.width || (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) pick();
      return;
    }
    if (Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < 32) return pick();
    let best = -1, nearest = Infinity;
    const slack = rules.inside ? 0 : 36;
    targets.forEach((target, i) => {
      const r = target.getBoundingClientRect();
      const dx = Math.abs(e.clientX - r.x - r.width / 2);
      const dy = Math.abs(e.clientY - r.y - r.height / 2);
      if (dx <= r.width / 2 + slack && dy <= r.height / 2 + slack && dx < nearest) {
        nearest = dx;
        best = i;
      }
    });
    if (best >= 0) drop(best);
  };
  button.onclick = e => { if (!e.detail) pick(); };
}
