/**
 * The code-drawn look of the train table (epic train-table, design-discussion.md 3.7): a wooden railway
 * on a felt mat, seen from the front and a little above. Everything here is drawn with plain canvas calls.
 * No emoji, no picture files, no game imports beyond two types, so the build story can lift it as it is.
 *
 * What it draws is told to it (`LookTable`): the squares' ground, each piece and the sides its rail ends
 * on, the train's route, the held tool. It decides nothing about the rules.
 *
 * Sizes are CSS pixels. `lookLayout` holds the sum from the design's size table; every drawing scales
 * with the square.
 */
import type { Dir, Ground } from '../../src/core/lantern/train';

export type LookKind = 'track' | 'switch' | 'bridge' | 'tunnel' | 'chime' | 'cottage' | 'shed';

export interface LookPiece {
  kind: LookKind;
  /** The sides the rail ends on. A switch lists its trunk, then straight on, then its side branch. */
  ends: readonly Dir[];
  /** Which branch a switch is set to (0 straight on, 1 the side branch). */
  to?: 0 | 1;
}

export const rackItems = ['track', 'switch', 'bridge', 'tunnel', 'chime', 'cottage', 'rubber'] as const;
export type RackItem = (typeof rackItems)[number];
export const barButtons = ['back', 'say', 'goals', 'friends', 'whistle', 'undo', 'new', 'go'] as const;
export type BarButton = (typeof barButtons)[number];
export const barWords: Record<BarButton, string> = {
  back: 'Back', say: 'Say again', goals: 'Goals', friends: 'Friends', whistle: 'Whistle', undo: 'Undo', new: 'New table', go: 'GO',
};

export interface LookTrain {
  /** The squares the train is on its way through, in order. One square (the shed) when it is at home. */
  route: readonly number[];
  /** How far along the route the engine's middle is, in squares of rail. */
  at: number;
  /** The colour of the friend in the wagon, if one rides. */
  friend?: string;
}

export interface LookTable {
  cols: number;
  rows: number;
  ground: readonly Ground[];
  pieces: readonly (LookPiece | null)[];
  train?: LookTrain;
  /** A loose end that glows: the square and the side the rail ends on. */
  glow?: { at: number; side: Dir };
  /** The square whose turn mark shows. */
  turn?: number;
  held: RackItem;
  hand: 'left' | 'right';
  /** The child's "Words on signs" switch. */
  words: boolean;
  /** The train is running: GO shows its red square. */
  running?: boolean;
  /**
   * How the rail is drawn on its plank. `sleepers` (the design's words): sleepers and two raised rails.
   * `grooves`: the real toy's plank with two routed grooves and nothing else.
   */
  rails?: 'sleepers' | 'grooves';
}

export interface Box { x: number; y: number; w: number; h: number }
export interface LookLayout {
  bar: Box;
  /** The felt mat. */
  table: Box;
  /** The squares, in the middle of the mat. */
  grid: Box;
  rack: Box;
  square: number;
  buttons: { id: BarButton; box: Box }[];
  items: { id: RackItem; box: Box }[];
}

export const LOOK_FONT = 'ui-rounded, "Baloo 2", "Nunito", system-ui, sans-serif';
/** The turn mark is a button: 88 px across at every table size. */
export const TURN_MARK = 88;

const MARGIN = 12, BAR = 88, GAP = 8, RACK = 104, BUTTON = 88, GO = 120;
const TAU = Math.PI * 2;
/** How much of a thing's height shows: it stands up towards the top of the screen. */
const K = 0.5;
const PLANK = 0.38, GAUGE = 0.105, TIE = 0.31, TRIM = 0.1;
/** The train is drawn a little larger than its rail's gauge asks for, as a toy engine is. */
const TRAIN = 1.15;

const V: Record<Dir, readonly [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const BACK: Record<Dir, Dir> = { n: 's', e: 'w', s: 'n', w: 'e' };
const TURN: Record<Dir, Dir> = { n: 'e', e: 's', s: 'w', w: 'n' };

const C = {
  felt: '#8fc46b', feltLight: '#a9d884', feltDark: '#72a853',
  river: '#62b3e3', riverDark: '#3f8dc2', riverLight: '#a4d8f5',
  hill: '#5f9b48', hillLight: '#93cc70', hillDark: '#3d7335',
  wood: '#e8ba79', woodLight: '#f9dfb0', woodSide: '#a66a36', tie: '#cb9054', tieDark: '#9a6233',
  rail: '#7d4f2c', railDark: '#55331a', railLight: '#bb8553', railDim: '#b58a5e',
  table: '#cf9456', tableLight: '#e0ac6f', tableDark: '#b3763c', tray: '#b3763c',
  cream: '#fff6e3', ink: '#2b2018', edge: '#8a5a2e', lip: '#6f4628',
  red: '#d8443c', redDark: '#a82f2a', redLight: '#f07264', blue: '#4f86c6', blueDark: '#335f9c', blueLight: '#7fb0e6',
  teal: '#4ba3a8', tealDark: '#327c80', tealLight: '#7cc7cb', gold: '#f4c04e', goldDark: '#b8801f', dark: '#2a241c',
  green: '#3fae5a', greenDark: '#2a8443', shadow: 'rgba(30,45,20,.38)',
};

type G = CanvasRenderingContext2D;
interface Cell { x: number; y: number; s: number }

// Layout ---------------------------------------------------------------------

/**
 * Where everything is, from the design's size table: a 12 px margin, an 88 px bar, an 8 px gap, a rack
 * 104 px wide on the child's hand side, and the largest square that lets 8 by 5 fit in what is left.
 * The square is rounded down to an even number so the middle of every side is a whole pixel
 * (130 at 1180 by 820, 110 at 1024 by 768).
 */
export function lookLayout(width: number, height: number, hand: 'left' | 'right' = 'right', cols = 8, rows = 5): LookLayout {
  const w = width - 2 * MARGIN, h = height - 2 * MARGIN;
  const left = hand === 'left';
  const table: Box = { x: MARGIN + (left ? RACK + GAP : 0), y: MARGIN + BAR + GAP, w: w - RACK - GAP, h: h - BAR - GAP };
  const rack: Box = { x: left ? MARGIN : MARGIN + w - RACK, y: table.y, w: RACK, h: table.h };
  const square = 2 * Math.floor(Math.min(table.h / rows, table.w / cols) / 2);
  const grid: Box = {
    x: table.x + Math.round((table.w - square * cols) / 2), y: table.y + Math.round((table.h - square * rows) / 2),
    w: square * cols, h: square * rows,
  };
  const bar: Box = { x: MARGIN, y: MARGIN, w, h: BAR };
  const flip = (b: Box): Box => (left ? { ...b, x: bar.x + bar.w - (b.x - bar.x) - b.w } : b);
  const buttons = barButtons.map((id, i) => {
    const fromEnd = barButtons.length - 1 - i;
    const x = i < 5 ? bar.x + i * (BUTTON + GAP) : bar.x + bar.w - GO - (fromEnd ? fromEnd * (BUTTON + GAP) : 0);
    return { id, box: flip({ x, y: bar.y, w: id === 'go' ? GO : BUTTON, h: BUTTON }) };
  });
  const gap = (rack.h - rackItems.length * BUTTON) / (rackItems.length + 1);
  const items = rackItems.map((id, i) => ({
    id, box: { x: rack.x + (RACK - BUTTON) / 2, y: Math.round(rack.y + gap + i * (BUTTON + gap)), w: BUTTON, h: BUTTON },
  }));
  return { bar, table, grid, rack, square, buttons, items };
}

function cellOf(L: LookLayout, t: { cols: number }, at: number): Cell {
  return { x: L.grid.x + (at % t.cols) * L.square, y: L.grid.y + Math.floor(at / t.cols) * L.square, s: L.square };
}

// Small helpers --------------------------------------------------------------

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** A colour moved towards white (k above 0) or black (k below 0). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = k > 0 ? 255 : 0, f = Math.abs(k);
  const ch = (v: number) => Math.round(v + (to - v) * f);
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

function rr(g: G, x: number, y: number, w: number, h: number, r: number | number[]) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
function disc(g: G, x: number, y: number, r: number) {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
}
function oval(g: G, x: number, y: number, rx: number, ry: number) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
}
function soft(g: G, s: number, k = 1) {
  g.shadowColor = C.shadow;
  g.shadowBlur = s * 0.06 * k;
  g.shadowOffsetX = s * 0.025 * k;
  g.shadowOffsetY = s * 0.045 * k;
}
function line(g: G, x0: number, y0: number, x1: number, y1: number) {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}

// Rail geometry --------------------------------------------------------------

/** One stretch of rail inside a square: a straight line, or a quarter circle about the square's corner. */
interface Seg { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number; r: number; a0: number; a1: number; len: number }

/** From side `a` to side `b` of a square. With no `a` it is a stub from just behind the middle. */
function seg(c: Cell, a: Dir | null, b: Dir): Seg {
  const h = c.s / 2, mx = c.x + h, my = c.y + h;
  const x1 = mx + V[b][0] * h, y1 = my + V[b][1] * h;
  if (!a || a === BACK[b]) {
    const k = a ? h : c.s * 0.2;
    return { x0: mx - V[b][0] * k, y0: my - V[b][1] * k, x1, y1, cx: 0, cy: 0, r: 0, a0: 0, a1: 0, len: h + k };
  }
  const cx = mx + (V[a][0] + V[b][0]) * h, cy = my + (V[a][1] + V[b][1]) * h;
  const x0 = mx + V[a][0] * h, y0 = my + V[a][1] * h;
  const a0 = Math.atan2(y0 - cy, x0 - cx);
  let a1 = Math.atan2(y1 - cy, x1 - cx);
  if (a1 - a0 > Math.PI) a1 -= TAU;
  if (a0 - a1 > Math.PI) a1 += TAU;
  return { x0, y0, x1, y1, cx, cy, r: h, a0, a1, len: (h * Math.PI) / 2 };
}

