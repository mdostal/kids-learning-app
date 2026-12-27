/**
 * The scenes of the look stills (tools/look/README.md). Each is a table state handed to the renderer.
 * Free play's ground is the game's own free table; the two lessons are the game's own lesson boards.
 *
 *   index.html?scene=a-loop&w=1180&h=820
 */
import { edges, emptyTable, FREE_COLS, LEVELS, type Dir, type Ground } from '../../src/core/lantern/train';
import { drawEngine, drawLook, drawWagon, type LookKind, type LookPiece, type LookTable, type RackItem } from '../../src/ui/train/look';

type Sq = readonly [col: number, row: number];
const at = ([col, row]: Sq) => row * FREE_COLS + col;
const toward = (a: Sq, b: Sq): Dir => (b[0] > a[0] ? 'e' : b[0] < a[0] ? 'w' : b[1] > a[1] ? 's' : 'n');
/** The home mark: column 1, row 3 of the free table. */
const HOME: Sq = [0, 2];
/** Plum's and Ember's colours (src/core/lantern/cast.ts). */
const PLUM = '#B388EB', EMBER = '#E86A24';

type Scene = LookTable & { pieces: (LookPiece | null)[] };

function table(ground: readonly Ground[] = emptyTable().ground): Scene {
  const pieces: (LookPiece | null)[] = ground.map(() => null);
  return { cols: FREE_COLS, rows: ground.length / FREE_COLS, ground, pieces, home: at(HOME), held: 'track', hand: 'right', words: true };
}

/**
 * Lay joined track through the squares in order. Each piece ends towards the square before and the square
 * after it; `first` and `last` say where the two end pieces point. Every piece is plain track: the ground
 * refuses nothing, and the renderer draws the plank deck on the river and the stone arch in the hill.
 */
function lay(t: Scene, squares: Sq[], o: { first?: Dir; last?: Dir; loop?: boolean } = {}) {
  squares.forEach((sq, i) => {
    const before = squares[i - 1] ?? (o.loop ? squares[squares.length - 1] : undefined);
    const after = squares[i + 1] ?? (o.loop ? squares[0] : undefined);
    const b = after ? toward(sq, after) : (o.last ?? toward(before!, sq));
    const a = before ? toward(sq, before) : (o.first ?? toward(after!, sq));
    t.pieces[at(sq)] = { kind: 'track', ends: [a, b] };
  });
}

const row = (r: number, from: number, to: number): Sq[] =>
  Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => [from + Math.sign(to - from) * i, r] as const);

/** The line a small child builds: along the top, down the right side and back, over the river twice. */
const LINE: Sq[] = [...row(1, 1, 6), [6, 2], ...row(3, 6, 2)];

/** A lesson of the game with its first `done` steps finished: the gap of the next step glows. */
function lesson(level: 0 | 1, done: number, rack: RackItem[], caption: string): LookTable {
  const L = LEVELS[level];
  const n = L.cols * L.rows;
  const tiles = { ...L.tiles };
  for (const step of L.steps.slice(0, done)) {
    for (const gap of step.gaps) tiles[gap.at] = { kind: gap.kind, rot: 0 };
    if (step.flip) tiles[step.flip.at] = { ...tiles[step.flip.at], to: step.flip.to };
  }
  const pieces: (LookPiece | null)[] = Array.from({ length: n }, (_, i) => {
    const tile = tiles[i];
    if (!tile) return null;
    const kind: LookKind = tile.kind === 'straight' || tile.kind === 'curve' ? 'track' : tile.kind;
    return { kind, ends: edges(tile), to: tile.to };
  });
  // A piece the child laid is turned to join its neighbours, as the game turns it.
  const col = (i: number) => i % L.cols;
  const joins = (i: number, d: Dir) => {
    const j = i + (d === 'e' ? 1 : d === 'w' ? -1 : d === 's' ? L.cols : -L.cols);
    if (j < 0 || j >= n || (d === 'e' && col(j) === 0) || (d === 'w' && col(i) === 0)) return false;
    return !!pieces[j]?.ends.includes(d === 'e' ? 'w' : d === 'w' ? 'e' : d === 's' ? 'n' : 's');
  };
  for (const step of L.steps.slice(0, done)) {
    for (const gap of step.gaps) {
      const ends = (['n', 'e', 's', 'w'] as const).filter((d) => joins(gap.at, d));
      if (ends.length === 2) pieces[gap.at] = { ...pieces[gap.at]!, ends };
    }
  }
  const next = L.steps[done];
  return {
    cols: L.cols, rows: L.rows, pieces, hand: 'right', words: true, lesson: rack, caption,
    ground: Array.from({ length: n }, (_, i) => L.ground[i] ?? 'grass'),
    glow: next ? { at: next.gaps[0]?.at ?? next.flip!.at } : undefined,
    glowItem: next?.gaps[0]?.kind,
  };
}

