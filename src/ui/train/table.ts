/**
 * The table itself (train table redo, story tt-05; design discussion 3.2 and 3.7): one canvas for the
 * picture, and over it one real button for each square, so fingers, keys, screen readers and the
 * test tools all have real things to find.
 *
 * Fingers. A square acts when a finger lands on it; nothing waits for the lift and nothing counts
 * time. Every finger is its own: two fingers that land together are two presses, and a finger that
 * rests has done its one press and does nothing more until it moves. A finger that slides tells the
 * screen each square it enters (`onEnter`), and the screen lays or lifts along that path.
 *
 * When a sliding finger enters a square (story tt-01's report, docs/audit/train-fingers.md):
 * - Not before it has moved more than 40 px from where it landed. A press that slips is a press.
 * - Along the way it is going, and before it has a way: when it is a quarter of a square past the
 *   edge of the square it is leaving, that is, a quarter of a square inside the next one.
 * - Across the way it is going: when it is two fifths of a square inside. So a long line that sags
 *   off its row by 40 px, or by half a square, stays on its row; and a finger that turns a corner
 *   still turns it within one square.
 * - A corner cut short lays the corner all the same: when the finger has changed both its column
 *   and its row, the rules fill in the square between (walkable() in trainPress.ts).
 * - Off the mat by more than a quarter of a square, nothing is entered until it comes back.
 * A finger that lifts less than a quarter of the way into a square has not entered it.
 *
 * Keys. The table is one tab stop. The arrow keys move among the squares; Enter or Space is a press
 * (a landing and a lift at once).
 *
 * The picture. Everything is drawn by look.ts from what the screen hands over (`show`). Short
 * answers to a press (a wobble, a ring, a pop, a door, a tool's blink, a quarter turn) are started
 * with `fx`; each also puts a class on its square for as long as it shows, so a tool that cannot
 * see the canvas can still tell that the press was answered. The canvas is drawn only when
 * something changed, and every frame only while something moves.
 */
import { sway } from '../steadyDom';
import { drawMat, drawOnMat, type Box, type LookLayout, type LookPiece, type LookTable, type LookTrain } from './look';

/** A slide lays on a new square only after the finger has moved this far from where it landed (CSS px). */
export const SLIDE_PX = 40;
/** How far inside the next square the finger must be, along its way and across it, in squares. */
export const ENTER_ALONG = 0.25;
export const ENTER_ACROSS = 0.4;

/** The finger id of a press made by a key, or by a tool's click. */
export const KEY_FINGER = -1;

/** Room round the mat on the canvas, for shadows and for what stands taller than its square. */
const BLEED = 28;

/** `visit`: the train stands at this cottage, and its door is open for as long as that lasts. */
export type Fx = 'wobble' | 'ring' | 'blink-turn' | 'blink-rubber' | 'pop' | 'door' | 'visit' | 'spin' | 'laid';
const FX_MS: Record<Fx, number> = { wobble: 320, ring: 600, 'blink-turn': 600, 'blink-rubber': 600, pop: 260, door: 700, visit: 1500, spin: 220, laid: 220 };
/** The answers whose picture changes with every frame (not in Calm Mode). The rest are drawn once when they come and once when they go. */
const LIVELY: ReadonlySet<Fx> = new Set(['wobble', 'spin', 'blink-turn', 'blink-rubber']);
const SWEEP_MS = 420;
/** Calm Mode: how long the picture takes to turn into the next one. */
const FADE_MS = 280;

export interface TableOptions {
  /** Calm Mode, or the device asks for less motion: a wobble is a ring that shows and goes, and nothing slides or spins. */
  calm: boolean;
  /** A finger landed on a square. */
  onLand(finger: number, at: number): void;
  /** A finger that is down came into another square. */
  onEnter(finger: number, at: number): void;
  /** The finger lifted. `taken`: it did not; the browser took it away, or the table let go of it. */
  onLift(finger: number, taken: boolean): void;
  /** The train to draw now. */
  train(): LookTrain | undefined;
  /** The train is moving: the picture is drawn every frame. */
  moving(): boolean;
}