/** The point a fraction `t` along a stretch, `off` pixels to the right of travel, and the heading there. */
function pointAt(s: Seg, t: number, off = 0): [number, number, number] {
  if (!s.r) {
    const dx = s.x1 - s.x0, dy = s.y1 - s.y0, a = Math.atan2(dy, dx);
    return [s.x0 + dx * t - Math.sin(a) * off, s.y0 + dy * t + Math.cos(a) * off, a];
  }
  const dir = Math.sign(s.a1 - s.a0), th = s.a0 + (s.a1 - s.a0) * t, r = s.r - dir * off;
  return [s.cx + Math.cos(th) * r, s.cy + Math.sin(th) * r, th + (dir * Math.PI) / 2];
}

function trace(p: Path2D, s: Seg, off = 0, t0 = 0, t1 = 1) {
  const [x, y] = pointAt(s, t0, off);
  p.moveTo(x, y);
  if (!s.r) {
    const [u, v] = pointAt(s, t1, off);
    p.lineTo(u, v);
    return;
  }
  const d = s.a1 - s.a0;
  p.arc(s.cx, s.cy, s.r - Math.sign(d) * off, s.a0 + d * t0, s.a0 + d * t1, d < 0);
}

/** A stretch as it is drawn: cut short at a loose end, with its sleepers. `dim` is a switch's unset branch. */
interface Run { seg: Seg; t0: number; t1: number; dim: boolean; ties: number[]; looseA: boolean; looseB: boolean }

function runsOf(c: Cell, p: LookPiece, loose: (d: Dir) => boolean): Run[] {
  const run = (a: Dir | null, b: Dir, dim = false, from = 0): Run => {
    const s = seg(c, a, b);
    const cut = (TRIM * c.s) / s.len, over = 0.5 / s.len;
    const looseA = !!a && loose(a), looseB = loose(b);
    const t0 = looseA ? cut : a ? -over : 0, t1 = looseB ? 1 - cut : 1 + over;
    const n = s.r ? 3 : a ? 4 : 3;
    const ties = Array.from({ length: n }, (_, i) => (i + 0.5) / n).filter((t) => t > from && t > t0 + 0.04 && t < t1 - 0.04);
    return { seg: s, t0, t1, dim, ties, looseA, looseB };
  };
  const e = p.ends;
  if (!e.length) return [];
  if (e.length === 1) return [run(null, e[0])];
  if (p.kind === 'switch' && e.length === 3) {
    const set = p.to ? 2 : 1, other = p.to ? 1 : 2;
    return [run(e[0], e[other], true, 0.5), run(e[0], e[set])];
  }
  return [run(e[0], e[1])];
}

// The mat --------------------------------------------------------------------

/** The wooden table top the mat, the bar and the rack lie on. */
export function drawTableTop(g: G, width: number, height: number) {
  const wood = g.createLinearGradient(0, 0, width, height);
  wood.addColorStop(0, C.tableLight);
  wood.addColorStop(0.55, C.table);
  wood.addColorStop(1, C.tableDark);
  g.fillStyle = wood;
  g.fillRect(0, 0, width, height);
  // The joins between the table's boards.
  g.lineWidth = 2;
  for (let y = 150; y < height; y += 170) {
    g.strokeStyle = 'rgba(90,50,20,.13)';
    line(g, 0, y, width, y);
    g.strokeStyle = 'rgba(255,235,200,.16)';
    line(g, 0, y + 2, width, y + 2);
  }
}

/** The felt mat: wool green, lit from the upper left, with a stitched hem and faint stitches between squares. */
export function drawMat(g: G, L: LookLayout, t: LookTable) {
  const { table: m, grid, square: s } = L;
  g.save();
  soft(g, s, 1.4);
  g.fillStyle = C.feltDark;
  rr(g, m.x, m.y, m.w, m.h, 20);
  g.fill();
  g.restore();
  g.save();
  rr(g, m.x, m.y, m.w, m.h, 20);
  g.clip();
  const light = g.createLinearGradient(m.x, m.y, m.x + m.w * 0.8, m.y + m.h);
  light.addColorStop(0, C.feltLight);
  light.addColorStop(0.5, C.felt);
  light.addColorStop(1, C.feltDark);
  g.fillStyle = light;
  g.fillRect(m.x, m.y, m.w, m.h);
  river(g, L, t);
  // Wool fibres: short strokes, light and dark, the same every time.
  const rnd = random(11);
  g.lineWidth = 1;
  g.lineCap = 'round';
  const fibres = Math.round((m.w * m.h) / 220);
  for (let i = 0; i < fibres; i++) {
    const x = m.x + rnd() * m.w, y = m.y + rnd() * m.h, a = rnd() * TAU, len = 2 + rnd() * 5;
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,.13)' : 'rgba(35,75,25,.12)';
    line(g, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
  }
  // The lamp: a warm pool of light at the upper left, falling away towards the lower right.
  const lamp = g.createRadialGradient(m.x + m.w * 0.12, m.y + m.h * 0.05, 10, m.x + m.w * 0.12, m.y + m.h * 0.05, m.w * 0.75);
  lamp.addColorStop(0, 'rgba(255,238,170,.3)');
  lamp.addColorStop(1, 'rgba(255,238,170,0)');
  g.fillStyle = lamp;
  g.fillRect(m.x, m.y, m.w, m.h);
  const dusk = g.createRadialGradient(m.x + m.w * 0.3, m.y + m.h * 0.3, m.w * 0.45, m.x + m.w * 0.3, m.y + m.h * 0.3, m.w * 0.95);
  dusk.addColorStop(0, 'rgba(20,55,25,0)');
  dusk.addColorStop(1, 'rgba(20,55,25,.2)');
  g.fillStyle = dusk;
  g.fillRect(m.x, m.y, m.w, m.h);
  // Quilting between the squares.
  g.strokeStyle = 'rgba(45,95,35,.26)';
  g.lineWidth = 1.5;
  g.setLineDash([3, 8]);
  for (let c = 1; c < t.cols; c++) line(g, grid.x + c * s, m.y, grid.x + c * s, m.y + m.h);
  for (let r = 0; r <= t.rows; r++) line(g, m.x, grid.y + r * s, m.x + m.w, grid.y + r * s);
  g.restore();
  // The hem.
  g.strokeStyle = 'rgba(255,255,255,.6)';
  g.lineWidth = 2;
  g.setLineDash([8, 6]);
  rr(g, m.x + 6, m.y + 6, m.w - 12, m.h - 12, 15);
  g.stroke();
  g.setLineDash([]);
}

/** The river: a blue felt ribbon sewn on, running through its squares and off the mat's edge. */
function river(g: G, L: LookLayout, t: LookTable) {
  const s = L.square, h = s / 2, w = s * 0.62;
  const wet = (at: number | undefined) => at !== undefined && t.ground[at] === 'river';
  const band = new Path2D();
  const hems: [number, number, number, number][] = [];
  let any = false;
  t.ground.forEach((gr, at) => {
    if (gr !== 'river') return;
    any = true;
    const c = cellOf(L, t, at), mx = c.x + h, my = c.y + h;
    const col = at % t.cols, row = Math.floor(at / t.cols);
    const next = (d: Dir): number | undefined => {
      const x = col + V[d][0], y = row + V[d][1];
      return x < 0 || y < 0 || x >= t.cols || y >= t.rows ? undefined : y * t.cols + x;
    };
    // An arm to each river square beside this one. At the table's edge the ribbon runs on off the mat.
    const arms: [Dir, number][] = [];
    for (const d of ['n', 'e', 's', 'w'] as const) {
      const n = next(d);
      if (n !== undefined ? wet(n) : wet(next(BACK[d]))) arms.push([d, n !== undefined ? h + 0.5 : h + Math.max(L.table.w, L.table.h)]);
    }
    if (!arms.length) {
      band.moveTo(mx, my);
      band.lineTo(mx + 0.01, my);
      return;
    }
    for (const [d, far] of arms) {
      band.moveTo(mx, my);
      band.lineTo(mx + V[d][0] * far, my + V[d][1] * far);
      for (const side of [-1, 1]) {
        const ox = -V[d][1] * side * (w / 2 - 6), oy = V[d][0] * side * (w / 2 - 6);
        hems.push([mx + ox, my + oy, mx + V[d][0] * far + ox, my + V[d][1] * far + oy]);
      }
    }
  });
  if (!any) return;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = C.riverDark;
  g.lineWidth = w + 3;
  g.stroke(band);
  g.strokeStyle = C.river;
  g.lineWidth = w;
  g.stroke(band);
  g.strokeStyle = 'rgba(164,216,245,.5)';
  g.lineWidth = w * 0.45;
  g.stroke(band);
  g.strokeStyle = 'rgba(255,255,255,.75)';
  g.lineWidth = 1.5;
  g.setLineDash([5, 5]);
  for (const [x0, y0, x1, y1] of hems) line(g, x0, y0, x1, y1);
  g.setLineDash([]);
  // Ripples.
  const rnd = random(5);
  g.strokeStyle = 'rgba(255,255,255,.6)';
  g.lineWidth = Math.max(2, s * 0.018);
  t.ground.forEach((gr, at) => {
    if (gr !== 'river') return;
    const c = cellOf(L, t, at);
    for (let i = 0; i < 2; i++) {
      const x = c.x + h + (rnd() - 0.5) * w * 0.5, y = c.y + s * (0.2 + 0.5 * i + rnd() * 0.15), r = s * 0.06;
      g.beginPath();
      g.moveTo(x - r, y);
      g.quadraticCurveTo(x - r / 2, y - r * 0.7, x, y);
      g.quadraticCurveTo(x + r / 2, y + r * 0.7, x + r, y);
      g.stroke();
    }
  });
  g.restore();
}