const scenes: Record<string, () => LookTable> = {
  /** A first visit: the empty mat, the engine on its home mark, Track in her hand, the free-play line said. */
  empty: () => ({
    ...table(), train: { route: [at(HOME)], at: 0.5 }, dot: true,
    caption: 'Build your own railway! Lay some track, then press Go.',
  }),

  /**
   * Her railway: a line she built, with a cottage and one piece lying alone. The engine has come to stand
   * on the end away from her finger, and GO shows its ring.
   */
  'her-railway': () => {
    const t = table();
    lay(t, LINE, { first: 'w', last: 'w' });
    t.pieces[at([4, 2])] = { kind: 'cottage', ends: [] };
    t.pieces[at([7, 4])] = { kind: 'track', ends: ['w', 'e'] };
    return { ...t, train: { route: LINE.map(at), at: 1.25, friends: [PLUM] }, ring: true };
  },

  /**
   * A loop that crosses the river on a bridge piece at the top and on the plank deck at the bottom, and
   * turns under the hill through the stone arch. A cottage stop stands beside it; a tunnel piece and a
   * chime are on it. The train is running along the bottom with two friends in the wagon.
   */
  'a-loop': () => {
    const t = table();
    const loop: Sq[] = [...row(1, 1, 5), [5, 2], [5, 3], ...row(4, 5, 1), [1, 3], [1, 2]];
    lay(t, loop, { loop: true });
    t.pieces[at([3, 1])] = { kind: 'bridge', ends: ['w', 'e'] };
    t.pieces[at([4, 1])] = { kind: 'chime', ends: ['w', 'e'] };
    t.pieces[at([5, 2])] = { kind: 'tunnel', ends: ['n', 's'] };
    t.pieces[at([2, 0])] = { kind: 'cottage', ends: [] };
    const route: Sq[] = [[5, 3], ...row(4, 5, 1)];
    return { ...t, train: { route: route.map(at), at: 4.29, friends: [PLUM, EMBER] }, running: true };
  },

  /** The same loop with "Words on signs" off: each picture is 64 px. */
  'no-words': () => ({ ...scenes['a-loop'](), words: false }),

  /** The Turn tool in her hand, and the piece she pressed part of the way through its quarter turn. */
  turning: () => {
    const t = table();
    const top: Sq[] = row(1, 2, 5);
    lay(t, top, { first: 'w', last: 's' });
    t.pieces[at([5, 2])] = { kind: 'track', ends: ['n', 's'], spin: 0.62 };
    lay(t, [[5, 3], [4, 3], [3, 3]], { first: 'n' });
    return { ...t, train: { route: top.map(at), at: 1.25 }, held: 'turn' };
  },

  /** The Rubber in her hand: the piece under her finger has just popped off the line. */
  rubber: () => {
    const t = table();
    lay(t, LINE, { first: 'w', last: 'w' });
    t.pieces[at([4, 3])] = null;
    return { ...t, train: { route: LINE.map(at), at: 1.25 }, held: 'rubber', pop: at([4, 3]) };
  },

  /** Her railway for a left-handed child: the rack is on the left; the bar is the same. */
  'left-hand': () => ({ ...scenes['her-railway'](), hand: 'left' }),

  /**
   * Lesson 1 part of the way through: the straight and the curve are laid, the river gap and the bridge
   * in the rack glow. Its stops are its two cottages; the engine waits on the loop.
   */
  'lesson-1': () => ({
    ...lesson(0, 2, ['straight', 'curve', 'bridge', 'tunnel'], 'Oh! A river is in the way. Lay the bridge so the train goes over the water.'),
    train: { route: [0, 1, 2], at: 2.03 },
  }),

  /**
   * Lesson 2 at its last step: the bakery, the reading cabin and the shore are the three block-built
   * stops, the switch is set to turn left, and the corner gap and the curve in the rack glow.
   */
  'lesson-2': () => ({
    ...lesson(1, 2, ['straight', 'curve'], 'Now lay a curve so the track turns to Shell Shore.'),
    train: { route: [6, 7], at: 1.15 },
  }),

  /** Every piece at every turn, for checking the renderer. Not a table a child could make. */
  pieces: () => {
    const ground: Ground[] = emptyTable().ground.map(() => 'grass');
    const t = table(ground);
    const put = (col: number, r: number, kind: LookKind, ends: Dir[], to?: 0 | 1) => {
      t.pieces[at([col, r])] = { kind, ends, to };
    };
    const turns: Dir[][] = [['n', 'e'], ['e', 's'], ['s', 'w'], ['w', 'n']];
    put(0, 0, 'track', ['w', 'e']);
    put(1, 0, 'track', ['n', 's']);
    turns.forEach((ends, i) => put(2 + i, 0, 'track', ends));
    put(6, 0, 'chime', ['w', 'e']);
    put(7, 0, 'chime', ['n', 's']);
    const sw: Dir[][] = [['w', 'e', 'n'], ['n', 's', 'e'], ['e', 'w', 's'], ['s', 'n', 'w']];
    sw.forEach((ends, i) => {
      put(i, 1, 'switch', ends, 0);
      put(4 + i, 1, 'switch', ends, 1);
    });
    // Row 3: the bridge piece and the plank deck on the river, the tunnel piece, the stone arch in the hill.
    ground[at([0, 2])] = ground[at([1, 2])] = ground[at([2, 2])] = ground[at([3, 2])] = 'river';
    put(0, 2, 'bridge', ['w', 'e']);
    put(1, 2, 'bridge', ['n', 's']);
    put(2, 2, 'track', ['w', 'e']);
    put(3, 2, 'track', ['n', 'e']);
    put(4, 2, 'tunnel', ['w', 'e']);
    put(5, 2, 'tunnel', ['n', 's']);
    ground[at([6, 2])] = ground[at([7, 2])] = 'hill';
    put(6, 2, 'track', ['w', 'e']);
    put(7, 2, 'track', ['n', 's']);
    // Row 4: a cottage, the lessons' stops, the stop at the end of a line, and a train.
    put(0, 3, 'cottage', []);
    put(1, 3, 'bakery', ['e']);
    put(2, 3, 'cabin', ['w', 'e']);
    put(3, 3, 'shore', ['w']);
    put(4, 3, 'buffer', ['e']);
    put(5, 3, 'track', ['w', 'e']);
    put(6, 3, 'track', ['w', 'e']);
    put(7, 3, 'track', ['w', 'e']);
    return {
      ...t, home: at([0, 4]), glow: { at: at([7, 3]), side: 'e' },
      train: { route: [at([4, 3]), at([5, 3]), at([6, 3]), at([7, 3])], at: 2.2, friends: [PLUM, EMBER, '#7ed6a7', '#f4c04e'] },
    };
  },
};

