/**
 * The code-drawn look of the train table (epic train-table, design-discussion.md draft 3, 3.7): a wooden railway
 * on a felt mat, seen from the front and a little above. Everything here is drawn with plain canvas calls.
 * No emoji, no picture files, no game imports beyond two types and the rule of a small wave (steadyDom.ts). The game's screen (src/ui/train/) and the
 * stills tool (tools/look/) both draw with it.
 *
 * What it draws is told to it (`LookTable`): the squares' ground, each piece and the sides its rail ends
 * on, the train's route, the held tool. It decides nothing about the rules. The ground refuses nothing:
 * plain track on a river square is drawn on a plank deck, and on a hill square under a stone arch.
 *
 * Sizes are CSS pixels. `lookLayout` holds the sums of the design's size table; every drawing scales
 * with the square.
 */
import type { Dir, Ground } from '../../core/lantern/train';
import { hill, sway } from '../steadyDom';

export type LookKind = 'track' | 'switch' | 'bridge' | 'tunnel' | 'chime' | 'cottage' | 'bakery' | 'cabin' | 'shore' | 'buffer';

export interface LookPiece {
  kind: LookKind;
  /** The sides the rail ends on. A switch lists its trunk, then straight on, then its side branch. */
  ends: readonly Dir[];
  /** Which branch a switch is set to (0 straight on, 1 the side branch). */
  to?: 0 | 1;
  /** A piece caught part of the way through a quarter turn: how far it still has to go, in radians. */
  spin?: number;
  /** A cottage whose door stands open for a moment: its own answer to a press. */
  open?: boolean;
}

/** Free play's rack, in reading order: two columns of four. Turn and Rubber are the tools. */
export const rackItems = ['track', 'switch', 'bridge', 'tunnel', 'chime', 'cottage', 'turn', 'rubber'] as const;
/** A lesson's rack shows track as its two shapes, because the cues name them. */
export type RackItem = (typeof rackItems)[number] | 'straight' | 'curve';
export const barButtons = ['back', 'say', 'cards', 'friends', 'whistle', 'undo', 'new', 'go'] as const;
export type BarButton = (typeof barButtons)[number];
export const barWords: Record<BarButton, string> = {
  back: 'Back', say: 'Say again', cards: 'Cards', friends: 'Friends', whistle: 'Whistle', undo: 'Undo', new: 'New table', go: 'GO',
};

/** One vehicle, by its place on the table. Counted in squares from the mat's top left corner; the angle in radians, 0 to the right. */
export interface LookCar {
  x: number;
  y: number;
  a: number;
  /** The wagon. Without it, the engine. */
  wagon?: boolean;
  /** How high it is lifted off the table, in squares. Its shadow stays below. */
  lift?: number;
  /** Its size, 0 to 1: a wagon that is only just joining, or leaving. */
  k?: number;
}

export interface LookTrain {
  /** The squares the train is on its way through, in order. One square when it stands on its home mark. */
  route: readonly number[];
  /** How far along the route the engine's middle is, in squares of rail. */
  at: number;
  /**
   * Used in place of `at` when given: how far along the route in squares, whatever their rail's length.
   * 0.5 is the middle of the first square, 2.5 the middle of the third.
   */
  step?: number;
  /** Used in place of all three above when given: the engine first, then its wagon if it has one. The game's moving train. */
  cars?: readonly LookCar[];
  /** The friends in the wagon wave: how far through it they are, 0 to 1 (at both they sit still). */
  wave?: number;
  /** The colours of the friends in the wagon, up to four. With no wagon (the home mark) they stand beside the engine. */
  friends?: readonly string[];
}

export interface LookTable {
  cols: number;
  rows: number;
  ground: readonly Ground[];
  pieces: readonly (LookPiece | null)[];
  train?: LookTrain;
  /** The square of the home mark printed on the mat (free play: column 1, row 3). */
  home?: number;
  /** What glows: a loose end (a square and a side) or a whole square (a lesson's gap). */
  glow?: { at: number; side?: Dir };
  /** The ends of the line the train has just knocked at: each glows. */
  ends?: readonly { at: number; side: Dir }[];
  /** The rack item that glows with it: a lesson's right piece. */
  glowItem?: RackItem;
  /** The square a piece was lifted from a moment ago: the pop. */
  pop?: number;
  /** Squares drawn a few pixels off their place for a moment: a wobble. */
  shift?: ReadonlyMap<number, readonly [number, number]>;
  /** Squares that show a ring for a moment: Calm Mode's wobble, and the home mark when GO finds no train to run. A square named twice shows two rings. */
  rings?: readonly number[];
  /** A tool's picture shown at her finger for a moment (it found nothing to turn or lift); `k` is how strongly, 0 to 1. */
  blink?: { at: number; tool: 'turn' | 'rubber'; k: number };
  /** In her hand: the rack item with the ring. Nothing, in a lesson before she picks. */
  held?: RackItem;
  hand: 'left' | 'right';
  /** The child's "Words on signs" switch. */
  words: boolean;
  /** The train is running: GO shows its red square. */
  running?: boolean;
  /** GO's ring: a train could run and has stood still. */
  ring?: boolean;
  /** A lesson: its rack pieces. The bar then shows only Back, Say again, Cards, Whistle and GO. */
  lesson?: readonly RackItem[];
  /** The words being said, when captions are on. */
  caption?: string;
  /** The Cards button's dot: she has not opened the card tray yet. */
  dot?: boolean;
}

export interface Box { x: number; y: number; w: number; h: number }
export interface LookLayout {
  bar: Box;
  /** The felt mat: the squares fill it. */
  grid: Box;
  rack: Box;
  /** The caption strip: under the table when there is room, else across the mat's bottom edge. */
  caption: Box;
  square: number;
  /** The side of a button: 88, or 56 in the small form (less in a window under 336 high). */
  unit: number;
  buttons: { id: BarButton; box: Box }[];
  items: { id: RackItem; box: Box }[];
}

export const LOOK_FONT = 'ui-rounded, "Baloo 2", "Nunito", system-ui, sans-serif';

const MARGIN = 12, GAP = 8, CAPTION = 48;
const TAU = Math.PI * 2;
/** How much of a thing's height shows: it stands up towards the top of the screen. */
const K = 0.62;
const PLANK = 0.38, GAUGE = 0.105, TIE = 0.31, TRIM = 0.1;
/** The train is drawn a little larger than its rail's gauge asks for, as a toy engine is. */
const TRAIN = 1.15;