// Rails ----------------------------------------------------------------------

/** Every rail of the table in one go, layer by layer, so both sides of a join are the same pixels. */
function paintTrack(g: G, runs: Run[], s: number, grooves = false) {
  if (!runs.length) return;
  const w = s * PLANK;
  const plank = new Path2D();
  for (const r of runs) trace(plank, r.seg, 0, r.t0, r.t1);
  g.save();
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  // The plank's near edge, and its shadow on the felt.
  g.save();
  g.translate(0, s * 0.035);
  soft(g, s);
  g.strokeStyle = C.woodSide;
  g.lineWidth = w;
  g.stroke(plank);
  g.restore();
  // A light edge where the wood faces the lamp, then the top.
  g.save();
  g.translate(-0.9, -0.9);
  g.strokeStyle = C.woodLight;
  g.lineWidth = w;
  g.stroke(plank);
  g.restore();
  g.strokeStyle = C.wood;
  g.lineWidth = w - 1.8;
  g.stroke(plank);
  if (grooves) {
    // Two routed grooves: the wall nearest the lamp is in shade, the far wall catches the light.
    for (const dim of [true, false]) {
      const cut = new Path2D();
      for (const r of runs) if (r.dim === dim) for (const side of [-1, 1]) trace(cut, r.seg, side * s * GAUGE, r.t0, r.t1);
      for (const [o, colour] of [[-1, dim ? C.tie : C.railDark], [1, C.woodLight], [0, dim ? '#cf9c5e' : '#9c6836']] as const) {
        g.save();
        g.translate(o, o);
        g.strokeStyle = colour;
        g.lineWidth = s * 0.055 - Math.abs(o);
        g.stroke(cut);
        g.restore();
      }
    }
    g.restore();
    return;
  }
  // Sleepers.
  const ties = new Path2D();
  for (const r of runs) {
    for (const t of r.ties) {
      const [x0, y0] = pointAt(r.seg, t, (-s * TIE) / 2), [x1, y1] = pointAt(r.seg, t, (s * TIE) / 2);
      ties.moveTo(x0, y0);
      ties.lineTo(x1, y1);
    }
  }
  g.lineCap = 'round';
  g.lineWidth = s * 0.062;
  g.save();
  g.translate(0.8, 1.6);
  g.strokeStyle = C.tieDark;
  g.stroke(ties);
  g.restore();
  g.strokeStyle = C.tie;
  g.stroke(ties);
  // The two rails: a switch's unset branch first and paler, the set one over it.
  g.lineCap = 'butt';
  for (const dim of [true, false]) {
    const rails = new Path2D();
    for (const r of runs) if (r.dim === dim) for (const side of [-1, 1]) trace(rails, r.seg, side * s * GAUGE, r.t0, r.t1);
    g.save();
    g.translate(0, s * 0.016);
    g.strokeStyle = dim ? C.tieDark : C.railDark;
    g.lineWidth = s * 0.05;
    g.stroke(rails);
    g.restore();
    g.strokeStyle = dim ? C.railDim : C.rail;
    g.lineWidth = s * 0.05;
    g.stroke(rails);
    g.save();
    g.translate(-s * 0.012, -s * 0.012);
    g.strokeStyle = dim ? C.woodLight : C.railLight;
    g.lineWidth = Math.max(1, s * 0.014);
    g.stroke(rails);
    g.restore();
  }
  g.restore();
}

/** The round peg of the toy: bare at a loose end, set into its hole where two pieces join. */
function paintPeg(g: G, x: number, y: number, a: number, s: number, loose: boolean) {
  const dx = Math.cos(a), dy = Math.sin(a), r = s * 0.036, kx = x + dx * s * 0.05, ky = y + dy * s * 0.05;
  g.save();
  g.lineCap = 'butt';
  if (loose) {
    for (const [oy, colour] of [[s * 0.03, C.woodSide], [0, C.wood]] as const) {
      g.save();
      g.translate(0, oy);
      if (oy) soft(g, s, 0.6);
      g.fillStyle = g.strokeStyle = colour;
      g.lineWidth = s * 0.05;
      line(g, x - dx, y - dy, kx, ky);
      disc(g, kx, ky, r);
      g.fill();
      g.restore();
    }
    g.fillStyle = C.woodLight;
    disc(g, kx - r * 0.25, ky - r * 0.25, r * 0.45);
    g.fill();
  } else {
    const w = (s * PLANK) / 2 - 1;
    g.strokeStyle = 'rgba(110,62,25,.6)';
    g.lineWidth = 1.2;
    line(g, x - dy * w, y + dx * w, x + dy * w, y - dx * w);
    g.fillStyle = C.woodLight;
    disc(g, kx, ky, r);
    g.fill();
    g.stroke();
  }
  g.restore();
}

// Things that stand up -------------------------------------------------------

/** A wooden block: its top, and the face towards the child. */
function block(g: G, x: number, y: number, w: number, d: number, z0: number, z1: number, top: string, front: string, r = 3) {
  g.fillStyle = front;
  rr(g, x, y + d - z1 * K - r, w, (z1 - z0) * K + r, [0, 0, r, r]);
  g.fill();
  g.fillStyle = top;
  rr(g, x, y - z1 * K, w, d, r);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.4)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(x + 1, y - z1 * K + d - r);
  g.lineTo(x + 1, y - z1 * K + r);
  g.quadraticCurveTo(x + 1, y - z1 * K + 1, x + r, y - z1 * K + 1);
  g.lineTo(x + w - r, y - z1 * K + 1);
  g.stroke();
}

/** A roof with its ridge running left to right: the far slope, the near slope, the eave. */
function roof(g: G, x: number, y: number, w: number, d: number, h: number, rise: number, o: number, colour: string) {
  const yb = y - o - h * K, yf = y + d + o - h * K, yr = Math.max(yb + 2, y + d / 2 - (h + rise) * K), r = o + 2;
  g.fillStyle = shade(colour, -0.28);
  rr(g, x - o, yr, w + 2 * o, yf - yr + 3, [0, 0, r, r]);
  g.fill();
  g.fillStyle = shade(colour, 0.2);
  rr(g, x - o, yb, w + 2 * o, yr - yb, [r, r, 0, 0]);
  g.fill();
  g.fillStyle = colour;
  rr(g, x - o, yr, w + 2 * o, yf - yr, [0, 0, r, r]);
  g.fill();
  g.strokeStyle = shade(colour, 0.45);
  g.lineWidth = 2;
  line(g, x - o + 2, yr, x + w + o - 2, yr);
}

/** A block-built house: walls, a door and windows on the near wall, a red roof and a chimney. */
function house(g: G, s: number, x: number, y: number, w: number, d: number, windows: number) {
  const h = s * 0.34, top = y + d - h * K;
  g.save();
  soft(g, s);
  g.fillStyle = shade(C.wood, -0.12);
  rr(g, x, top, w, h * K, [0, 0, 3, 3]);
  g.fill();
  g.restore();
  const wall = g.createLinearGradient(x, 0, x + w, 0);
  wall.addColorStop(0, '#f6dcae');
  wall.addColorStop(1, '#dfb47a');
  g.fillStyle = wall;
  rr(g, x, top, w, h * K, [0, 0, 3, 3]);
  g.fill();
  // The door: an arch block. The windows: warm lamps inside.
  const dw = Math.min(w * 0.3, s * 0.11), dh = h * K * 0.8, dx = windows ? x + w * 0.5 - dw / 2 : x + w / 2 - dw / 2;
  g.fillStyle = C.teal;
  rr(g, dx, y + d - dh, dw, dh, [dw / 2, dw / 2, 0, 0]);
  g.fill();
  g.fillStyle = C.gold;
  disc(g, dx + dw * 0.72, y + d - dh * 0.42, Math.max(1, s * 0.01));
  g.fill();
  const ww = s * 0.075;
  for (let i = 0; i < windows; i++) {
    const wx = i ? x + w * 0.8 - ww / 2 : x + w * 0.2 - ww / 2, wy = y + d - h * K * 0.78;
    g.fillStyle = '#ffca6a';
    rr(g, wx, wy, ww, ww, 2);
    g.fill();
    g.strokeStyle = C.edge;
    g.lineWidth = 1.5;
    g.stroke();
  }
  // The chimney stands behind the ridge.
  const rise = s * 0.2, yr = y + d / 2 - (h + rise) * K;
  g.fillStyle = shade(C.red, -0.35);
  rr(g, x + w * 0.72, yr - s * 0.07, s * 0.07, s * 0.1, 2);
  g.fill();
  g.fillStyle = shade(C.wood, -0.05);
  rr(g, x + w * 0.72 - 1, yr - s * 0.085, s * 0.07 + 2, s * 0.03, 2);
  g.fill();
  roof(g, x, y, w, d, h, rise, s * 0.035, C.red);
}