function show() {
  const q = new URLSearchParams(location.search);
  const name = q.get('scene') ?? 'a-loop';
  const width = Number(q.get('w')) || 1180, height = Number(q.get('h')) || 820;
  const canvas = document.querySelector('canvas')!;
  const ratio = devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  const g = canvas.getContext('2d')!;
  g.scale(ratio, ratio);
  const scene = (scenes[name] ?? scenes['a-loop'])();
  const L = drawLook(g, scene, width, height);
  if (name === 'pieces') {
    // The engine and the wagon at eight headings, along the bottom row.
    const s = L.square, y = L.grid.y + s * 4.5;
    for (let i = 1; i < 8; i++) {
      const x = L.grid.x + s * (i + 0.5), a = (i * Math.PI) / 4;
      if (i % 2) drawWagon(g, x, y, a, s, i === 3 ? [PLUM] : i === 5 ? [PLUM, EMBER] : []);
      else drawEngine(g, x, y, a, s);
    }
  }
  // For the stills tool: what was drawn where, so it can check the sizes against the design's table.
  const pressed = [...L.buttons, ...L.items].map((b) => b.box);
  const low = (b: { y: number; h: number }) => height - (b.y + b.h);
  document.body.dataset.look = JSON.stringify({
    square: L.square,
    unit: L.unit,
    smallest: Math.min(...pressed.map((b) => Math.min(b.w, b.h))),
    bar: L.bar,
    rack: L.rack,
    table: L.grid,
    caption: L.caption,
    captionUnder: L.caption.y >= L.grid.y + L.grid.h,
    // The gap between the lowest thing a child can press and the window's bottom edge.
    bottom: Math.min(low(L.grid), ...pressed.map(low)),
    // Buttons side by side must not touch.
    overlap: pressed.some((a, i) => pressed.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)),
    inside: pressed.concat(L.grid).every((b) => b.x >= 12 && b.y >= 12 && b.x + b.w <= width - 12 && b.y + b.h <= height - 12),
  });
  document.body.dataset.done = name;
}

export const sceneNames = Object.keys(scenes);
show();