const V: Record<Dir, readonly [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const BACK: Record<Dir, Dir> = { n: 's', e: 'w', s: 'n', w: 'e' };

const C = {
  felt: '#8fc46b', feltLight: '#a9d884', feltDark: '#72a853',
  river: '#62b3e3', riverDark: '#3f8dc2',
  hill: '#5f9b48', hillLight: '#93cc70', hillDark: '#3d7335',
  wood: '#e8ba79', woodLight: '#f9dfb0', woodSide: '#a66a36', tie: '#cb9054', tieDark: '#9a6233',
  rail: '#7d4f2c', railDark: '#55331a', railLight: '#bb8553', railDim: '#b58a5e',
  table: '#cf9456', tableLight: '#e0ac6f', tableDark: '#b3763c', tray: '#b3763c',
  cream: '#fff6e3', ink: '#2b2018', edge: '#8a5a2e', lip: '#6f4628',
  red: '#d8443c', redDark: '#a82f2a', blue: '#4f86c6', blueDark: '#335f9c',
  teal: '#4ba3a8', tealDark: '#327c80', gold: '#f4c04e', goldDark: '#b8801f', dark: '#2a241c',
  green: '#3fae5a', greenDark: '#2a8443', orange: '#ee8226', stone: '#d6d0c2', stoneDark: '#8b867a',
  shadow: 'rgba(30,45,20,.38)',
};

type G = CanvasRenderingContext2D;
interface Cell { x: number; y: number; s: number }

// Layout ---------------------------------------------------------------------

/**
 * Where everything is, from the design's size table (design-discussion.md, section 2). A 12 px margin, a
 * bar 88 high, an 8 px gap, a rack of two columns of four 88 px items on the child's hand side, and the
 * largest even square that lets the table fit beside the rack and under the bar: 120 at 1180 by 820, 100
 * at 1024 by 768, 92 at 960 by 600. A window under 600 high or 920 wide is the small form: the same
 * screen with 56 px buttons (squares of 60 at 844 by 390), and smaller buttons still where the window
 * is too low for four rows of them.
 *
 * A lesson's mat is 6 by 4. Its square is the same sum, but never over 140 and with 12 px of the table
 * top left above and below the mat: 140, 134 and 114, as the size table says.
 *
 * The table and the caption strip under it sit in the middle of the room under the bar, so nothing that
 * can be pressed is on the bottom edge or in a bottom corner.
 */
export function lookLayout(width: number, height: number, t: Pick<LookTable, 'hand' | 'cols' | 'rows' | 'lesson'>): LookLayout {
  const small = height < 600 || width < 920;
  // The small form's buttons are 56. In a window too low for the bar and the rack's four rows (under
  // 336 high) they are smaller still, down to 40, so the rack's last row is not off the bottom.
  const unit = small ? Math.max(40, Math.min(56, Math.floor((height - 2 * MARGIN - 4 * GAP) / 5))) : 88;
  const go = small ? Math.round((unit * 76) / 56) : 120, step = unit + GAP;
  const ids: readonly RackItem[] = t.lesson ?? rackItems;
  const rackW = 2 * unit + GAP;
  const w = width - 2 * MARGIN, h = height - 2 * MARGIN - step;
  const fit = Math.min((w - rackW - GAP) / t.cols, (h - (t.lesson ? 24 : 0)) / t.rows, t.lesson ? 140 : 999);
  const square = 2 * Math.floor(fit / 2);
  const gw = square * t.cols, gh = square * t.rows;
  const under = h - gh >= GAP + CAPTION;
  const x0 = MARGIN + Math.floor((w - gw - GAP - rackW) / 2);
  const y0 = MARGIN + step + Math.floor((h - gh - (under ? GAP + CAPTION : 0)) / 2);
  const left = t.hand === 'left';
  const grid: Box = { x: x0 + (left ? rackW + GAP : 0), y: y0, w: gw, h: gh };
  const rack: Box = { x: left ? x0 : x0 + gw + GAP, y: y0, w: rackW, h: Math.ceil(ids.length / 2) * step - GAP };
  const caption: Box = { x: grid.x, y: Math.min(y0 + gh + GAP, height - 6 - CAPTION), w: gw, h: CAPTION };
  const bar: Box = { x: MARGIN, y: MARGIN, w, h: unit };
  // The bar is the same for both hands: five on the left, Undo, New table and GO on the right.
  const lefts = barButtons.slice(0, 5).filter((id) => !t.lesson || id !== 'friends');
  const rights: BarButton[] = t.lesson ? ['go'] : ['go', 'new', 'undo'];
  let rx = bar.x + bar.w + GAP;
  const buttons = [
    ...lefts.map((id, i) => ({ id, box: { x: bar.x + i * step, y: bar.y, w: unit, h: unit } })),
    ...rights.map((id) => {
      const bw = id === 'go' ? go : unit;
      rx -= bw + GAP;
      return { id, box: { x: rx, y: bar.y, w: bw, h: unit } };
    }),
  ];
  const items = ids.map((id, i) => ({ id, box: { x: rack.x + (i % 2) * step, y: rack.y + (i >> 1) * step, w: unit, h: unit } }));
  return { bar, grid, rack, caption, square, unit, buttons, items };
}

function cellOf(L: LookLayout, t: Pick<LookTable, 'cols' | 'shift'>, at: number): Cell {
  const [dx, dy] = t.shift?.get(at) ?? [0, 0];
  return { x: L.grid.x + (at % t.cols) * L.square + dx, y: L.grid.y + Math.floor(at / t.cols) * L.square + dy, s: L.square };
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
  const { grid: m, square: s } = L;
  g.save();
  soft(g, s, 1.4);
  g.fillStyle = C.feltDark;
  rr(g, m.x, m.y, m.w, m.h, 14);
  g.fill();
  g.restore();
  g.save();
  rr(g, m.x, m.y, m.w, m.h, 14);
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
  for (let c = 1; c < t.cols; c++) line(g, m.x + c * s, m.y, m.x + c * s, m.y + m.h);
  for (let r = 1; r < t.rows; r++) line(g, m.x, m.y + r * s, m.x + m.w, m.y + r * s);
  g.setLineDash([]);
  if (t.home !== undefined) homeMark(g, cellOf(L, { cols: t.cols }, t.home));
  g.restore();
  // The hem.
  g.strokeStyle = 'rgba(255,255,255,.6)';
  g.lineWidth = 2;
  g.setLineDash([8, 6]);
  rr(g, m.x + 6, m.y + 6, m.w - 12, m.h - 12, 9);
  g.stroke();
  g.setLineDash([]);
}

/**
 * The home mark: a round patch printed on the mat with a small engine on it, where the engine stands
 * when there is no track to stand on. It is not a piece: track is laid over it.
 */
function homeMark(g: G, c: Cell) {
  const s = c.s, x = c.x + s / 2, y = c.y + s / 2, u = s / 100;
  g.fillStyle = 'rgba(255,248,205,.42)';
  disc(g, x, y, s * 0.41);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.8)';
  g.lineWidth = s * 0.03;
  g.stroke();
  g.strokeStyle = 'rgba(45,95,35,.45)';
  g.lineWidth = 1.5;
  g.setLineDash([4, 5]);
  disc(g, x, y, s * 0.345);
  g.stroke();
  g.setLineDash([]);
  // The print: an engine seen from the side, in the felt's own pale thread.
  g.fillStyle = 'rgba(255,255,255,.5)';
  g.beginPath();
  g.roundRect(x - 22 * u, y - 14 * u, 17 * u, 22 * u, 3 * u);
  g.roundRect(x - 5 * u, y - 4 * u, 27 * u, 12 * u, 5 * u);
  g.roundRect(x + 10 * u, y - 13 * u, 7 * u, 10 * u, 2 * u);
  g.fill();
  for (const [dx, r] of [[-13, 8], [4, 5.5], [16, 5.5]]) {
    disc(g, x + dx * u, y + 11 * u, r * u);
    g.fill();
  }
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
    const c = cellOf(L, { cols: t.cols }, at), mx = c.x + h, my = c.y + h;
    const col = at % t.cols, row = Math.floor(at / t.cols);
    const next = (d: Dir): number | undefined => {
      const x = col + V[d][0], y = row + V[d][1];
      return x < 0 || y < 0 || x >= t.cols || y >= t.rows ? undefined : y * t.cols + x;
    };
    // An arm to each river square beside this one. At the table's edge the ribbon runs on off the mat.
    const arms: [Dir, number][] = [];
    for (const d of ['n', 'e', 's', 'w'] as const) {
      const n = next(d);
      if (n !== undefined ? wet(n) : wet(next(BACK[d]))) arms.push([d, n !== undefined ? h + 0.5 : h + Math.max(L.grid.w, L.grid.h)]);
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
    const c = cellOf(L, { cols: t.cols }, at);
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
function paintTrack(g: G, runs: Run[], s: number) {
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

/** The lamp on the path just filled: a soft highlight at its upper left that falls away into shade. */
function lit(g: G, x: number, y: number, w: number, h: number, k = 1) {
  const light = g.createLinearGradient(x, y, x + w, y + h);
  light.addColorStop(0, `rgba(255,255,255,${0.3 * k})`);
  light.addColorStop(0.55, 'rgba(255,255,255,0)');
  light.addColorStop(1, `rgba(45,20,5,${0.22 * k})`);
  g.fillStyle = light;
  g.fill();
}

/** A wooden block: its top, and the face towards the child. */
function block(g: G, x: number, y: number, w: number, d: number, z0: number, z1: number, top: string, front: string, r = 3) {
  const yt = y - z1 * K;
  g.fillStyle = front;
  rr(g, x, yt + d - r, w, (z1 - z0) * K + r, [0, 0, r, r]);
  g.fill();
  lit(g, x, yt + d - r, 0, (z1 - z0) * K + r, 0.8);
  g.fillStyle = top;
  rr(g, x, yt, w, d, r);
  g.fill();
  lit(g, x, yt, w, d);
  g.strokeStyle = 'rgba(255,255,255,.4)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(x + 1, yt + d - r);
  g.lineTo(x + 1, yt + r);
  g.quadraticCurveTo(x + 1, yt + 1, x + r, yt + 1);
  g.lineTo(x + w - r, yt + 1);
  g.stroke();
}

/**
 * A block-built house: walls, an arched door and lamp-lit windows on the near wall, a roof with its ridge
 * running left to right, a chimney. `h` is how tall the walls are.
 */
function house(g: G, s: number, x: number, y: number, w: number, d: number, h: number, windows: number, tiles = C.red, wall = '#f6dcae', open = false) {
  const up = h * K, top = y + d - up, o = s * 0.04, rise = s * 0.13;
  g.save();
  soft(g, s, 1.2);
  g.fillStyle = wall;
  rr(g, x, top, w, up, [0, 0, 3, 3]);
  g.fill();
  g.restore();
  lit(g, x, top, w, 0, 0.9);
  // The door, with its step. The windows: warm lamps inside.
  const dw = Math.min(w * 0.3, s * 0.15), dh = up * 0.8, dx = x + (w - dw) / 2, ww = Math.min(s * 0.1, up * 0.42);
  g.fillStyle = shade(wall, -0.2);
  rr(g, dx - s * 0.025, y + d - 2, dw + s * 0.05, s * 0.035 + 2, 2);
  g.fill();
  g.fillStyle = open ? C.dark : C.teal;
  rr(g, dx, y + d - dh, dw, dh, [dw / 2, dw / 2, 0, 0]);
  g.fill();
  if (!open) lit(g, dx, 0, dw, 0);
  g.strokeStyle = C.tealDark;
  g.lineWidth = 1.5;
  g.stroke();
  if (open) {
    // The door swung open: seen edge on, beside the dark doorway.
    g.fillStyle = C.teal;
    rr(g, dx - dw * 0.3, y + d - dh * 0.92, dw * 0.3, dh * 0.92, [dw * 0.15, 0, 0, 0]);
    g.fill();
    g.stroke();
  } else {
    g.fillStyle = C.gold;
    disc(g, dx + dw * 0.72, y + d - dh * 0.42, Math.max(1.2, s * 0.013));
    g.fill();
  }
  for (let i = 0; i < windows; i++) {
    g.fillStyle = '#ffd27a';
    rr(g, x + w * (i ? 0.81 : 0.19) - ww / 2, top + up * 0.3, ww, ww, 2);
    g.fill();
    g.strokeStyle = C.edge;
    g.lineWidth = 1.5;
    g.stroke();
  }
  // The roof: the far slope with the chimney standing on it, the near slope, the shade under its eave.
  const yb = y - o - up, yf = y + d + o - up, yr = Math.max(yb + 2, y + d / 2 - (h + rise) * K), r = o + 2;
  g.fillStyle = 'rgba(60,30,10,.22)';
  g.fillRect(x, yf, w, s * 0.03);
  g.fillStyle = shade(tiles, -0.28);
  rr(g, x - o, yr, w + 2 * o, yf - yr + 3, [0, 0, r, r]);
  g.fill();
  g.fillStyle = shade(tiles, 0.22);
  rr(g, x - o, yb, w + 2 * o, yr - yb, [r, r, 0, 0]);
  g.fill();
  g.fillStyle = shade(tiles, -0.4);
  rr(g, x + w * 0.7, yb - s * 0.05, s * 0.09, yr - yb + s * 0.05, 2);
  g.fill();
  g.fillStyle = tiles;
  rr(g, x - o, yr, w + 2 * o, yf - yr, [0, 0, r, r]);
  g.fill();
  lit(g, x - o, yr, w + 2 * o, yf - yr);
  // The ridge, and two courses of tiles.
  g.lineWidth = 2;
  for (const k of [0, 0.38, 0.7]) {
    g.strokeStyle = shade(tiles, k ? -0.16 : 0.5);
    line(g, x - o + 2, yr + (yf - yr) * k, x + w + o - 2, yr + (yf - yr) * k);
  }
}

/** The lessons' three stops: the colour of each one's walls and roof. */
const STOPS: Partial<Record<LookKind, readonly [wall: string, tiles: string]>> = {
  bakery: ['#f6dcae', C.red], cabin: ['#cf9a66', C.green], shore: ['#e6f2f1', C.blue],
};

/** A stop's sign: a round board on a post with the stop's picture on it: a loaf, a book or a shell. */
function sign(g: G, s: number, x: number, y: number, kind: LookKind) {
  const r = s * 0.125;
  g.fillStyle = C.woodSide;
  rr(g, x - s * 0.02, y, s * 0.04, r + s * 0.13, 2);
  g.fill();
  g.save();
  soft(g, s, 0.6);
  g.fillStyle = C.cream;
  disc(g, x, y, r);
  g.fill();
  g.restore();
  g.strokeStyle = C.edge;
  g.lineWidth = Math.max(2, s * 0.022);
  g.stroke();
  g.save();
  g.translate(x, y);
  g.scale(r / 10, r / 10);
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 1.1;
  if (kind === 'bakery') {
    g.fillStyle = '#dc9c50';
    g.strokeStyle = C.tieDark;
    rr(g, -6.8, -3.6, 13.6, 8, 4);
    g.fill();
    g.stroke();
    for (const i of [-3.4, 0, 3.4]) line(g, i - 1, -1.8, i + 1, 1.4);
  } else if (kind === 'cabin') {
    g.fillStyle = C.blue;
    rr(g, -7.4, -3.4, 14.8, 8.6, 1.5);
    g.fill();
    g.fillStyle = '#fff';
    g.strokeStyle = '#9fb4c8';
    for (const side of [-1, 1]) {
      rr(g, side < 0 ? -6.6 : 0.3, -4.6, 6.3, 8.6, 1.2);
      g.fill();
      g.stroke();
      for (const i of [-2.2, 0, 2.2]) line(g, side * 1.9, i, side * 5.2, i);
    }
  } else {
    g.fillStyle = '#f7a9b4';
    g.strokeStyle = '#c56a7c';
    g.beginPath();
    g.moveTo(0, 6);
    g.arc(0, -0.3, 6.6, Math.PI * 0.86, Math.PI * 0.14);
    g.closePath();
    g.fill();
    g.stroke();
    for (const a of [1.17, 1.5, 1.83]) line(g, 0, 5, Math.cos(Math.PI * a) * 5.6, -0.3 + Math.sin(Math.PI * a) * 5.6);
  }
  g.restore();
}

/**
 * A stuffed felt hill, stitched round the bottom. `mouths` are the sides a rail goes in by. `stone` rings
 * each with a stone arch (plain track on a hill square); without it they have the toy tunnel's wooden ring.
 */
function mound(g: G, c: Cell, mouths: readonly Dir[], stone = false) {
  const s = c.s, mx = c.x + s / 2, my = c.y + s / 2, rx = s * 0.44, cy = my + s * 0.1, up = s * 0.52, down = s * 0.27;
  const dome = () => {
    g.beginPath();
    g.ellipse(mx, cy, rx, up, 0, Math.PI, 0);
    g.ellipse(mx, cy, rx, down, 0, 0, Math.PI);
  };
  g.save();
  soft(g, s, 1.3);
  g.fillStyle = C.hillDark;
  dome();
  g.fill();
  g.restore();
  const light = g.createRadialGradient(mx - rx * 0.35, cy - up * 0.5, 2, mx, cy - up * 0.1, rx * 1.3);
  light.addColorStop(0, C.hillLight);
  light.addColorStop(0.55, C.hill);
  light.addColorStop(1, C.hillDark);
  g.fillStyle = light;
  g.fill();
  // The stitches, 5 px inside the edge. On a card's small picture of a table there is no room for them.
  if (down > 6) {
    g.strokeStyle = 'rgba(255,255,255,.5)';
    g.lineWidth = 1.5;
    g.setLineDash([5, 5]);
    g.beginPath();
    g.ellipse(mx, cy, rx - 5, down - 5, 0, 0.1, Math.PI - 0.1);
    g.stroke();
  }
  for (const d of mouths) {
    if (d === 'n') continue;
    g.beginPath();
    if (d === 's') {
      const hw = s * 0.215, base = cy + down + s * 0.02, top = base - s * 0.3 + hw;
      g.moveTo(mx - hw, base);
      g.lineTo(mx - hw, top);
      g.arc(mx, top, hw, Math.PI, 0);
      g.lineTo(mx + hw, base);
    } else g.ellipse(mx + V[d][0] * (rx - s * 0.03), my, s * 0.075, s * 0.225, 0, 0, TAU);
    g.fillStyle = C.dark;
    g.fill();
    g.setLineDash([]);
    g.lineCap = 'butt';
    g.strokeStyle = stone ? C.stoneDark : C.woodSide;
    g.lineWidth = s * (stone ? 0.08 : 0.055);
    g.stroke();
    if (stone) g.setLineDash([s * 0.075, 2.4]);
    g.strokeStyle = stone ? C.stone : C.tie;
    g.lineWidth = s * (stone ? 0.06 : 0.032);
    g.stroke();
  }
  g.setLineDash([]);
}

/** A bell on a wooden post, the way the game's painted bell post hangs. */
function bellPost(g: G, s: number, x: number, y: number) {
  const top = y - s * 0.36, pw = s * 0.06, bx = x + s * 0.16, by = top + s * 0.1, r = s * 0.09;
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

/** Under the rails: a bridge's deck, the plank deck that carries plain track over the river, a stop's platform. */
function paintUnder(g: G, c: Cell, p: LookPiece, ground: Ground) {
  const s = c.s, mx = c.x + s / 2, my = c.y + s / 2;
  const across = p.ends[0] === 'n' || p.ends[0] === 's';
  if (p.kind === 'bridge') {
    const x = across ? mx - s * 0.27 : c.x + s * 0.05, y = across ? c.y + s * 0.05 : my - s * 0.27;
    const w = across ? s * 0.54 : s * 0.9, d = across ? s * 0.9 : s * 0.54;
    // Its top lies where the rail is drawn; the face towards the child hangs below it.
    g.save();
    soft(g, s, 1.2);
    block(g, x, y + s * 0.1, w, d, 0, (s * 0.1) / K, '#dba869', '#9a6233', 5);
    g.restore();
    block(g, x, y + s * 0.1, w, d, 0, (s * 0.1) / K, '#dba869', '#9a6233', 5);
    if (!across) {
      // The arch the water runs under, cut in the near face.
      g.save();
      rr(g, x, y + d, w, s * 0.1, [0, 0, 5, 5]);
      g.clip();
      g.fillStyle = '#2d6a97';
      oval(g, mx, y + d + s * 0.105, s * 0.2, s * 0.09);
      g.fill();
      g.restore();
    }
  } else if (p.kind === 'track' && ground === 'river') {
    // The plank deck: boards laid across the rail, wherever the rail runs.
    const deck = new Path2D(), kerb = new Path2D(), w = s * 0.7;
    for (const r of runsOf(c, p, () => false)) {
      trace(deck, r.seg, 0, r.t0, r.t1);
      for (const side of [-1, 1]) trace(kerb, r.seg, side * (w / 2 - s * 0.025), r.t0, r.t1);
    }
    g.save();
    g.lineCap = 'butt';
    g.lineWidth = w;
    g.save();
    g.translate(0, s * 0.06);
    soft(g, s);
    g.strokeStyle = '#6f4426';
    g.stroke(deck);
    g.restore();
    g.strokeStyle = '#8a5730';
    g.stroke(deck);
    g.strokeStyle = '#c8935a';
    g.setLineDash([s * 0.1, 1.6]);
    g.stroke(deck);
    g.setLineDash([]);
    g.strokeStyle = '#e6bb84';
    g.lineWidth = s * 0.05;
    g.stroke(kerb);
    g.restore();
  } else if (STOPS[p.kind]) {
    g.save();
    soft(g, s, 0.6);
    block(g, c.x + s * 0.03, c.y + s * 0.05, s * 0.94, s * 0.24, 0, s * 0.05, '#f1dfb9', '#c4a273', 4);
    g.restore();
  }
}

/** Behind the train: a cottage, a stop's house and sign, a bell post, a bridge's far side, a lever on the far side. */
function paintBehind(g: G, c: Cell, p: LookPiece) {
  const s = c.s, mx = c.x + s / 2, my = c.y + s / 2;
  const across = p.ends[0] === 'n' || p.ends[0] === 's';
  const stop = STOPS[p.kind];
  if (p.kind === 'cottage') {
    // A bush beside the house, so a cottage on the grass is a small garden.
    g.save();
    soft(g, s, 0.6);
    g.fillStyle = C.hill;
    disc(g, c.x + s * 0.87, my + s * 0.24, s * 0.09);
    g.fill();
    g.restore();
    g.fillStyle = C.hillLight;
    disc(g, c.x + s * 0.85, my + s * 0.22, s * 0.05);
    g.fill();
    house(g, s, c.x + s * 0.13, c.y + s * 0.52, s * 0.62, s * 0.3, s * 0.52, 2, C.red, '#f6dcae', p.open);
  }
  if (stop) {
    // Small enough that a stop in the top row stays clear of the bar.
    house(g, s, c.x + s * 0.08, c.y + s * 0.1, s * 0.48, s * 0.17, s * 0.3, 1, stop[1], stop[0]);
    sign(g, s, c.x + s * 0.79, c.y + s * 0.11, p.kind);
  }
  if (p.kind === 'chime') {
    if (across) bellPost(g, s, c.x + s * 0.1, my + s * 0.14);
    else bellPost(g, s, mx - s * 0.24, c.y + s * 0.3);
  }
  if (p.kind === 'bridge' && !across) bridgeWall(g, s, c.x + s * 0.05, my - s * 0.24, s * 0.9);
  if (p.kind === 'switch' && leverSpot(c, p)[1] < my) lever(g, c, p);
}

/**
 * In front of the train, or over it: a tunnel, a hill (with a stone arch at each of `mouths` when track
 * runs through it), the near side of a bridge, a near lever, the stop at the end of a line.
 */
function paintFront(g: G, c: Cell, p: LookPiece | null, hill: boolean, mouths: readonly Dir[]) {
  const s = c.s, mx = c.x + s / 2, my = c.y + s / 2;
  if (hill) mound(g, c, mouths, p?.kind !== 'tunnel');
  if (!p) return;
  if (p.kind === 'bridge') {
    if (p.ends[0] === 'n' || p.ends[0] === 's') {
      railing(g, s, mx - s * 0.245, c.y + s * 0.1);
      railing(g, s, mx + s * 0.245, c.y + s * 0.1);
    } else bridgeWall(g, s, c.x + s * 0.05, my + s * 0.27, s * 0.9);
  }
  if (p.kind === 'switch' && leverSpot(c, p)[1] >= my) lever(g, c, p);
  if (p.ends.length === 1) {
    // The stop at the end of a line: a red beam across the rail.
    const d = p.ends[0], flat = d === 'n' || d === 's', w = s * (flat ? 0.42 : 0.09), dp = s * (flat ? 0.09 : 0.42);
    const x = mx - V[d][0] * s * 0.22 - w / 2, y = my - V[d][1] * s * 0.22 - dp / 2;
    g.save();
    soft(g, s, 0.7);
    block(g, x, y, w, dp, 0, s * 0.2, C.red, C.redDark, 3);
    g.restore();
    g.fillStyle = C.cream;
    if (flat) g.fillRect(x + w * 0.4, y - s * 0.2 * K, w * 0.2, dp);
    else g.fillRect(x, y - s * 0.2 * K + dp * 0.4, w, dp * 0.2);
  }
}

/** The side of a bridge whose rail runs left to right: a low wall with an arched top and three slots, as the toy has. */
function bridgeWall(g: G, s: number, x: number, y: number, len: number) {
  const low = s * 0.06, high = s * 0.18;
  g.save();
  soft(g, s, 0.5);
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - low);
  g.quadraticCurveTo(x + len / 2, y - 2 * high + low, x + len, y - low);
  g.lineTo(x + len, y);
  g.closePath();
  g.fillStyle = '#ecbb80';
  g.fill();
  g.restore();
  lit(g, x, y - high, len, high);
  g.strokeStyle = '#8a5730';
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = '#8a5730';
  for (const k of [0.28, 0.5, 0.72]) {
    rr(g, x + len * k - s * 0.05, y - s * 0.09, s * 0.1, s * 0.035, s * 0.02);
    g.fill();
  }
}

/** The side rail of a bridge whose rail runs up and down the screen: a rounded bar on three short posts. */
function railing(g: G, s: number, x: number, y: number) {
  const up = s * 0.08, w = s * 0.05, len = s * 0.84;
  g.save();
  g.lineCap = 'round';
  for (const k of [0.04, 0.5, 0.96]) {
    g.strokeStyle = '#8a5730';
    g.lineWidth = w * 0.8;
    line(g, x, y + len * k, x, y + len * k - up);
  }
  for (const [oy, colour, width] of [[2.5, '#8a5730', w], [0, '#e9b377', w], [-w * 0.25, '#fbe0b4', w * 0.3]] as const) {
    g.strokeStyle = colour;
    g.lineWidth = width;
    line(g, x, y - up + oy, x, y + len - up + oy);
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
  const kx = x + V[way][0] * s * 0.085, ky = y + V[way][1] * s * 0.085 - s * 0.12;
  g.save();
  soft(g, s, 0.6);
  block(g, x - s * 0.075, y - s * 0.045, s * 0.15, s * 0.09, 0, s * 0.06, '#8a5730', '#5e3a1f', 3);
  g.restore();
  g.lineCap = 'round';
  g.strokeStyle = '#4a3020';
  g.lineWidth = s * 0.035;
  line(g, x, y - s * 0.03, kx, ky);
  g.fillStyle = C.redDark;
  disc(g, kx, ky + 1, s * 0.075);
  g.fill();
  g.fillStyle = C.red;
  disc(g, kx, ky, s * 0.075);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.65)';
  disc(g, kx - s * 0.024, ky - s * 0.026, s * 0.024);
  g.fill();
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
/** A wheel stands on the rail: the rails are this far from the middle, in the train's own units. */
const AXLE = (GAUGE * 130) / TRAIN + 1.5;

/** A wooden wheel on edge: a dark tyre, a pale face on the outside, a pin in the middle. */
function wheel(x: number, side: number, r: number): Part {
  const y = side * AXLE;
  const chord = (z: number, k: number) => Math.sqrt(Math.max(0, r * r * k * k - (z - r) * (z - r)));
  return {
    x, y, z0: 0, z1: 2 * r, side: '#6b4424', top: '#6b4424',
    shape: (g, z) => g.roundRect(x - chord(z, 1), y - 2.5, 2 * chord(z, 1), 5, 2),
    on: [
      { x, y, z0: r * 0.28, z1: r * 1.72, side: '#f3cf99', top: '#f3cf99', shape: (g, z) => g.rect(x - chord(z, 0.72), y + side * 2.1 - 0.7, 2 * chord(z, 0.72), 1.4) },
      { x, y, z0: r * 0.78, z1: r * 1.22, side: C.rail, top: C.rail, shape: (g, z) => g.rect(x - chord(z, 0.22), y + side * 2.4 - 0.6, 2 * chord(z, 0.22), 1.2) },
    ],
  };
}

/**
 * Draw a vehicle as slices stacked up the screen, far parts first, so it has sides at any angle. Each
 * side is darker towards the table, and each top has the lamp's light on the edge towards the lamp.
 */
function paintParts(g: G, cx: number, cy: number, a: number, u: number, base: Part, parts: Part[]) {
  const far = (p: Part) => p.x * Math.sin(a) + p.y * Math.cos(a);
  const step = 1 / (u * K);
  // The lamp is up and to the left of the screen: this is that way in the vehicle's own frame.
  const lx = -(Math.cos(a) + Math.sin(a)) * 26, ly = (Math.sin(a) - Math.cos(a)) * 26;
  const lamp = g.createLinearGradient(lx, ly, -lx, -ly);
  lamp.addColorStop(0, 'rgba(255,255,255,.4)');
  lamp.addColorStop(0.6, 'rgba(255,255,255,0)');
  lamp.addColorStop(1, 'rgba(30,15,5,.2)');
  const slice = (p: Part) => {
    const put = (z: number, colour: string | CanvasGradient, top = false) => {
      g.save();
      g.translate(cx, cy - z * u * K);
      g.rotate(a);
      g.scale(u, u);
      g.beginPath();
      p.shape(g, z);
      g.fillStyle = colour;
      g.fill();
      if (top) {
        g.fillStyle = lamp;
        g.fill();
        p.deco?.(g);
      }
      g.restore();
    };
    for (let z = p.z0; z < p.z1; z += step) put(z, shade(p.side, 0.1 - 0.3 * (1 - (z - p.z0) / (p.z1 - p.z0))));
    put(p.z1, p.top, true);
    for (const q of p.on ?? []) slice(q);
  };
  slice(base);
  for (const p of [...parts].sort((p, q) => far(p) - far(q))) slice(p);
}

/** `up`: how high it is lifted, in squares. The higher, the further off, the smaller and the fainter its shadow. */
function vehicleShadow(g: G, cx: number, cy: number, a: number, u: number, half: number, up = 0) {
  const k = 1 - 0.22 * up;
  g.save();
  g.translate(cx + (2 + 26 * up) * u, cy + (5 + 20 * up) * u);
  g.rotate(a);
  g.scale(u * k, u * k);
  g.shadowColor = 'rgba(25,40,15,.5)';
  g.shadowBlur = (7 + 9 * up) * u;
  g.fillStyle = `rgba(25,40,15,${0.3 - 0.1 * up})`;
  g.beginPath();
  g.roundRect(-half, -16, 2 * half, 32, 9);
  g.fill();
  g.restore();
}

/**
 * A wooden toy engine: a round red boiler with a chimney and a brass dome, a blue cab with windows under
 * a red roof, two big wheels and four small ones that stand on the two rails. `up`: lifted off the table
 * by a hand, this many squares.
 */
export function drawEngine(g: G, cx: number, cy: number, a: number, s: number, up = 0) {
  const u = (s / 130) * TRAIN;
  const base: Part = { x: 0, y: 0, z0: 4, z1: 9, side: C.woodSide, top: C.wood, shape: box(-41, -11, 41, 11, 4) };
  const buffer: Part = { x: 41, y: 0, z0: 4, z1: 12, side: C.railDark, top: C.rail, shape: box(38, -13, 43, 13, 2) };
  const boiler: Part = {
    // A barrel lying along the rail: each slice is as wide as the barrel is at that height.
    x: 17, y: 0, z0: 9, z1: 29, side: C.redDark, top: C.red,
    shape: (g, z) => {
      const half = Math.max(5, Math.sqrt(Math.max(0, 121 - (z - 18) * (z - 18))));
      g.roundRect(-6, -half, 44, 2 * half, Math.min(half, 9));
    },
    on: [
      { x: 6, y: 0, z0: 29, z1: 35, side: C.goldDark, top: C.gold, shape: round(4, 0, 4.5) },
      {
        x: 24, y: 0, z0: 29, z1: 41, side: '#4a352b', top: '#6b4d3d', shape: round(24, 0, 5),
        on: [{
          x: 24, y: 0, z0: 41, z1: 45, side: '#3a2a22', top: '#6b4d3d', shape: round(24, 0, 7),
          deco: (g) => {
            g.fillStyle = C.dark;
            g.beginPath();
            g.arc(24, 0, 4, 0, TAU);
            g.fill();
          },
        }],
      },
    ],
  };
  const cab: Part = {
    x: -23, y: 0, z0: 9, z1: 34, side: C.blueDark, top: C.blue, shape: box(-41, -12.5, -6, 12.5, 3),
    on: [
      // The windows: a band of glass that shows on each wall.
      { x: -23, y: 0, z0: 21, z1: 29, side: '#cfeaf7', top: C.blueDark, shape: box(-36, -12.8, -11, 12.8, 1) },
      { x: -23, y: 0, z0: 34, z1: 38, side: C.redDark, top: C.red, shape: box(-43, -14, -4, 14, 5) },
    ],
  };
  vehicleShadow(g, cx, cy, a, u, 42, up);
  paintParts(g, cx, cy - up * s, a, u, base, [buffer, boiler, cab, ...[-1, 1].flatMap((side) => [wheel(-24, side, 11), wheel(7, side, 7.5), wheel(27, side, 7.5)])]);
}

/**
 * An open wooden wagon. Up to four friends sit in it, upright, and the near wall is drawn again over
 * their laps. `up`: lifted off the table, this many squares. `wave`: how far through waving they are.
 */
export function drawWagon(g: G, cx: number, ground: number, a: number, s: number, friends: readonly string[] = [], up = 0, wave = 0) {
  const u = (s / 130) * TRAIN, cy = ground - up * s;
  const base: Part = { x: 0, y: 0, z0: 4, z1: 9, side: C.woodSide, top: '#b9824c', shape: box(-28, -13, 28, 13, 4) };
  const wall = (z: number, colour: string) => {
    g.save();
    g.translate(cx, cy - z * u * K);
    g.rotate(a);
    g.scale(u, u);
    g.strokeStyle = colour;
    g.lineWidth = 4.5;
    g.beginPath();
    g.roundRect(-25.5, -11.5, 51, 23, 4);
    g.stroke();
    g.restore();
  };
  const walls = () => {
    for (let z = 9; z < 21; z += 1 / (u * K)) wall(z, z < 12 ? C.woodSide : shade(C.teal, -0.3 + (z - 12) * 0.03));
    wall(21, shade(C.teal, 0.35));
    wall(21.6, C.teal);
  };
  vehicleShadow(g, cx, ground, a, u, 29, up);
  paintParts(g, cx, cy, a, u, base, [-1, 1].flatMap((side) => [wheel(-15, side, 7), wheel(15, side, 7)]));
  walls();
  if (!friends.length) return;
  // One sits in the middle; two sit one behind the other; more sit two by two.
  const n = friends.length, r = (n > 2 ? 9.5 : n > 1 ? 11.5 : 14) * u;
  const seats = friends.map((colour, i) => {
    const sx = n > 1 ? (i % 2 ? 12 : -12) : 0, sy = n > 2 ? (i < 2 ? -6 : 6) : 0;
    return { colour, i, x: cx + (sx * Math.cos(a) - sy * Math.sin(a)) * u, y: cy + (sx * Math.sin(a) + sy * Math.cos(a)) * u };
  });
  for (const f of seats.sort((p, q) => p.y - q.y)) {
    g.fillStyle = shade(f.colour, -0.08);
    oval(g, f.x, f.y - 20 * K * u, r * 0.85, r * 0.85);
    g.fill();
    const top = f.y - 30 * K * u - r - hill(wave) * r * 0.25;
    if (hill(wave) > 0) wavingPaw(g, f.x, top, r, f.colour, f.i % 2 ? 1 : -1, wave);
    drawFriend(g, f.x, top, r, f.colour);
  }
  // The near wall again, over the friends' laps.
  g.save();
  g.beginPath();
  g.rect(cx - 60 * u, cy - 6 * u, 120 * u, 60 * u);
  g.clip();
  walls();
  g.restore();
}

/** A friend's paw, held up beside the ear and waved. It comes up from behind the wagon's wall and goes down again. */
function wavingPaw(g: G, x: number, y: number, r: number, colour: string, side: number, wave: number) {
  const up = Math.min(1, hill(wave) * 1.8), a = -Math.PI / 2 + side * (0.62 + 0.4 * sway(wave, 3));
  const sx = x + side * r * 0.75, sy = y + r * 0.9, px = sx + Math.cos(a) * r * 1.5 * up, py = sy + Math.sin(a) * r * 1.5 * up;
  g.lineCap = 'round';
  for (const [w, c] of [[0.6, shade(colour, -0.35)], [0.44, shade(colour, -0.08)]] as const) {
    g.strokeStyle = c;
    g.lineWidth = r * w;
    line(g, sx, sy, px, py);
  }
  g.fillStyle = shade(colour, 0.4);
  disc(g, px, py, r * 0.2);
  g.fill();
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
    if (ends.length === 1) {
      // A stop at the end of a line: the train leaves it by its one end, or comes in by it.
      const out = seg(c, null, ends[0]);
      return k > 0 ? { ...out, x0: out.x1, y0: out.y1, x1: out.x0, y1: out.y0 } : out;
    }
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

interface Vehicle { x: number; y: number; a: number; wagon: boolean; lift: number; k: number }

/** The engine and its wagon on the rail. Each sits on two points of the rail, so it swings through a curve. */
function vehicles(L: LookLayout, t: LookTable): Vehicle[] {
  const tr = t.train;
  if (tr?.cars) return tr.cars.map((c) => ({ x: L.grid.x + c.x * L.square, y: L.grid.y + c.y * L.square, a: c.a, wagon: !!c.wagon, lift: c.lift ?? 0, k: c.k ?? 1 }));
  if (!tr || !tr.route.length) return [];
  const s = L.square, segs = routeSegs(L, t, tr.route);
  let d = tr.at * s;
  if (tr.step !== undefined) {
    const whole = Math.min(segs.length - 1, Math.max(0, Math.floor(tr.step)));
    d = segs.slice(0, whole).reduce((sum, g) => sum + g.len, 0) + Math.min(1, Math.max(0, tr.step - whole)) * segs[whole].len;
  }
  const place = (mid: number, base: number, wagon: boolean): Vehicle => {
    const [x0, y0] = along(segs, mid - base / 2), [x1, y1] = along(segs, mid + base / 2);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, a: Math.atan2(y1 - y0, x1 - x0), wagon, lift: 0, k: 1 };
  };
  const out = [place(d, s * 0.4 * TRAIN, false)];
  // The wagon needs rail behind the engine: on the home mark the engine stands alone.
  const behind = s * 0.61 * TRAIN;
  if (d - behind > s * 0.1) out.push(place(d - behind, s * 0.26 * TRAIN, true));
  return out;
}

// What shows over the table --------------------------------------------------

/** A glow: a soft halo and a double ring, light inside dark, so it shows on any ground. */
function glow(g: G, x: number, y: number, r: number) {
  const halo = g.createRadialGradient(x, y, r * 0.2, x, y, r * 1.5);
  halo.addColorStop(0, 'rgba(255,240,150,.7)');
  halo.addColorStop(1, 'rgba(255,240,150,0)');
  g.fillStyle = halo;
  disc(g, x, y, r * 1.5);
  g.fill();
  ring(g, () => disc(g, x, y, r), r * 0.2);
}

/** A double ring round a path: a light line inside a dark one. */
function ring(g: G, path: () => void, w: number, light = '#ffe45c') {
  path();
  g.strokeStyle = 'rgba(43,32,24,.85)';
  g.lineWidth = w * 1.8;
  g.stroke();
  g.strokeStyle = light;
  g.lineWidth = w;
  g.stroke();
}

/** A stretch of rail turned about a point: a piece part of the way through its quarter turn. */
function spun(s: Seg, x: number, y: number, a: number): Seg {
  const cos = Math.cos(a), sin = Math.sin(a);
  const at = (px: number, py: number) => [x + (px - x) * cos - (py - y) * sin, y + (px - x) * sin + (py - y) * cos];
  const [x0, y0] = at(s.x0, s.y0), [x1, y1] = at(s.x1, s.y1), [cx, cy] = at(s.cx, s.cy);
  return { ...s, x0, y0, x1, y1, cx, cy, a0: s.a0 + a, a1: s.a1 + a };
}

/** The pegs of the laid rails: bare at each loose end, set in its hole at each join. */
function paintPegs(g: G, runs: Run[], s: number) {
  for (const r of runs) {
    for (const end of [0, 1] as const) {
      const isLoose = end ? r.looseB : r.looseA, t1 = end ? r.t1 : r.t0;
      if (!end && !r.seg.r && r.seg.len < s) continue; // a stub starts at its stop
      if (!end && r.dim) continue; // a switch's two branches share the trunk end
      const [x, y, a] = pointAt(r.seg, isLoose ? t1 : end, 0), out = end ? a : a + Math.PI;
      // A join is drawn once, from the piece on its left or above it.
      if (isLoose || Math.cos(out) + Math.sin(out) > 0.5) paintPeg(g, x, y, out, s, isLoose);
    }
  }
}

// The table ------------------------------------------------------------------

/** The mat and everything on it. This is the part the game draws on its one canvas. */
export function drawTable(g: G, L: LookLayout, t: LookTable) {
  drawMat(g, L, t);
  drawOnMat(g, L, t);
}

/**
 * Everything that lies or stands on the mat: the pieces, the train, and what shows over them.
 * `only` draws one half of it, so the game can keep the rails as a picture while the train moves:
 * `rails` is what lies flat (decks, rails, pegs), `rest` is everything that stands up or moves.
 */
export function drawOnMat(g: G, L: LookLayout, t: LookTable, only?: 'rails' | 'rest') {
  const s = L.square;
  const side = (at: number, d: Dir): number | undefined => {
    const x = (at % t.cols) + V[d][0], y = Math.floor(at / t.cols) + V[d][1];
    return x < 0 || y < 0 || x >= t.cols || y >= t.rows ? undefined : y * t.cols + x;
  };
  const loose = (at: number, d: Dir) => {
    const q = t.pieces[side(at, d) ?? -1];
    return !q || !!q.spin || !q.ends.includes(BACK[d]);
  };
  /** A square a rail runs under a hill in: a tunnel piece, or track on a hill square. */
  const under = (at: number | undefined) => at !== undefined && !!t.pieces[at]?.ends.length && (t.pieces[at]!.kind === 'tunnel' || t.ground[at] === 'hill');
  const runs: Run[] = [], turning: Run[] = [];
  t.pieces.forEach((p, at) => {
    if (!p) return;
    const c = cellOf(L, t, at);
    if (only !== 'rest') paintUnder(g, c, p, t.ground[at]);
    if (!p.spin) runs.push(...runsOf(c, p, (d) => loose(at, d)));
    else for (const r of runsOf(c, p, () => true)) turning.push({ ...r, seg: spun(r.seg, c.x + s / 2, c.y + s / 2, -p.spin) });
  });
  if (only !== 'rest') {
    paintTrack(g, runs, s);
    paintPegs(g, runs, s);
  }
  if (only === 'rails') return;
  // A piece being turned lies over its neighbours, with every end loose.
  paintTrack(g, turning, s);
  paintPegs(g, turning, s);
  // Row by row from the back, so a roof in the row in front covers the train behind it.
  const train = vehicles(L, t);
  const vehicle = (v: Vehicle) => {
    if (v.wagon) drawWagon(g, v.x, v.y, v.a, s * v.k, t.train?.friends, v.lift / v.k, t.train?.wave);
    else drawEngine(g, v.x, v.y, v.a, s, v.lift);
  };
  for (let row = 0; row < t.rows; row++) {
    for (let col = 0; col < t.cols; col++) {
      const at = row * t.cols + col, p = t.pieces[at];
      if (p) paintBehind(g, cellOf(L, t, at), p);
    }
    for (const v of [...train].sort((a, b) => a.y - b.y)) {
      const r = Math.min(t.rows - 1, Math.max(0, Math.floor((v.y - L.grid.y) / s)));
      if (r !== row || v.lift) continue;
      vehicle(v);
      if (!v.wagon) {
        // No wagon to sit in (the home mark, a stop): the friends stand in a row in front of the engine.
        const friends = train.length === 1 ? (t.train?.friends ?? []) : [];
        const r = s * 0.1;
        friends.forEach((colour, i) => {
          const x = v.x + (i - (friends.length - 1) / 2) * r * 2.3, y = v.y + s * 0.3;
          g.fillStyle = 'rgba(30,45,20,.3)';
          oval(g, x, y + r * 1.1, r * 0.9, r * 0.35);
          g.fill();
          drawFriend(g, x, y, r, colour);
        });
      }
    }
    for (let col = 0; col < t.cols; col++) {
      const at = row * t.cols + col, p = t.pieces[at];
      // A hill's mouths: where its rail comes out into the open, not where it runs on under the next hill.
      const mouths = under(at) ? p!.ends.filter((d) => loose(at, d) || !under(side(at, d))) : [];
      paintFront(g, cellOf(L, t, at), p, p ? under(at) : t.ground[at] === 'hill', mouths);
    }
  }
  // What a hand holds is over everything that stands on the table.
  for (const v of [...train].sort((a, b) => a.y - b.y)) if (v.lift) vehicle(v);
  g.lineCap = 'round';
  t.pieces.forEach((p, at) => {
    if (!p?.spin) return;
    // The turn's trail: a short arc behind each end of the piece.
    const c = cellOf(L, t, at);
    g.strokeStyle = 'rgba(255,255,255,.8)';
    g.lineWidth = s * 0.045;
    for (const d of p.ends) {
      const a = Math.atan2(V[d][1], V[d][0]) - p.spin;
      g.beginPath();
      g.arc(c.x + s / 2, c.y + s / 2, s * 0.5, a - 0.8, a - 0.3);
      g.stroke();
    }
  });
  if (t.pop !== undefined) {
    // The pop of a lifted piece: a ring and eight short rays.
    const c = cellOf(L, t, t.pop), x = c.x + s / 2, y = c.y + s / 2;
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = s * 0.035;
    disc(g, x, y, s * 0.2);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8 + 0.4;
      line(g, x + Math.cos(a) * s * 0.28, y + Math.sin(a) * s * 0.28, x + Math.cos(a) * s * 0.37, y + Math.sin(a) * s * 0.37);
    }
  }
  const endGlow = (at: number, d: Dir) => {
    const c = cellOf(L, t, at);
    glow(g, c.x + s / 2 + V[d][0] * s * 0.44, c.y + s / 2 + V[d][1] * s * 0.44, s * 0.21);
  };
  for (const e of t.ends ?? []) endGlow(e.at, e.side);
  if (t.glow) {
    const c = cellOf(L, t, t.glow.at), d = t.glow.side;
    if (d) endGlow(t.glow.at, d);
    else ring(g, () => rr(g, c.x + 5, c.y + 5, s - 10, s - 10, 14), 5);
  }
  const ringed = new Map<number, number>();
  for (const at of t.rings ?? []) {
    // A square named twice shows a second ring inside the first: she pressed again while the first still showed.
    const n = ringed.get(at) ?? 0;
    ringed.set(at, n + 1);
    const c = cellOf(L, { cols: t.cols }, at);
    ring(g, () => disc(g, c.x + s / 2, c.y + s / 2, s * (0.36 - 0.09 * n)), Math.max(3, s * 0.035), '#fff3a0');
  }
  if (t.blink) {
    // The tool she holds, shown where her finger is: there is nothing here for it.
    const c = cellOf(L, { cols: t.cols }, t.blink.at), k = s / 100;
    g.save();
    g.globalAlpha = Math.min(1, Math.max(0, t.blink.k));
    g.translate(c.x + s / 2, c.y + s / 2);
    g.scale(k, k);
    g.fillStyle = 'rgba(255,253,246,.9)';
    disc(g, 0, 0, 40);
    g.fill();
    g.strokeStyle = C.edge;
    g.lineWidth = 3;
    g.stroke();
    toolPicture(g, t.blink.tool);
    g.restore();
  }
}

// The bar and the rack -------------------------------------------------------

/** Draw a button in its own 88 px frame, so the small form's 56 px button is the same picture, smaller. */
function framed(g: G, b: Box, draw: (b: Box) => void) {
  const k = b.h / 88;
  g.save();
  g.translate(b.x, b.y);
  g.scale(k, k);
  draw({ x: 0, y: 0, w: b.w / k, h: 88 });
  g.restore();
}

/** A button's tile: cream, with a wooden edge and a lip below, like a block standing on the table. */
function tile(g: G, b: Box, edge = C.edge) {
  g.save();
  soft(g, 130, 0.8);
  g.fillStyle = C.lip;
  rr(g, b.x, b.y + 5, b.w, b.h - 5, 20);
  g.fill();
  g.restore();
  const face = g.createLinearGradient(0, b.y, 0, b.y + b.h);
  face.addColorStop(0, '#fffdf6');
  face.addColorStop(1, '#f6e5c2');
  g.fillStyle = face;
  rr(g, b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 8, 19);
  g.fill();
  g.strokeStyle = edge;
  g.lineWidth = 3;
  g.stroke();
}

/** The Turn tool's picture, about (0, 0): a round arrow going clockwise round a piece of track. */
function turnArrow(g: G) {
  g.save();
  g.rotate(-0.5);
  g.fillStyle = C.wood;
  rr(g, -15, -7.5, 30, 15, 3);
  g.fill();
  g.strokeStyle = C.edge;
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = C.rail;
  g.lineWidth = 2.5;
  line(g, -12, -3, 12, -3);
  line(g, -12, 3, 12, 3);
  g.restore();
  const a0 = Math.PI * 0.8, a1 = Math.PI * 2.12, r = 24;
  g.strokeStyle = g.fillStyle = C.orange;
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 7.5;
  g.beginPath();
  g.arc(0, 0, r, a0, a1);
  g.stroke();
  g.translate(Math.cos(a1) * r, Math.sin(a1) * r);
  g.rotate(a1 + Math.PI / 2);
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(12, 0);
  g.lineTo(-4, -11);
  g.lineTo(-4, 11);
  g.closePath();
  g.fill();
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
  cards: (g) => {
    // A small stack of picture cards, fanned; the top one shows a loop of track.
    g.lineWidth = 2.5;
    g.strokeStyle = C.edge;
    for (const [a, colour] of [[-0.32, '#7ed6a7'], [-0.06, C.gold], [0.2, '#fffdf6']] as const) {
      g.save();
      g.translate(a * 24, 2 + Math.abs(a) * 8);
      g.rotate(a);
      g.fillStyle = colour;
      rr(g, -15, -20, 30, 39, 5);
      g.fill();
      g.stroke();
      if (a > 0) {
        g.strokeStyle = C.tie;
        g.lineWidth = 4.5;
        rr(g, -8, -11, 16, 21, 7);
        g.stroke();
      }
      g.restore();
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
    // An arrow curling back.
    g.strokeStyle = g.fillStyle = C.orange;
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(3, 6, 17, Math.PI * 0.45, -Math.PI * 0.95, true);
    g.stroke();
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-14, 16);
    g.lineTo(-26, -2);
    g.lineTo(-3, -1);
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

/**
 * One bar button: its tile, its picture, and its word under it when words are on. The picture is 56 px
 * high with its word, 64 without. With `text` off the word's room is left empty: the game writes the word
 * itself, as real text over the picture.
 */
export function drawBarButton(g: G, id: BarButton, box: Box, words: boolean, running = false, text = true) {
  framed(g, box, (b) => {
    tile(g, b, id === 'go' ? (running ? C.redDark : C.greenDark) : C.edge);
    if (id === 'go') {
      g.fillStyle = running ? 'rgba(224,71,63,.12)' : 'rgba(63,174,90,.16)';
      rr(g, b.x + 3, b.y + 3, b.w - 6, b.h - 11, 17);
      g.fill();
    }
    g.save();
    const k = (words ? 56 : 64) / 52;
    g.translate(b.x + b.w / 2, b.y + (words ? 32 : 40));
    g.scale(k, k);
    icons[id](g, running);
    g.restore();
    if (!words || !text) return;
    // 15 px, not the size table's 16: at 16 "Say again" and "New table" reach the edges of an 88 px button.
    let px = 15;
    g.font = `700 ${px}px ${LOOK_FONT}`;
    while (px > 11 && g.measureText(barWords[id]).width > b.w - 8) g.font = `700 ${--px}px ${LOOK_FONT}`;
    g.fillStyle = C.ink;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(barWords[id], b.x + b.w / 2, b.y + 76);
  });
}

/** The bar, with GO's ring when a train could run and the Cards button's dot before the tray is opened. */
export function drawBar(g: G, L: LookLayout, t: LookTable) {
  for (const { id, box } of L.buttons) {
    drawBarButton(g, id, box, t.words, t.running);
    framed(g, box, (b) => {
      if (id === 'go' && t.ring) {
        g.globalAlpha = 0.4;
        rr(g, b.x - 9, b.y - 9, b.w + 18, b.h + 14, 28);
        g.strokeStyle = '#ffe45c';
        g.lineWidth = 3;
        g.stroke();
        g.globalAlpha = 1;
        ring(g, () => rr(g, b.x - 3, b.y - 3, b.w + 6, b.h + 2, 23), 4);
      }
      if (id === 'cards' && t.dot) {
        g.fillStyle = C.red;
        disc(g, b.x + b.w - 13, b.y + 13, 9);
        g.fill();
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.stroke();
      }
    });
  }
}

/** A tool's picture about (0, 0), about 64 px across: the Turn tool's round arrow, or the Rubber. */
function toolPicture(g: G, id: 'turn' | 'rubber') {
  if (id === 'turn') return turnArrow(g);
  // A pink rubber in a paper sleeve.
  g.translate(0, 4);
  g.rotate(-0.5);
  g.save();
  soft(g, 64, 1.2);
  block(g, -26, -12, 52, 26, 0, 16, '#f7a3b0', '#d77788', 6);
  g.restore();
  g.fillStyle = '#5b8fd0';
  g.fillRect(-5, -20, 31, 26);
  g.fillStyle = '#3f6fae';
  g.fillRect(-5, 6, 31, 8);
}

/** A rack item's picture: a piece, small, on a patch of the mat; a tool, on the plain tile. */
function drawItem(g: G, id: RackItem, b: Box) {
  const s = 64, c: Cell = { x: b.x + (b.w - s) / 2, y: b.y + (b.h - 5 - s) / 2, s };
  const mx = c.x + s / 2, my = c.y + s / 2;
  g.save();
  if (id === 'turn' || id === 'rubber') {
    g.translate(mx, my);
    toolPicture(g, id);
    g.restore();
    return;
  }
  rr(g, c.x - 4, c.y - 4, s + 8, s + 8, 13);
  g.fillStyle = C.felt;
  g.fill();
  g.clip();
  if (id === 'bridge') {
    g.fillStyle = C.river;
    g.fillRect(mx - s * 0.3, c.y - 4, s * 0.6, s + 8);
  }
  const p: LookPiece =
    id === 'cottage' ? { kind: id, ends: [] }
    : id === 'switch' ? { kind: id, ends: ['w', 'e', 'n'], to: 0 }
    : id === 'curve' ? { kind: 'track', ends: ['w', 's'] }
    : { kind: id === 'straight' ? 'track' : id, ends: ['w', 'e'] };
  paintUnder(g, c, p, 'grass');
  const runs = runsOf(c, p, () => id !== 'tunnel' && id !== 'bridge');
  paintTrack(g, runs, s);
  for (const r of runs) {
    for (const end of [0, 1] as const) {
      if (!(end ? r.looseB : r.looseA)) continue;
      const [x, y, a] = pointAt(r.seg, end ? r.t1 : r.t0, 0);
      paintPeg(g, x, y, end ? a : a + Math.PI, s, true);
    }
  }
  paintBehind(g, c, p);
  paintFront(g, c, p, id === 'tunnel', p.ends);
  g.restore();
}

/**
 * The rack: a tray on the hand side, two columns of four. The item in her hand has a ring; nothing grows.
 * In a lesson the right piece glows.
 */
export function drawRack(g: G, L: LookLayout, t: LookTable) {
  const r = L.rack;
  g.fillStyle = C.tray;
  rr(g, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 22);
  g.fill();
  g.strokeStyle = 'rgba(70,35,10,.45)';
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = 'rgba(255,225,180,.35)';
  rr(g, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 20);
  g.stroke();
  for (const { id, box } of L.items) drawRackItem(g, id, box, id === t.held, id === t.glowItem);
}

/** One rack item: its tile and its picture, with a ring when it is in her hand and a glow when a lesson asks for it. */
export function drawRackItem(g: G, id: RackItem, box: Box, held = false, asked = false) {
  framed(g, box, (b) => {
    const edge = () => rr(g, b.x + 1, b.y + 1, b.w - 2, b.h - 7, 20);
    if (asked) {
      g.save();
      g.shadowColor = '#fff3a0';
      // No wider than the canvas reaches past the item (BLEED, studioBar.ts), or its edge would show square.
      g.shadowBlur = 11;
      g.fillStyle = '#fff3a0';
      edge();
      g.fill();
      g.fill();
      g.restore();
    }
    tile(g, b);
    drawItem(g, id, b);
    if (held || asked) ring(g, edge, 4, held ? '#ffd447' : '#fff3a0');
  });
}

/** The caption strip: the words being said. Text only; it is never pressed. */
export function drawCaption(g: G, L: LookLayout, text: string) {
  const b = L.caption;
  g.save();
  soft(g, 130, 0.6);
  g.fillStyle = 'rgba(255,246,227,.94)';
  rr(g, b.x, b.y, b.w, b.h, 16);
  g.fill();
  g.restore();
  let px = 22;
  g.font = `700 ${px}px ${LOOK_FONT}`;
  while (px > 11 && g.measureText(text).width > b.w - 28) g.font = `700 ${--px}px ${LOOK_FONT}`;
  g.fillStyle = C.ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, b.x + b.w / 2, b.y + b.h / 2 + 1);
}

/** The whole screen: the wooden table top, the mat, the rack, the bar and the caption. */
export function drawLook(g: G, t: LookTable, width: number, height: number): LookLayout {
  const L = lookLayout(width, height, t);
  drawTableTop(g, width, height);
  drawTable(g, L, t);
  drawRack(g, L, t);
  drawBar(g, L, t);
  if (t.caption) drawCaption(g, L, t.caption);
  return L;
}