/** A stuffed felt hill, stitched round the bottom. `mouths` are the sides a rail goes in. */
function mound(g: G, c: Cell, mouths: readonly Dir[]) {
  const s = c.s, mx = c.x + s / 2, my = c.y + s / 2, rx = s * 0.4, ry = s * 0.34, cy = my - s * 0.03;
  g.save();
  soft(g, s, 1.3);
  g.fillStyle = C.hillDark;
  oval(g, mx, cy, rx, ry);
  g.fill();
  g.restore();
  const light = g.createRadialGradient(mx - rx * 0.4, cy - ry * 0.5, 2, mx, cy, rx * 1.15);
  light.addColorStop(0, C.hillLight);
  light.addColorStop(0.6, C.hill);
  light.addColorStop(1, C.hillDark);
  g.fillStyle = light;
  oval(g, mx, cy, rx, ry);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.45)';
  g.lineWidth = 1.5;
  g.setLineDash([5, 5]);
  oval(g, mx, cy, rx - 5, ry - 5);
  g.stroke();
  g.setLineDash([]);
  g.lineCap = 'round';
  for (const d of mouths) {
    if (d === 'n') continue;
    g.fillStyle = C.dark;
    g.strokeStyle = C.tie;
    g.lineWidth = s * 0.04;
    if (d === 's') {
      const hw = s * 0.215, base = cy + ry + s * 0.02, up = s * 0.3;
      g.beginPath();
      g.moveTo(mx - hw, base);
      g.lineTo(mx - hw, base - up + hw);
      g.arc(mx, base - up + hw, hw, Math.PI, 0);
      g.lineTo(mx + hw, base);
      g.fill();
      g.stroke();
      g.strokeStyle = C.woodLight;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(mx, base - up + hw, hw + s * 0.012, Math.PI * 1.05, Math.PI * 1.6);
      g.stroke();
    } else {
      const x = mx + V[d][0] * (rx - s * 0.035);
      oval(g, x, my, s * 0.05, s * 0.215);
      g.fill();
      g.stroke();
      g.strokeStyle = C.woodLight;
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(x, my, s * 0.05 + s * 0.012, s * 0.215 + s * 0.012, 0, Math.PI * 1.05, Math.PI * 1.5);
      g.stroke();
    }
  }
}

/** A bell on a wooden post, the way the game's painted bell post hangs. */
function bellPost(g: G, s: number, x: number, y: number) {
  const top = y - s * 0.3, pw = s * 0.055, bx = x + s * 0.15, by = top + s * 0.085, r = s * 0.075;
  g.save();
  soft(g, s, 0.7);
  g.fillStyle = shade(C.woodSide, -0.1);
  rr(g, x - pw / 2, top, pw, y - top, pw / 2);
  g.fill();
  g.restore();
  g.strokeStyle = shade(C.woodSide, 0.25);
  g.lineWidth = 1.5;
  line(g, x - pw / 2 + 1.5, top + 3, x - pw / 2 + 1.5, y - 3);
  g.strokeStyle = shade(C.woodSide, -0.1);
  g.lineWidth = pw * 0.8;
  g.lineCap = 'round';
  line(g, x, top + pw / 2, bx + r * 0.2, top + pw / 2);
  // The bell: a dome that flares to its lip.
  const brass = g.createLinearGradient(bx - r, 0, bx + r, 0);
  brass.addColorStop(0, '#ffe79a');
  brass.addColorStop(0.45, C.gold);
  brass.addColorStop(1, C.goldDark);
  g.fillStyle = C.goldDark;
  disc(g, bx, by + r * 1.25, r * 0.28);
  g.fill();
  g.fillStyle = brass;
  g.beginPath();
  g.moveTo(bx - r * 1.15, by + r * 1.15);
  g.quadraticCurveTo(bx - r * 0.75, by + r * 0.7, bx - r * 0.75, by);
  g.arc(bx, by, r * 0.75, Math.PI, 0);
  g.quadraticCurveTo(bx + r * 0.75, by + r * 0.7, bx + r * 1.15, by + r * 1.15);
  g.closePath();
  g.fill();
  g.strokeStyle = C.goldDark;
  g.lineWidth = 1.2;
  g.stroke();
}

/** Under the rails: a bridge's deck, the shed's floor, a station's platform. */
function paintUnder(g: G, c: Cell, p: LookPiece) {
  const s = c.s, mx = c.x + s / 2, my = c.y + s / 2;
  const across = p.ends[0] === 'n' || p.ends[0] === 's';
  if (p.kind === 'bridge') {
    const x = across ? mx - s * 0.27 : c.x + s * 0.05, y = across ? c.y + s * 0.05 : my - s * 0.27;
    const w = across ? s * 0.54 : s * 0.9, d = across ? s * 0.9 : s * 0.54;
    g.save();
    soft(g, s, 1.2);
    block(g, x, y + s * 0.07, w, d, 0, s * 0.14, '#b06c3c', '#774425', 5);
    g.restore();
    block(g, x, y + s * 0.07, w, d, 0, s * 0.14, '#b06c3c', '#774425', 5);
    if (!across) {
      // The arch the water runs under, cut in the near face.
      g.save();
      rr(g, x, y + d, w, s * 0.07, [0, 0, 5, 5]);
      g.clip();
      g.fillStyle = '#2d6a97';
      oval(g, mx, y + d + s * 0.075, s * 0.2, s * 0.065);
      g.fill();
      g.restore();
    }
  } else if (p.kind === 'shed') {
    const b = shedBox(c, p);
    g.fillStyle = '#9b7146';
    rr(g, b.x, b.y, b.w, b.h, 6);
    g.fill();
    g.fillStyle = 'rgba(40,25,10,.25)';
    rr(g, b.x, b.y, b.w, b.h * 0.5, 6);
    g.fill();
  } else if (p.kind === 'cottage' && p.ends.length) {
    g.save();
    soft(g, s, 0.6);
    if (across) block(g, c.x + s * 0.02, c.y + s * 0.2, s * 0.27, s * 0.68, 0, s * 0.05, '#f1dfb9', '#c4a273', 4);
    else block(g, c.x + s * 0.08, c.y + s * 0.02, s * 0.84, s * 0.27, 0, s * 0.05, '#f1dfb9', '#c4a273', 4);
    g.restore();
  }
}

/** The shed's floor: the half of its square away from the side its rail leaves by. */
function shedBox(c: Cell, p: LookPiece): Box {
  const s = c.s, d = p.ends[0] ?? 'e';
  if (d === 'e' || d === 'w') return { x: c.x + (d === 'e' ? s * 0.04 : s * 0.5), y: c.y + s * 0.23, w: s * 0.46, h: s * 0.54 };
  return { x: c.x + s * 0.2, y: c.y + (d === 's' ? s * 0.04 : s * 0.42), w: s * 0.6, h: s * 0.54 };
}

/** Behind the train: a station's house, a bell post, the far rail of a bridge, a lever on the far side. */
function paintBehind(g: G, c: Cell, p: LookPiece) {
  const s = c.s, mx = c.x + s / 2, my = c.y + s / 2;
  const across = p.ends[0] === 'n' || p.ends[0] === 's';
  if (p.kind === 'cottage') {
    if (!p.ends.length) {
      // A bush beside the house, so a cottage on the grass is a small garden.
      g.save();
      soft(g, s, 0.6);
      g.fillStyle = C.hill;
      disc(g, c.x + s * 0.83, my + s * 0.2, s * 0.09);
      g.fill();
      g.restore();
      g.fillStyle = C.hillLight;
      disc(g, c.x + s * 0.81, my + s * 0.18, s * 0.05);
      g.fill();
      house(g, s, c.x + s * 0.14, my - s * 0.02, s * 0.58, s * 0.3, 2);
    } else if (across) house(g, s, c.x + s * 0.035, my - s * 0.12, s * 0.24, s * 0.24, 0);
    else house(g, s, mx - s * 0.27, c.y + s * 0.04, s * 0.54, s * 0.2, 2);
  }
  if (p.kind === 'chime') {
    if (across) bellPost(g, s, c.x + s * 0.1, my + s * 0.12);
    else bellPost(g, s, mx - s * 0.24, c.y + s * 0.26);
  }
  if (p.kind === 'bridge' && !across) railing(g, s, c.x + s * 0.08, my - s * 0.245, s * 0.84, false);
  if (p.kind === 'switch' && leverSpot(c, p)[1] < my) lever(g, c, p);
  if (p.kind === 'shed') shedBack(g, c, p);
}

/** In front of the train, or over it: tunnels and hills, the shed, the near rail of a bridge, a near lever. */
function paintFront(g: G, c: Cell, p: LookPiece | null, ground: Ground) {
  const s = c.s, mx = c.x + s / 2, my = c.y + s / 2;
  if (!p) {
    if (ground === 'hill') mound(g, c, []);
    return;
  }
  const across = p.ends[0] === 'n' || p.ends[0] === 's';
  if (p.kind === 'tunnel') mound(g, c, p.ends);
  else if (ground === 'hill' && p.kind !== 'shed') mound(g, c, p.ends);
  if (p.kind === 'bridge') {
    if (across) {
      railing(g, s, mx - s * 0.245, c.y + s * 0.1, s * 0.84, true);
      railing(g, s, mx + s * 0.245, c.y + s * 0.1, s * 0.84, true);
    } else railing(g, s, c.x + s * 0.08, my + s * 0.245, s * 0.84, false);
  }
  if (p.kind === 'switch' && leverSpot(c, p)[1] >= my) lever(g, c, p);
  if (p.kind === 'shed') shed(g, c, p);
}