export interface TableView {
  /** The table: the canvas and the squares' buttons, and nothing else. An overlay can cover it without covering the bar. */
  el: HTMLElement;
  /** The squares' buttons, in reading order. The list object stays the same when the table changes size. */
  cells: HTMLButtonElement[];
  /** The table's size in squares. The buttons are made again when it changes. */
  size(cols: number, rows: number): void;
  /** Put the table where the layout has it; `dx`, `dy` is the corner the layout is measured from. */
  place(L: LookLayout, dx: number, dy: number): void;
  /** What lies on the table now. The train is asked for each time the picture is drawn. */
  show(table: LookTable): void;
  /** A short answer on a square. `wait`: it begins after this many ms; a spin holds the piece as it was until then. */
  fx(at: number, kind: Fx, wait?: number): void;
  /** Calm Mode: whatever the picture shows next, it fades into from the picture as it is now. */
  fade(): void;
  /** The pieces that were on the table slide off it (New table). */
  sweepOff(pieces: readonly (LookPiece | null)[]): void;
  /** Every finger that is down is let go, as if it had lifted (the card tray opens over the table). */
  release(): void;
  /** Draw the picture again soon (the train was set down somewhere else, a friend got in). */
  redraw(): void;
  /** The square a finger is on, by where it is on the screen; -1 off the table. */
  squareAt(x: number, y: number): number;
  /** Fingers that are down, and the square each is on. */
  fingers(): Map<number, number>;
  dispose(): void;
}

interface Finger {
  x0: number;
  y0: number;
  x: number;
  y: number;
  col: number;
  row: number;
  /** It has moved more than SLIDE_PX from its landing. */
  slid: boolean;
  /** The way its line is going: along a row or along a column. */
  way?: 'row' | 'column';
}