/** A bridge's side rail: a rounded bar on three short posts. */
function railing(g: G, s: number, x: number, y: number, len: number, down: boolean) {
  const up = s * 0.07, w = s * 0.05;
  g.save();
  g.lineCap = 'round';
  for (const k of [0.04, 0.5, 0.96]) {
    const px = down ? x : x + len * k, py = down ? y + len * k : y;
    g.strokeStyle = '#8a5730';
    g.lineWidth = w * 0.8;
    line(g, px, py, px, py - up);
  }
  for (const [oy, colour, width] of [[2.5, '#8a5730', w], [0, '#e9b377', w], [-w * 0.25, '#fbe0b4', w * 0.3]] as const) {
    g.strokeStyle = colour;
    g.lineWidth = width;
    if (down) line(g, x, y - up + oy, x, y + len - up + oy);
    else line(g, x, y - up + oy, x + len, y - up + oy);
  }
  // A round knob on each end post.
  for (const k of [0, 1]) {
    const px = down ? x : x + len * k, py = (down ? y + len * k : y) - up;
    g.fillStyle = '#8a5730';
    disc(g, px, py + 1.5, w * 0.72);
    g.fill();
    g.fillStyle = '#f0c184';
    disc(g, px, py, w * 0.72);
    g.fill();
  }
  g.restore();
}

/** Where a switch's lever stands: beside the trunk, on the side away from the branch. */
function leverSpot(c: Cell, p: LookPiece): [number, number] {
  const [trunk, , side] = p.ends, s = c.s;
  return [
    c.x + s / 2 + V[trunk][0] * s * 0.2 - V[side][0] * s * 0.34,
    c.y + s / 2 + V[trunk][1] * s * 0.2 - V[side][1] * s * 0.34,
  ];
}

/** The lever: a block, an arm, and a red knob that tips the way the train will go. */
function lever(g: G, c: Cell, p: LookPiece) {
  const s = c.s, [x, y] = leverSpot(c, p), way = p.ends[p.to ? 2 : 1];
  const kx = x + V[way][0] * s * 0.085, ky = y + V[way][1] * s * 0.085 - s * 0.1;
  g.save();
  soft(g, s, 0.6);
  block(g, x - s * 0.075, y - s * 0.045, s * 0.15, s * 0.09, 0, s * 0.06, '#8a5730', '#5e3a1f', 3);
  g.restore();
  g.lineCap = 'round';
  g.strokeStyle = '#4a3020';
  g.lineWidth = s * 0.035;
  line(g, x, y - s * 0.03, kx, ky);
  g.fillStyle = C.redDark;
  disc(g, kx, ky + 1, s * 0.07);
  g.fill();
  g.fillStyle = C.red;
  disc(g, kx, ky, s * 0.07);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.65)';
  disc(g, kx - s * 0.022, ky - s * 0.024, s * 0.022);
  g.fill();
}

/** Where the shed's doorway stands, and how big it is. Only for a rail that leaves to the left or right. */
function shedDoor(c: Cell, p: LookPiece): { x: number; y: number; rx: number; ry: number } {
  const s = c.s, b = shedBox(c, p);
  return { x: p.ends[0] === 'w' ? b.x : b.x + b.w, y: c.y + s * 0.4, rx: s * 0.06, ry: s * 0.3 };
}

/** Behind the train: the dark of the shed's doorway and its wooden ring, so the engine stands in it. */
function shedBack(g: G, c: Cell, p: LookPiece) {
  const d = p.ends[0] ?? 'e';
  if (d !== 'e' && d !== 'w') return;
  const m = shedDoor(c, p);
  g.fillStyle = C.dark;
  g.strokeStyle = C.tie;
  g.lineWidth = c.s * 0.045;
  oval(g, m.x, m.y, m.rx, m.ry);
  g.fill();
  g.stroke();
  g.strokeStyle = C.woodLight;
  g.lineWidth = 1.5;
  g.beginPath();
  g.ellipse(m.x, m.y, m.rx + c.s * 0.014, m.ry + c.s * 0.014, 0, Math.PI * 1.5, Math.PI * 1.95);
  g.stroke();
}

/** The engine's shed: a block house with a round teal roof. It is drawn over the engine's back half. */
function shed(g: G, c: Cell, p: LookPiece) {
  const s = c.s, b = shedBox(c, p), h = s * 0.42, d = p.ends[0] ?? 'e';
  const eave = b.y + b.h - h * K, back = b.y - h * K, mx = b.x + b.w / 2;
  const walls = (door: boolean) => {
    const wall = g.createLinearGradient(b.x, 0, b.x + b.w, 0);
    wall.addColorStop(0, '#f6dcae');
    wall.addColorStop(1, '#d9ab70');
    g.fillStyle = wall;
    rr(g, b.x, eave - 2, b.w, h * K + 2, [0, 0, 5, 5]);
    g.fill();
    if (door) {
      const hw = s * 0.215, base = b.y + b.h, up = h * K * 0.92;
      g.fillStyle = C.dark;
      g.strokeStyle = C.tie;
      g.lineWidth = s * 0.04;
      g.beginPath();
      g.moveTo(mx - hw, base);
      g.lineTo(mx - hw, base - up + hw * 0.6);
      g.ellipse(mx, base - up + hw * 0.6, hw, hw * 0.6, 0, Math.PI, 0);
      g.lineTo(mx + hw, base);
      g.fill();
      g.stroke();
      return;
    }
    for (const k of [0.25, 0.75]) {
      g.fillStyle = '#2f6f78';
      disc(g, b.x + b.w * k, eave + h * K * 0.5, s * 0.04);
      g.fill();
      g.strokeStyle = '#fff6e3';
      g.lineWidth = 2;
      g.stroke();
    }
    g.fillStyle = C.gold;
    disc(g, mx, eave + h * K * 0.5, s * 0.03);
    g.fill();
  };
  g.save();
  soft(g, s, 1.3);
  g.fillStyle = C.tealDark;
  rr(g, b.x, back, b.w, b.h + h * K, 8);
  g.fill();
  g.restore();
  walls(d === 's');
  if (d === 'e' || d === 'w') {
    // The roof is half a barrel lying along the rail: light along its top, dark towards its edges.
    const round = g.createLinearGradient(0, back, 0, eave);
    round.addColorStop(0, C.tealDark);
    round.addColorStop(0.32, C.tealLight);
    round.addColorStop(0.7, C.teal);
    round.addColorStop(1, C.tealDark);
    g.fillStyle = round;
    rr(g, b.x, back, b.w, eave - back, d === 'e' ? [9, 0, 0, 9] : [0, 9, 9, 0]);
    g.fill();
    g.strokeStyle = 'rgba(30,80,85,.45)';
    g.lineWidth = 1.5;
    for (const k of [0.34, 0.67]) line(g, b.x + b.w * k, back + 2, b.x + b.w * k, eave - 1);
    g.strokeStyle = C.tealDark;
    g.lineWidth = 2.5;
    line(g, b.x + 3, eave, b.x + b.w - 3, eave);
    return;
  }
  // The rail leaves towards or away from the child: the ridge runs that way and two slopes show.
  const o = s * 0.035, rise = s * 0.2;
  const yb = b.y - o - h * K, yf = b.y + b.h + o - h * K;
  for (const [edge, colour] of [[b.x - o, shade(C.teal, 0.25)], [b.x + b.w + o, C.teal]] as const) {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(edge, yb);
    g.lineTo(mx, yb - rise * K);
    g.lineTo(mx, yf - rise * K);
    g.lineTo(edge, yf);
    g.fill();
  }
  g.strokeStyle = shade(C.teal, 0.5);
  g.lineWidth = 2;
  line(g, mx, yb - rise * K, mx, yf - rise * K);
}

// The train ------------------------------------------------------------------

type Shape = (g: G, z: number) => void;
interface Part {
  /** Where the part's middle is, along and across the vehicle: this decides what covers what. */
  x: number;
  y: number;
  z0: number;
  z1: number;
  side: string;
  top: string;
  shape: Shape;
  /** Drawn on the top face. */
  deco?: (g: G) => void;
  /** Parts that sit on this one. */
  on?: Part[];
}

const box = (x0: number, y0: number, x1: number, y1: number, r: number): Shape => (g) => g.roundRect(x0, y0, x1 - x0, y1 - y0, r);
const round = (x: number, y: number, r: number): Shape => (g) => g.arc(x, y, r, 0, TAU);

function wheel(x: number, y: number, r: number): Part {
  const out = Math.sign(y);
  return {
    x, y, z0: 0, z1: 2 * r, side: '#5e3a1f', top: '#5e3a1f',
    shape: (g, z) => {
      const half = Math.sqrt(Math.max(0, r * r - (z - r) * (z - r)));
      g.roundRect(x - half, y - 2.5, 2 * half, 5, 2);
    },
    on: [{ x, y, z0: r - r * 0.35, z1: r + r * 0.35, side: '#d9a066', top: '#d9a066', shape: (g) => g.rect(x - r * 0.3, y + out * 2, r * 0.6, 1.5) }],
  };
}

/** Draw a vehicle as slices stacked up the screen, far parts first, so it has sides at any angle. */
function paintParts(g: G, cx: number, cy: number, a: number, u: number, base: Part, parts: Part[]) {
  const far = (p: Part) => p.x * Math.sin(a) + p.y * Math.cos(a);
  const step = 1 / (u * K);
  const slice = (p: Part) => {
    const put = (z: number, colour: string, dx = 0) => {
      g.save();
      g.translate(cx + dx, cy - z * u * K + dx);
      g.rotate(a);
      g.scale(u, u);
      g.beginPath();
      p.shape(g, z);
      g.fillStyle = colour;
      g.fill();
      if (dx > 0 && p.deco) p.deco(g);
      g.restore();
    };
    for (let z = p.z0; z < p.z1; z += step) put(z, p.side);
    // A light rim on the edges that face the lamp, then the top.
    put(p.z1, shade(p.top.startsWith('#') ? p.top : '#ffffff', 0.45), -0.5);
    put(p.z1, p.top, 0.5);
    for (const q of p.on ?? []) slice(q);
  };
  slice(base);
  for (const p of [...parts].sort((p, q) => far(p) - far(q))) slice(p);
}

function vehicleShadow(g: G, cx: number, cy: number, a: number, u: number, half: number) {
  g.save();
  g.translate(cx + 2 * u, cy + 5 * u);
  g.rotate(a);
  g.scale(u, u);
  g.shadowColor = 'rgba(25,40,15,.5)';
  g.shadowBlur = 7 * u;
  g.fillStyle = 'rgba(25,40,15,.3)';
  g.beginPath();
  g.roundRect(-half, -19, 2 * half, 38, 9);
  g.fill();
  g.restore();
}

/** A wooden toy engine: a red boiler with a chimney and a brass dome, a blue cab under a red roof. */
export function drawEngine(g: G, cx: number, cy: number, a: number, s: number) {
  const u = (s / 130) * TRAIN;
  // Where the lamp's light falls across the boiler, whichever way the engine faces.
  const lit = 0.5 + 0.22 * (Math.sin(a) - Math.cos(a)) * 0.707;
  const base: Part = { x: 0, y: 0, z0: 4, z1: 9, side: C.woodSide, top: C.wood, shape: box(-41, -16, 41, 16, 6) };
  const buffer: Part = { x: 41, y: 0, z0: 4, z1: 12, side: C.railDark, top: C.rail, shape: box(38, -15, 43, 15, 2) };
  const boiler: Part = {
    x: 17, y: 0, z0: 9, z1: 27, side: C.redDark, top: C.red, shape: box(-6, -13, 38, 13, 11),
    deco: (g) => {
      const across = g.createLinearGradient(0, -13, 0, 13);
      across.addColorStop(0, C.redDark);
      across.addColorStop(Math.min(0.9, Math.max(0.1, lit)), C.redLight);
      across.addColorStop(1, C.redDark);
      g.fillStyle = across;
      g.fill();
      g.fillStyle = 'rgba(120,25,20,.55)';
      g.fillRect(6, -13, 2.5, 26);
      g.fillRect(30, -12, 2.5, 24);
    },
    on: [
      { x: 6, y: 0, z0: 27, z1: 33, side: C.goldDark, top: C.gold, shape: round(2, 0, 5) },
      {
        x: 24, y: 0, z0: 27, z1: 40, side: '#4a352b', top: '#6b4d3d', shape: round(22, 0, 5.5),
        on: [{
          x: 24, y: 0, z0: 40, z1: 44, side: '#3a2a22', top: '#6b4d3d', shape: round(22, 0, 7.5),
          deco: (g) => {
            g.fillStyle = C.dark;
            g.beginPath();
            g.arc(22, 0, 4.5, 0, TAU);
            g.fill();
          },
        }],
      },
    ],
  };
  const cab: Part = {
    x: -23, y: 0, z0: 9, z1: 32, side: C.blueDark, top: C.blue, shape: box(-41, -17, -6, 17, 4),
    on: [{ x: -23, y: 0, z0: 32, z1: 37, side: C.redDark, top: C.red, shape: box(-38, -13, -9, 13, 5) }],
  };
  vehicleShadow(g, cx, cy, a, u, 42);
  paintParts(g, cx, cy, a, u, base, [buffer, boiler, cab, wheel(-24, -18, 10), wheel(-24, 18, 10), wheel(8, -18, 7), wheel(27, -18, 7), wheel(8, 18, 7), wheel(27, 18, 7)]);
}

/** An open wooden wagon. A friend sits in it, upright, and the near wall is drawn again over their legs. */
export function drawWagon(g: G, cx: number, cy: number, a: number, s: number, friend?: string) {
  const u = (s / 130) * TRAIN;
  const base: Part = { x: 0, y: 0, z0: 4, z1: 9, side: C.woodSide, top: '#b9824c', shape: box(-28, -16, 28, 16, 5) };
  const wall = (z: number, colour: string) => {
    g.save();
    g.translate(cx, cy - z * u * K);
    g.rotate(a);
    g.scale(u, u);
    g.strokeStyle = colour;
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(-25.5, -13.5, 51, 27, 4);
    g.stroke();
    g.restore();
  };
  const walls = () => {
    for (let z = 9; z < 20; z += 1 / (u * K)) wall(z, z < 13 ? C.woodSide : C.tealDark);
    wall(20, C.tealLight);
    wall(20.6, C.teal);
  };
  vehicleShadow(g, cx, cy, a, u, 29);
  paintParts(g, cx, cy, a, u, base, [wheel(-15, -18, 7), wheel(15, -18, 7), wheel(-15, 18, 7), wheel(15, 18, 7)]);
  walls();
  if (!friend) return;
  const r = 14 * u, hy = cy - 30 * u;
  g.fillStyle = friend;
  oval(g, cx, cy - 11 * u, 12 * u, 12 * u);
  g.fill();
  g.fillStyle = shade(friend, -0.12);
  disc(g, cx - 11 * u, cy - 13 * u, 4.5 * u);
  g.fill();
  disc(g, cx + 11 * u, cy - 13 * u, 4.5 * u);
  g.fill();
  drawFriend(g, cx, hy, r, friend);
  // The near wall again, over the friend's lap.
  g.save();
  g.beginPath();
  g.rect(cx - 60 * u, cy - 5 * u, 120 * u, 60 * u);
  g.clip();
  walls();
  g.restore();
}

/** A plush friend's head: round ears, a cream muzzle, bead eyes. */
export function drawFriend(g: G, x: number, y: number, r: number, colour: string) {
  for (const side of [-1, 1]) {
    g.fillStyle = shade(colour, -0.1);
    disc(g, x + side * r * 0.72, y - r * 0.7, r * 0.42);
    g.fill();
    g.fillStyle = shade(colour, 0.45);
    disc(g, x + side * r * 0.72, y - r * 0.68, r * 0.22);
    g.fill();
  }
  const fur = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
  fur.addColorStop(0, shade(colour, 0.3));
  fur.addColorStop(0.6, colour);
  fur.addColorStop(1, shade(colour, -0.18));
  g.fillStyle = fur;
  disc(g, x, y, r);
  g.fill();
  g.fillStyle = '#fff3de';
  oval(g, x, y + r * 0.36, r * 0.46, r * 0.34);
  g.fill();
  g.fillStyle = '#5a3a2a';
  oval(g, x, y + r * 0.24, r * 0.15, r * 0.11);
  g.fill();
  for (const side of [-1, 1]) {
    g.fillStyle = 'rgba(240,110,110,.45)';
    disc(g, x + side * r * 0.62, y + r * 0.26, r * 0.17);
    g.fill();
    g.fillStyle = C.ink;
    disc(g, x + side * r * 0.36, y - r * 0.08, r * 0.13);
    g.fill();
    g.fillStyle = '#fff';
    disc(g, x + side * r * 0.36 - r * 0.04, y - r * 0.12, r * 0.045);
    g.fill();
  }
}

/** The rail under the train, stretch by stretch, from the route's squares. */
function routeSegs(L: LookLayout, t: LookTable, route: readonly number[]): Seg[] {
  const side = (from: number, to: number): Dir => {
    const d = to - from;
    return d === 1 ? 'e' : d === -1 ? 'w' : d > 0 ? 's' : 'n';
  };
  return route.map((at, k) => {
    const c = cellOf(L, t, at), ends = t.pieces[at]?.ends ?? [];
    let enter = k > 0 ? side(at, route[k - 1]) : undefined;
    let leave = k < route.length - 1 ? side(at, route[k + 1]) : undefined;
    if (ends.length === 1) return seg(c, null, ends[0]);
    if (!leave) leave = enter && ends.includes(BACK[enter]) ? BACK[enter] : (ends.find((d) => d !== enter) ?? (enter ? BACK[enter] : 'e'));
    if (!enter) enter = ends.includes(BACK[leave]) ? BACK[leave] : (ends.find((d) => d !== leave) ?? BACK[leave]);
    return seg(c, enter, leave);
  });
}

function along(segs: Seg[], d: number): [number, number, number] {
  let left = d;
  for (const s of segs) {
    if (left <= s.len) return pointAt(s, Math.max(0, left / s.len));
    left -= s.len;
  }
  return pointAt(segs[segs.length - 1], 1);
}

interface Vehicle { x: number; y: number; a: number; wagon: boolean }