export function tableView(parent: HTMLElement, opts: TableOptions): TableView {
  const el = document.createElement('div');
  el.className = 'track';
  el.setAttribute('role', 'group');
  el.ariaLabel = 'Table';
  parent.append(el);
  const canvas = document.createElement('canvas');
  canvas.className = 'mat';
  canvas.ariaHidden = 'true';
  el.append(canvas);
  /** The mat alone, kept as a picture: it changes only with the table's size. */
  const mat = document.createElement('canvas');
  let matKey = '';

  const cells: HTMLButtonElement[] = [];
  let cols = 0, rows = 0;
  let L: LookLayout | undefined;
  let table: LookTable | undefined;
  const down = new Map<number, Finger>();
  /** The answers showing now: for each square, each kind and when it began. */
  const showing = new Map<number, Map<Fx, { began: number; timer: number; again: boolean }>>();
  let sweep: { pieces: readonly (LookPiece | null)[]; began: number } | undefined;
  let sweepTimer = 0;
  /** A fade under way: the picture it began from, the picture it goes to (drawn once), and when it began. */
  let fading: { from: HTMLCanvasElement; to?: HTMLCanvasElement; began: number } | undefined;
  let frame = 0;
  /**
   * While the train rides and nothing else changes, only the part of the picture round the train is
   * painted again (the whole table, every frame, cost half the frames on a slow tablet). `whole`: the
   * next paint is of everything. `trainBox`: where the train was painted last.
   * A soft shadow painted in part can come out a few levels of 255 off; the whole paint when the ride
   * ends evens it.
   */
  let whole = true;
  let trainBox: Box | undefined;
  let gone = false;

  // Where things are ---------------------------------------------------------

  /** The mat's place on the screen. A page that lays nothing out (a test page) has no sizes: there the layout's own numbers stand. */
  const box = (): { left: number; top: number; s: number } => {
    const r = el.getBoundingClientRect();
    if (r.width && cols) return { left: r.left, top: r.top, s: r.width / cols };
    return { left: L?.grid.x ?? 0, top: L?.grid.y ?? 0, s: L?.square ?? 1 };
  };
  const squareAt = (x: number, y: number): number => {
    const b = box();
    const col = Math.floor((x - b.left) / b.s), row = Math.floor((y - b.top) / b.s);
    return col < 0 || row < 0 || col >= cols || row >= rows ? -1 : row * cols + col;
  };

  // Fingers ------------------------------------------------------------------

  /** One point of a finger's way: does it come into another square here? */
  function visit(id: number, f: Finger, x: number, y: number): void {
    if (!f.slid) {
      if (Math.hypot(x - f.x0, y - f.y0) <= SLIDE_PX) return;
      f.slid = true;
    }
    const b = box();
    const fx = (x - b.left) / b.s, fy = (y - b.top) / b.s;
    if (fx < -ENTER_ALONG || fy < -ENTER_ALONG || fx > cols + ENTER_ALONG || fy > rows + ENTER_ALONG) return;
    const qx = f.way === 'column' ? ENTER_ACROSS : ENTER_ALONG;
    const qy = f.way === 'row' ? ENTER_ACROSS : ENTER_ALONG;
    let { col, row } = f;
    if (fx - qx >= col + 1) col = Math.floor(fx - qx);
    else if (fx + qx < col) col = Math.floor(fx + qx);
    if (fy - qy >= row + 1) row = Math.floor(fy - qy);
    else if (fy + qy < row) row = Math.floor(fy + qy);
    col = Math.min(cols - 1, Math.max(0, col));
    row = Math.min(rows - 1, Math.max(0, row));
    if (col === f.col && row === f.row) return;
    f.way = Math.abs(col - f.col) >= Math.abs(row - f.row) ? 'row' : 'column';
    f.col = col;
    f.row = row;
    opts.onEnter(id, row * cols + col);
  }

  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || down.has(e.pointerId)) return;
    const cell = (e.target as Element | null)?.closest?.('.cell') as HTMLButtonElement | null;
    const at = cell ? cells.indexOf(cell) : squareAt(e.clientX, e.clientY);
    if (at < 0) return;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // No capture: a finger's moves still come to the square it landed on.
    }
    down.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, col: at % cols, row: Math.floor(at / cols), slid: false });
    opts.onLand(e.pointerId, at);
  });
  el.addEventListener('pointermove', (e) => {
    const f = down.get(e.pointerId);
    if (!f) return;
    // A fast finger is followed in small steps, so it does not jump a square.
    const step = Math.max(1, box().s / 8);
    const n = Math.max(1, Math.ceil(Math.hypot(e.clientX - f.x, e.clientY - f.y) / step));
    const [x0, y0] = [f.x, f.y];
    for (let i = 1; i <= n && down.has(e.pointerId); i++) visit(e.pointerId, f, x0 + ((e.clientX - x0) * i) / n, y0 + ((e.clientY - y0) * i) / n);
    f.x = e.clientX;
    f.y = e.clientY;
  });
  const lift = (e: PointerEvent) => {
    if (!down.delete(e.pointerId)) return;
    opts.onLift(e.pointerId, e.type === 'pointercancel');
  };
  el.addEventListener('pointerup', lift);
  el.addEventListener('pointercancel', lift);
  // The browser's own click after a finger's tap has a count (detail): the landing already acted on it.
  el.addEventListener('click', (e) => {
    if (e.detail) return;
    const cell = (e.target as Element | null)?.closest?.('.cell') as HTMLButtonElement | null;
    const at = cell ? cells.indexOf(cell) : -1;
    if (at < 0) return;
    opts.onLand(KEY_FINGER, at);
    opts.onLift(KEY_FINGER, false);
  });

  // Keys ---------------------------------------------------------------------

  const focusOn = (at: number) => {
    cells.forEach((cell, i) => (cell.tabIndex = i === at ? 0 : -1));
  };
  el.addEventListener('focusin', (e) => {
    const at = cells.indexOf(e.target as HTMLButtonElement);
    if (at >= 0) focusOn(at);
  });
  el.addEventListener('keydown', (e) => {
    const at = cells.indexOf(e.target as HTMLButtonElement);
    if (at < 0) return;
    const [col, row] = [at % cols, Math.floor(at / cols)];
    const to =
      e.key === 'ArrowRight' ? (col < cols - 1 ? at + 1 : at)
      : e.key === 'ArrowLeft' ? (col > 0 ? at - 1 : at)
      : e.key === 'ArrowDown' ? (row < rows - 1 ? at + cols : at)
      : e.key === 'ArrowUp' ? (row > 0 ? at - cols : at)
      : -1;
    if (to < 0) return;
    e.preventDefault();
    if (to === at) return;
    focusOn(to);
    cells[to].focus();
  });

  // The picture --------------------------------------------------------------

  const context = (c: HTMLCanvasElement): CanvasRenderingContext2D | null => {
    try {
      const g = c.getContext('2d');
      return g && typeof g.setTransform === 'function' ? g : null;
    } catch {
      return null;
    }
  };
  const sharp = () => Math.min(2, window.devicePixelRatio || 1);

  function paint(): void {
    frame = 0;
    if (gone || !L || !table) return;
    const g = context(canvas);
    if (!g) return;
    const now = Date.now();
    const k = sharp();
    const [w, h] = [L.grid.w + 2 * BLEED, L.grid.h + 2 * BLEED];
    const key = [w, h, k, table.cols, table.rows, table.home ?? '', table.ground.join('')].join(' ');
    if (fading && now - fading.began >= FADE_MS) {
      fading = undefined;
      whole = true;
    }
    if (fading?.to && !whole && key === matKey) return mix(g, fading.from, fading.to, (now - fading.began) / FADE_MS);
    const train = opts.train();
    const box = roundTrain(train);
    // Only the train has moved since the last paint: paint where it was and where it is. (What shows still, such as
    // a glowing end or an open door, is on the canvas already.)
    const lively = !opts.calm && [...showing.values()].some((kinds) => [...kinds.keys()].some((kind) => LIVELY.has(kind)));
    const part = !whole && key === matKey && !lively && !sweep && opts.moving() && box && trainBox ? union(box, trainBox) : undefined;
    trainBox = box;
    whole = false;
    if (key !== matKey) {
      matKey = key;
      mat.width = canvas.width = Math.round(w * k);
      mat.height = canvas.height = Math.round(h * k);
      const m = context(mat);
      if (m) {
        m.setTransform(k, 0, 0, k, (BLEED - L.grid.x) * k, (BLEED - L.grid.y) * k);
        drawMat(m, L, table);
      }
    }
    g.setTransform(k, 0, 0, k, (BLEED - L.grid.x) * k, (BLEED - L.grid.y) * k);
    g.save();
    if (part) {
      // Everything is drawn as ever, in the same order; the canvas keeps only what falls in this box.
      // Its edges lie on whole pixels: an edge through a pixel would leave a thin line behind at every frame.
      const [ox, oy] = [BLEED - L.grid.x, BLEED - L.grid.y];
      const [x0, y0] = [Math.floor((part.x + ox) * k), Math.floor((part.y + oy) * k)];
      const [x1, y1] = [Math.ceil((part.x + part.w + ox) * k), Math.ceil((part.y + part.h + oy) * k)];
      g.beginPath();
      g.rect(x0 / k - ox, y0 / k - oy, (x1 - x0) / k, (y1 - y0) / k);
      g.clip();
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(mat, 0, 0);
    g.restore();

    if (sweep) {
      // The swept pieces slide off to the side and fade.
      const p = (now - sweep.began) / SWEEP_MS;
      if (p >= 1) sweep = undefined;
      else {
        const shift = new Map<number, readonly [number, number]>();
        const far = p * p * L.square * 1.5;
        sweep.pieces.forEach((piece, at) => {
          if (piece) shift.set(at, [far, 0]);
        });
        g.save();
        g.globalAlpha = 1 - p;
        drawOnMat(g, L, { ...table, pieces: sweep.pieces, shift, train: undefined, glow: undefined });
        g.restore();
      }
    }

    // The answers showing now, as the look draws them.
    const pieces = table.pieces.slice();
    const shift = new Map<number, readonly [number, number]>();
    const rings: number[] = [...(table.rings ?? [])];
    let pop: number | undefined;
    let blink: LookTable['blink'];
    for (const [at, kinds] of showing) {
      for (const [kind, { began, again }] of kinds) {
        const p = Math.min(1, Math.max(0, (now - began) / FX_MS[kind]));
        const piece = pieces[at];
        // A ring asked for again while it shows is two rings: a still ring shown twice would look like nothing.
        const ringHere = () => rings.push(at, ...(again ? [at] : []));
        if (kind === 'wobble') {
          if (opts.calm || !piece) ringHere();
          else shift.set(at, [sway(p, 2) * L.square * 0.05, 0]);
        } else if (kind === 'ring') {
          if (now >= began) ringHere();
        }
        else if (kind === 'pop') pop = at;
        else if ((kind === 'door' || kind === 'visit') && piece) pieces[at] = { ...piece, open: true };
        else if (kind === 'spin' && piece && !opts.calm) pieces[at] = { ...piece, spin: (1 - p) * (Math.PI / 2) };
        else if (kind === 'blink-turn' || kind === 'blink-rubber') blink = { at, tool: kind === 'blink-turn' ? 'turn' : 'rubber', k: opts.calm ? 1 : Math.sin(Math.min(1, p * 1.1) * Math.PI) };
      }
    }
    drawOnMat(g, L, { ...table, pieces, shift, rings, pop, blink, train });
    g.restore();
    if (fading) {
      // The picture it goes to is kept, and the first frame of the fade is the picture it came from.
      fading.to = copy(canvas);
      return mix(g, fading.from, fading.to, (now - fading.began) / FADE_MS);
    }
    const toCome = [...showing.values()].some((kinds) => [...kinds.values()].some((f) => f.began > now));
    if (lively || toCome || sweep || opts.moving()) again();
  }

  const copy = (from: HTMLCanvasElement): HTMLCanvasElement => {
    const to = document.createElement('canvas');
    to.width = from.width;
    to.height = from.height;
    if (from.width && from.height) context(to)?.drawImage(from, 0, 0);
    return to;
  };
  /** Both pictures at once, `p` of the way from the first to the second. What is the same in both does not change at all. */
  function mix(g: CanvasRenderingContext2D, from: HTMLCanvasElement, to: HTMLCanvasElement, p: number): void {
    const k = Math.min(1, Math.max(0, p));
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.globalAlpha = 1 - k;
    if (from.width && from.height) g.drawImage(from, 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = k;
    if (to.width && to.height) g.drawImage(to, 0, 0);
    g.restore();
    again();
  }

  /** Where the engine and its wagon are, with room for what stands up from them, for a hand's lift and for their shadows. */
  function roundTrain(train: LookTrain | undefined): Box | undefined {
    if (!L || !train?.cars?.length) return undefined;
    const s = L.square;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const car of train.cars) {
      const [x, y, up] = [L.grid.x + car.x * s, L.grid.y + car.y * s, (car.lift ?? 0) * s];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y - up), Math.max(x1, x), Math.max(y1, y)];
    }
    // The friends stand in front of an engine that has no wagon; a waving paw is the highest thing.
    const room = s * 0.85;
    return { x: x0 - room, y: y0 - room, w: x1 - x0 + 2 * room, h: y1 - y0 + 2 * room };
  }
  const union = (a: Box, b: Box): Box => {
    const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  };

  /** Paint on the next frame. */
  function again(): void {
    if (frame || gone || typeof window.requestAnimationFrame !== 'function') return;
    frame = window.requestAnimationFrame(paint);
  }
  /** Something other than the moving train changed the picture: paint all of it. */
  function redraw(): void {
    whole = true;
    again();
  }

  function release(): void {
    for (const id of [...down.keys()]) {
      down.delete(id);
      opts.onLift(id, true);
    }
  }

  return {
    el,
    cells,
    size(c, r) {
      if (c === cols && r === rows) return;
      cols = c;
      rows = r;
      for (const cell of cells) cell.remove();
      cells.length = 0;
      el.style.setProperty('--cols', String(cols));
      el.style.setProperty('--rows', String(rows));
      for (let at = 0; at < cols * rows; at++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'cell';
        cell.tabIndex = at === 0 ? 0 : -1;
        el.append(cell);
        cells.push(cell);
      }
      // A finger that was down on the old table has no square on the new one.
      release();
      for (const kinds of showing.values()) for (const { timer } of kinds.values()) window.clearTimeout(timer);
      showing.clear();
      sweep = undefined;
      fading = undefined;
      el.classList.remove('sweeping');
    },
    place(layout, dx, dy) {
      L = layout;
      Object.assign(el.style, { left: L.grid.x - dx + 'px', top: L.grid.y - dy + 'px', width: L.grid.w + 'px', height: L.grid.h + 'px' });
      el.style.setProperty('--square', L.square + 'px');
      Object.assign(canvas.style, { left: -BLEED + 'px', top: -BLEED + 'px', width: L.grid.w + 2 * BLEED + 'px', height: L.grid.h + 2 * BLEED + 'px' });
      redraw();
    },
    show(t) {
      table = t;
      redraw();
    },
    fx(at, kind, wait = 0) {
      const cell = cells[at];
      if (!cell) return;
      const kinds = showing.get(at) ?? new Map<Fx, { began: number; timer: number; again: boolean }>();
      showing.set(at, kinds);
      const was = kinds.get(kind);
      window.clearTimeout(was?.timer);
      // The same answer asked for while it still shows starts over, and shows that it did (see `ringHere`).
      const again = !!was && !was.again;
      cell.classList.add('fx-' + kind);
      cell.classList.toggle('fx-again', again);
      const timer = window.setTimeout(() => {
        cell.classList.remove('fx-' + kind, 'fx-again');
        kinds.delete(kind);
        if (!kinds.size) showing.delete(at);
        redraw();
      }, wait + FX_MS[kind]);
      kinds.set(kind, { began: Date.now() + wait, timer, again });
      redraw();
    },
    sweepOff(pieces) {
      if (opts.calm || !pieces.some(Boolean)) return;
      sweep = { pieces, began: Date.now() };
      // The canvas shows them sliding off; the class says so to a tool that cannot see the canvas.
      el.classList.add('sweeping');
      window.clearTimeout(sweepTimer);
      sweepTimer = window.setTimeout(() => el.classList.remove('sweeping'), SWEEP_MS);
      redraw();
    },
    fade() {
      if (!canvas.width || !context(canvas)) return;
      // A fade still under way is what shows now: the next one begins from there.
      fading = { from: copy(canvas), began: Date.now() };
      redraw();
    },
    release,
    redraw,
    squareAt,
    fingers: () => new Map([...down].map(([id, f]) => [id, f.row * cols + f.col])),
    dispose() {
      gone = true;
      if (frame && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(frame);
      for (const kinds of showing.values()) for (const { timer } of kinds.values()) window.clearTimeout(timer);
      window.clearTimeout(sweepTimer);
      showing.clear();
      down.clear();
    },
  };
}