/** The engine and its wagon on the rail. Each sits on two points of the rail, so it swings through a curve. */
function vehicles(L: LookLayout, t: LookTable): Vehicle[] {
  const tr = t.train;
  if (!tr || !tr.route.length) return [];
  const s = L.square, segs = routeSegs(L, t, tr.route), d = tr.at * s;
  const place = (mid: number, base: number, wagon: boolean): Vehicle => {
    const [x0, y0] = along(segs, mid - base / 2), [x1, y1] = along(segs, mid + base / 2);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, a: Math.atan2(y1 - y0, x1 - x0), wagon };
  };
  const out = [place(d, s * 0.4 * TRAIN, false)];
  // At home in the shed the wagon is out of sight behind the engine.
  const behind = s * 0.61 * TRAIN;
  if (d - behind > s * 0.1) out.push(place(d - behind, s * 0.26 * TRAIN, true));
  return out;
}

// What shows over the table --------------------------------------------------

/** A loose end's glow: a soft halo and a double ring, light inside dark, so it shows on any ground. */
function glow(g: G, x: number, y: number, s: number) {
  const r = s * 0.21;
  const halo = g.createRadialGradient(x, y, r * 0.2, x, y, r * 1.5);
  halo.addColorStop(0, 'rgba(255,240,150,.7)');
  halo.addColorStop(1, 'rgba(255,240,150,0)');
  g.fillStyle = halo;
  disc(g, x, y, r * 1.5);
  g.fill();
  g.strokeStyle = 'rgba(43,32,24,.85)';
  g.lineWidth = s * 0.075;
  disc(g, x, y, r);
  g.stroke();
  g.strokeStyle = '#fff3a0';
  g.lineWidth = s * 0.04;
  g.stroke();
}

/** The turn mark: a round button with a round arrow, and the faint line of where the rail would lead. */
function turnMark(g: G, c: Cell, p: LookPiece) {
  const s = c.s, mx = c.x + s / 2, my = c.y + s / 2;
  const next = p.ends.map((d) => TURN[d]);
  const ghost = new Path2D();
  if (next.length >= 2) {
    trace(ghost, seg(c, next[0], next[1]));
    if (next[2]) trace(ghost, seg(c, next[0], next[2]));
  }
  for (const d of next) {
    const x = mx + (V[d][0] * s) / 2, y = my + (V[d][1] * s) / 2;
    ghost.moveTo(x, y);
    ghost.lineTo(x + V[d][0] * s * 0.34, y + V[d][1] * s * 0.34);
  }
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(43,32,24,.28)';
  g.lineWidth = s * PLANK + 4;
  g.stroke(ghost);
  g.strokeStyle = 'rgba(255,246,227,.5)';
  g.lineWidth = s * PLANK;
  g.stroke(ghost);
  g.strokeStyle = 'rgba(255,255,255,.95)';
  g.lineWidth = 5;
  g.setLineDash([1, 12]);
  g.stroke(ghost);
  g.setLineDash([]);
  for (const d of next) {
    const x = mx + V[d][0] * s * 0.84, y = my + V[d][1] * s * 0.84;
    g.fillStyle = 'rgba(43,32,24,.45)';
    disc(g, x, y, 9);
    g.fill();
    g.fillStyle = C.cream;
    disc(g, x, y, 6);
    g.fill();
  }
  const r = TURN_MARK / 2;
  g.save();
  soft(g, 130, 1.4);
  g.fillStyle = C.lip;
  disc(g, mx, my + 3, r - 1);
  g.fill();
  g.restore();
  g.fillStyle = C.cream;
  disc(g, mx, my, r - 2);
  g.fill();
  g.strokeStyle = C.edge;
  g.lineWidth = 3.5;
  g.stroke();
  // The arrow: three quarters of a circle, clockwise, ending in a head.
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.1, ar = 21;
  g.strokeStyle = g.fillStyle = '#ee8226';
  g.lineWidth = 10;
  g.beginPath();
  g.arc(mx, my, ar, a0, a1);
  g.stroke();
  const hx = mx + Math.cos(a1) * ar, hy = my + Math.sin(a1) * ar;
  g.translate(hx, hy);
  g.rotate(a1 + Math.PI / 2);
  g.lineJoin = 'round';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(14, 0);
  g.lineTo(-4, -13);
  g.lineTo(-4, 13);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

// The table ------------------------------------------------------------------

/** The mat and everything on it. This is the part the game draws on its one canvas. */
export function drawTable(g: G, L: LookLayout, t: LookTable) {
  const s = L.square;
  drawMat(g, L, t);
  const side = (at: number, d: Dir): number | undefined => {
    const x = (at % t.cols) + V[d][0], y = Math.floor(at / t.cols) + V[d][1];
    return x < 0 || y < 0 || x >= t.cols || y >= t.rows ? undefined : y * t.cols + x;
  };
  const loose = (at: number, d: Dir) => {
    const next = side(at, d);
    return next === undefined || !t.pieces[next]?.ends.includes(BACK[d]);
  };
  const runs: Run[] = [];
  t.pieces.forEach((p, at) => {
    if (!p) return;
    const c = cellOf(L, t, at);
    paintUnder(g, c, p);
    runs.push(...runsOf(c, p, (d) => loose(at, d)));
  });
  paintTrack(g, runs, s, t.rails === 'grooves');
  for (const r of runs) {
    for (const end of [0, 1] as const) {
      const isLoose = end ? r.looseB : r.looseA, t1 = end ? r.t1 : r.t0;
      if (!end && !r.seg.r && r.seg.len < s) continue; // a stub starts inside its shed
      if (!end && r.dim) continue; // a switch's two branches share the trunk end
      const [x, y, a] = pointAt(r.seg, isLoose ? t1 : end, 0);
      // A join is drawn once, from the piece on its left or above it.
      if (isLoose) paintPeg(g, x, y, end ? a : a + Math.PI, s, true);
      else if (Math.cos(end ? a : a + Math.PI) + Math.sin(end ? a : a + Math.PI) > 0.5) paintPeg(g, x, y, end ? a : a + Math.PI, s, false);
    }
  }
  // Row by row from the back, so a roof in the row in front covers the train behind it.
  const train = vehicles(L, t);
  for (let row = 0; row < t.rows; row++) {
    for (let col = 0; col < t.cols; col++) {
      const at = row * t.cols + col, p = t.pieces[at];
      if (p) paintBehind(g, cellOf(L, t, at), p);
    }
    for (const v of [...train].sort((a, b) => a.y - b.y)) {
      const r = Math.min(t.rows - 1, Math.max(0, Math.floor((v.y - L.grid.y) / s)));
      if (r !== row) continue;
      if (v.wagon) drawWagon(g, v.x, v.y, v.a, s, t.train?.friend);
      else drawEngine(g, v.x, v.y, v.a, s);
    }
    for (let col = 0; col < t.cols; col++) {
      const at = row * t.cols + col;
      paintFront(g, cellOf(L, t, at), t.pieces[at], t.ground[at]);
    }
  }
  if (t.glow) {
    const c = cellOf(L, t, t.glow.at), d = t.glow.side;
    glow(g, c.x + s / 2 + V[d][0] * s * 0.44, c.y + s / 2 + V[d][1] * s * 0.44, s);
  }
  if (t.turn !== undefined && t.pieces[t.turn]) turnMark(g, cellOf(L, t, t.turn), t.pieces[t.turn]!);
}

// The bar and the rack -------------------------------------------------------

/** A button's tile: cream, with a wooden edge and a lip below, like a block standing on the table. */
function tile(g: G, b: Box, edge = C.edge) {
  g.save();
  soft(g, 130, 0.8);
  g.fillStyle = C.lip;
  rr(g, b.x, b.y + 5, b.w, b.h - 5, 20);
  g.fill();
  g.restore();
  g.fillStyle = C.cream;
  rr(g, b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 8, 19);
  g.fill();
  g.strokeStyle = edge;
  g.lineWidth = 3;
  g.stroke();
}

type Icon = (g: G, on: boolean) => void;
/** The bar's pictures, each drawn about (0, 0) in a box 52 px across. */
const icons: Record<BarButton, Icon> = {
  back: (g) => {
    g.strokeStyle = g.fillStyle = '#2f8f95';
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 12;
    line(g, -4, 0, 20, 0);
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-21, 0);
    g.lineTo(-4, -15);
    g.lineTo(-4, 15);
    g.closePath();
    g.fill();
    g.stroke();
  },
  say: (g) => {
    // The narrator: honey face, two glowing feelers, a teal scarf, and the sound coming out.
    g.lineCap = 'round';
    g.strokeStyle = '#c98a2e';
    g.lineWidth = 3;
    line(g, -13, -9, -17, -20);
    line(g, 1, -9, 5, -20);
    for (const x of [-17, 5]) {
      g.fillStyle = '#fff2a8';
      disc(g, x, -21, 4);
      g.fill();
      g.strokeStyle = C.gold;
      g.lineWidth = 1.5;
      g.stroke();
    }
    g.fillStyle = '#f4b85c';
    disc(g, -6, 3, 16);
    g.fill();
    g.fillStyle = C.teal;
    rr(g, -19, 14, 26, 8, 4);
    g.fill();
    g.fillStyle = C.ink;
    disc(g, -12, 0, 2.6);
    g.fill();
    disc(g, 0, 0, 2.6);
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(-6, 4, 6, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
    g.strokeStyle = '#2f8f95';
    g.lineWidth = 4;
    for (const r of [8, 15]) {
      g.beginPath();
      g.arc(11, 2, r, -Math.PI * 0.3, Math.PI * 0.3);
      g.stroke();
    }
  },
  goals: (g) => {
    g.fillStyle = C.hill;
    oval(g, 0, 23, 15, 4);
    g.fill();
    g.fillStyle = '#a8683a';
    rr(g, -3, -24, 6, 48, 3);
    g.fill();
    g.lineJoin = 'round';
    g.lineWidth = 2.5;
    g.strokeStyle = C.edge;
    for (const [dir, y, colour] of [[1, -20, C.gold], [-1, 0, '#7ed6a7']] as const) {
      g.fillStyle = colour;
      g.beginPath();
      g.moveTo(-15 * dir, y);
      g.lineTo(13 * dir, y);
      g.lineTo(22 * dir, y + 8);
      g.lineTo(13 * dir, y + 16);
      g.lineTo(-15 * dir, y + 16);
      g.closePath();
      g.fill();
      g.stroke();
    }
  },
  friends: (g) => drawFriend(g, 0, 4, 19, '#e9a05c'),
  whistle: (g) => {
    g.lineJoin = g.lineCap = 'round';
    const body = (stroke: boolean) => {
      for (const draw of [() => rr(g, -6, -11, 30, 13, 4), () => disc(g, -6, 5, 14)]) {
        draw();
        if (stroke) g.stroke();
        else g.fill();
      }
    };
    g.strokeStyle = C.goldDark;
    g.lineWidth = 5;
    body(true);
    g.fillStyle = C.gold;
    body(false);
    g.fillStyle = C.goldDark;
    disc(g, -6, 5, 5);
    g.fill();
    rr(g, 3, -11, 6, 6, 1);
    g.fill();
    g.lineWidth = 3;
    disc(g, -22, -8, 5);
    g.stroke();
    g.strokeStyle = '#2f8f95';
    g.lineWidth = 3.5;
    line(g, 18, -17, 22, -23);
    line(g, 25, -14, 31, -17);
    line(g, 12, -18, 12, -24);
  },
  undo: (g) => {
    // An arrow curling back over a piece of track.
    g.fillStyle = C.wood;
    rr(g, -19, 9, 38, 15, 4);
    g.fill();
    g.strokeStyle = C.edge;
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = C.rail;
    g.lineWidth = 2.5;
    line(g, -15, 13.5, 15, 13.5);
    line(g, -15, 19.5, 15, 19.5);
    g.strokeStyle = g.fillStyle = '#ee8226';
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 6.5;
    g.beginPath();
    g.arc(2, 0, 15, -Math.PI * 0.05, -Math.PI * 0.95, true);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-13, 9);
    g.lineTo(-23, -5);
    g.lineTo(-5, -5);
    g.closePath();
    g.fill();
    g.stroke();
  },
  new: (g) => {
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#b9763e';
    g.lineWidth = 5.5;
    line(g, 19, -23, 0, 1);
    g.strokeStyle = C.red;
    g.lineWidth = 10;
    line(g, 0, 1, -4, 6);
    g.fillStyle = C.gold;
    g.strokeStyle = C.goldDark;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-9, 1);
    g.lineTo(1, 11);
    g.lineTo(-9, 26);
    g.lineTo(-25, 10);
    g.closePath();
    g.fill();
    g.stroke();
    line(g, -6, 8, -17, 17);
    line(g, -2, 12, -12, 21);
    g.fillStyle = '#c9b48f';
    for (const [x, y, r] of [[10, 21, 2.5], [18, 15, 2], [4, 25, 1.8]]) {
      disc(g, x, y, r);
      g.fill();
    }
  },
  go: (g, on) => {
    g.lineJoin = 'round';
    g.lineWidth = 7;
    if (on) {
      g.fillStyle = g.strokeStyle = '#e0473f';
      rr(g, -15, -15, 30, 30, 4);
    } else {
      g.fillStyle = g.strokeStyle = C.green;
      g.beginPath();
      g.moveTo(-14, -19);
      g.lineTo(20, 0);
      g.lineTo(-14, 19);
      g.closePath();
    }
    g.fill();
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.5)';
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    if (on) line(g, -13, -14, 10, -14);
    else line(g, -14, -17, 8, -4.5);
  },
};

/** One bar button: its tile, its picture, and its word under it when words are on. */
export function drawBarButton(g: G, id: BarButton, b: Box, words: boolean, running = false) {
  tile(g, b, id === 'go' ? (running ? C.redDark : C.greenDark) : C.edge);
  if (id === 'go') {
    g.fillStyle = running ? 'rgba(224,71,63,.12)' : 'rgba(63,174,90,.16)';
    rr(g, b.x + 3, b.y + 3, b.w - 6, b.h - 11, 17);
    g.fill();
  }
  g.save();
  const k = words ? 1 : 1.25;
  g.translate(b.x + b.w / 2, b.y + (words ? 33 : 41));
  g.scale(k, k);
  icons[id](g, running);
  g.restore();
  if (!words) return;
  let px = id === 'go' ? 17 : 14;
  g.font = `700 ${px}px ${LOOK_FONT}`;
  while (px > 10 && g.measureText(barWords[id]).width > b.w - 12) g.font = `700 ${--px}px ${LOOK_FONT}`;
  g.fillStyle = C.ink;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(barWords[id], b.x + b.w / 2, b.y + 76);
}

export function drawBar(g: G, L: LookLayout, t: LookTable) {
  for (const { id, box: b } of L.buttons) drawBarButton(g, id, b, t.words, t.running);
}

/** A rack item's picture: the piece itself, small, on a patch of the mat. */
function drawItem(g: G, id: RackItem, b: Box, grooves: boolean) {
  const s = 64, c: Cell = { x: b.x + (b.w - s) / 2, y: b.y + (b.h - 5 - s) / 2, s };
  const mx = c.x + s / 2, my = c.y + s / 2;
  g.save();
  rr(g, c.x - 4, c.y - 4, s + 8, s + 8, 13);
  g.fillStyle = C.felt;
  g.fill();
  g.clip();
  if (id === 'bridge') {
    g.fillStyle = C.river;
    g.fillRect(mx - s * 0.3, c.y - 4, s * 0.6, s + 8);
  }
  if (id === 'rubber') {
    // A pink rubber with a paper sleeve, rubbing a patch clean.
    g.translate(mx, my + 2);
    g.rotate(-0.5);
    g.save();
    soft(g, s, 1.2);
    block(g, -22, -10, 44, 22, 0, 14, '#f7a3b0', '#d77788', 5);
    g.restore();
    block(g, -22, -10, 44, 22, 0, 14, '#f7a3b0', '#d77788', 5);
    g.fillStyle = '#5b8fd0';
    g.fillRect(-4, -17, 26, 22);
    g.fillStyle = '#3f6fae';
    g.fillRect(-4, 5, 26, 7);
    g.restore();
    return;
  }
  const p: LookPiece = id === 'cottage' ? { kind: 'cottage', ends: [] } : id === 'switch' ? { kind: 'switch', ends: ['w', 'e', 'n'], to: 0 } : { kind: id, ends: ['w', 'e'] };
  paintUnder(g, c, p);
  const runs = runsOf(c, p, () => id !== 'tunnel' && id !== 'bridge');
  paintTrack(g, runs, s, grooves);
  for (const r of runs) {
    for (const end of [0, 1] as const) {
      if (!(end ? r.looseB : r.looseA)) continue;
      const [x, y, a] = pointAt(r.seg, end ? r.t1 : r.t0, 0);
      paintPeg(g, x, y, end ? a : a + Math.PI, s, true);
    }
  }
  paintBehind(g, c, p);
  paintFront(g, c, p, 'grass');
  g.restore();
}

/** The rack: a tray on the hand side with seven things. The held one is raised, ringed and a little bigger. */
export function drawRack(g: G, L: LookLayout, t: LookTable) {
  const r = L.rack;
  g.fillStyle = C.tray;
  rr(g, r.x, r.y, r.w, r.h, 20);
  g.fill();
  g.strokeStyle = 'rgba(70,35,10,.45)';
  g.lineWidth = 2;
  rr(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 19);
  g.stroke();
  g.strokeStyle = 'rgba(255,225,180,.35)';
  rr(g, r.x + 3, r.y + 3, r.w - 4, r.h - 4, 18);
  g.stroke();
  const towards = t.hand === 'left' ? 1 : -1;
  for (const { id, box: b } of L.items) {
    if (id !== t.held) {
      tile(g, b);
      drawItem(g, id, b, t.rails === 'grooves');
      continue;
    }
    // Held: lifted towards the mat, a little bigger, with a ring of gold inside a ring of dark.
    g.save();
    g.translate(b.x + b.w / 2 + towards * 5, b.y + b.h / 2 - 2);
    g.scale(1.045, 1.045);
    g.translate(-b.x - b.w / 2, -b.y - b.h / 2);
    g.save();
    soft(g, 130, 2.2);
    g.fillStyle = C.lip;
    rr(g, b.x, b.y + 5, b.w, b.h - 5, 20);
    g.fill();
    g.restore();
    tile(g, b);
    g.strokeStyle = C.ink;
    g.lineWidth = 6.5;
    rr(g, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 6, 20);
    g.stroke();
    g.strokeStyle = '#ffd447';
    g.lineWidth = 4;
    g.stroke();
    drawItem(g, id, b, t.rails === 'grooves');
    g.restore();
  }
}

/** The whole screen: the wooden table top, the bar, the rack and the mat. */
export function drawLook(g: G, t: LookTable, width: number, height: number): LookLayout {
  const L = lookLayout(width, height, t.hand, t.cols, t.rows);
  drawTableTop(g, width, height);
  drawTable(g, L, t);
  drawRack(g, L, t);
  drawBar(g, L, t);
  return L;
}
