/**
 * The scenes of the look stills (tools/look/README.md). Each is a table state handed to the renderer:
 * the ground is the game's own free table, the pieces are listed here by the squares a line runs through.
 *
 *   index.html?scene=a-loop&w=1180&h=820
 */
import { emptyTable, FREE_COLS, FREE_ROWS, type Dir, type Ground } from '../../src/core/lantern/train';
import { drawEngine, drawLook, drawWagon, lookLayout, type LookKind, type LookPiece, type LookTable } from './trainLook';

type Sq = readonly [col: number, row: number];
const at = ([col, row]: Sq) => row * FREE_COLS + col;
const toward = (a: Sq, b: Sq): Dir => (b[0] > a[0] ? 'e' : b[0] < a[0] ? 'w' : b[1] > a[1] ? 's' : 'n');
const SHED: Sq = [1, 1];
/** How far along the shed's stub the engine stands at home: its cab in the doorway, its boiler out. */
const HOME = 0.32;
/** Plum's colour (src/core/lantern/cast.ts). */
const PLUM = '#B388EB';

function table(ground: readonly Ground[] = emptyTable().ground): LookTable & { pieces: (LookPiece | null)[] } {
  const pieces: (LookPiece | null)[] = Array.from({ length: FREE_COLS * FREE_ROWS }, () => null);
  pieces[at(SHED)] = { kind: 'shed', ends: ['e'] };
  return { cols: FREE_COLS, rows: FREE_ROWS, ground, pieces, held: 'track', hand: 'right', words: true };
}

/**
 * Lay joined track through the squares in order. Each piece ends towards the square before and the square
 * after it; `first` and `last` say where the two end pieces point. As in the design, track on a river
 * square is a bridge and track on a hill square is a tunnel.
 */
function lay(t: { ground: readonly Ground[]; pieces: (LookPiece | null)[] }, squares: Sq[], o: { first?: Dir; last?: Dir; loop?: boolean } = {}) {
  squares.forEach((sq, i) => {
    const before = squares[i - 1] ?? (o.loop ? squares[squares.length - 1] : undefined);
    const after = squares[i + 1] ?? (o.loop ? squares[0] : undefined);
    const b = after ? toward(sq, after) : (o.last ?? toward(before!, sq));
    const a = before ? toward(sq, before) : (o.first ?? toward(after!, sq));
    const ground = t.ground[at(sq)];
    const kind: LookKind = ground === 'river' ? 'bridge' : ground === 'hill' ? 'tunnel' : 'track';
    t.pieces[at(sq)] = { kind, ends: [a, b] };
  });
}

const row = (r: number, from: number, to: number): Sq[] =>
  Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => [from + Math.sign(to - from) * i, r] as const);

const scenes: Record<string, () => LookTable> = {
  /** A first visit: only the shed, with the engine at home and Track held. */
  empty: () => ({ ...table(), train: { route: [at(SHED)], at: HOME } }),

  /**
   * What a three-year-old makes: nearly every square tapped, and the track has joined itself. One long
   * line runs from the shed round the top two rows and down the left side; a second snakes through rows
   * three and four into the hill; a short one lies alone. The train is on the longest, and the end it
   * will reach glows.
   */
  'her-railway': () => {
    const t = table();
    const long: Sq[] = [...row(1, 2, 7), ...row(0, 7, 0), [0, 1], [0, 2], [1, 2], [2, 2], [3, 2]];
    lay(t, long, { first: 'w' });
    lay(t, [...row(2, 5, 7), ...row(3, 7, 0), [0, 4]], { first: 'w', last: 's' });
    lay(t, row(4, 4, 6));
    t.pieces[at([2, 4])] = { kind: 'cottage', ends: [] };
    return { ...t, train: { route: [at(SHED), ...long.map(at)], at: 11.77 }, glow: { at: at([3, 2]), side: 'e' } };
  },

  /**
   * A neat loop: over the river twice, through a tunnel, past a bell and a cottage stop, joined to the
   * shed by a switch. The train is half-way round a corner with a friend in the wagon.
   */
  'a-loop': () => {
    const t = table();
    const loop: Sq[] = [[2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [5, 3], [4, 3], [3, 3], [2, 3], [2, 2]];
    lay(t, loop, { loop: true });
    // The switch: its trunk runs on round the loop, straight on leads to the shed, the branch goes down.
    t.pieces[at([2, 1])] = { kind: 'switch', ends: ['e', 'w', 's'], to: 1 };
    t.pieces[at([4, 1])] = { kind: 'cottage', ends: ['w', 'e'] };
    t.pieces[at([4, 3])] = { kind: 'tunnel', ends: ['e', 'w'] };
    t.pieces[at([2, 2])] = { kind: 'chime', ends: ['s', 'n'] };
    return { ...t, train: { route: loop.slice(0, 7).map(at), at: 4.4, friend: PLUM }, running: true };
  },

  /** The same loop with the rail drawn the other way: a plain plank with two grooves, as the real toy is. */
  'a-loop-grooves': () => ({ ...scenes['a-loop'](), rails: 'grooves' }),

  /** One piece with its turn mark: turned, it would join the corner above it and the line below. */
  turning: () => {
    const t = table();
    lay(t, [[2, 1], [3, 1], [4, 1], [5, 1]], { first: 'w', last: 's' });
    t.pieces[at([5, 2])] = { kind: 'track', ends: ['w', 'e'] };
    lay(t, [[5, 3], [4, 3], [3, 3]], { first: 'n' });
    return { ...t, train: { route: [at(SHED)], at: HOME }, turn: at([5, 2]) };
  },

  /** The same railway for a left-handed child: the rack and GO are on the left. */
  'left-hand': () => ({ ...scenes['her-railway'](), hand: 'left' }),

  /** Every piece at every turn, for checking the renderer. Not a table a child could make. */
  pieces: () => {
    const ground: Ground[] = Array.from({ length: FREE_COLS * FREE_ROWS }, () => 'grass');
    const t = table(ground);
    t.pieces[at(SHED)] = null;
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
    ground[at([0, 2])] = ground[at([1, 2])] = 'river';
    put(0, 2, 'bridge', ['w', 'e']);
    put(1, 2, 'bridge', ['n', 's']);
    put(2, 2, 'tunnel', ['w', 'e']);
    put(3, 2, 'tunnel', ['n', 's']);
    put(4, 2, 'cottage', []);
    put(5, 2, 'cottage', ['w', 'e']);
    put(6, 2, 'cottage', ['n', 's']);
    ground[at([7, 2])] = 'hill';
    (['e', 'w', 's', 'n'] as const).forEach((d, i) => put(i, 3, 'shed', [d]));
    put(4, 3, 'track', ['w', 'e']);
    put(5, 3, 'track', ['w', 'e']);
    put(6, 3, 'track', ['w', 'e']);
    put(7, 3, 'track', ['w', 'e']);
    return { ...t, glow: { at: at([4, 3]), side: 'w' }, train: { route: [at([4, 3]), at([5, 3]), at([6, 3]), at([7, 3])], at: 2.3, friend: PLUM } };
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
    for (let i = 0; i < 8; i++) {
      const x = L.grid.x + s * (i + 0.5), a = (i * Math.PI) / 4;
      if (i % 2) drawWagon(g, x, y, a, s, i === 3 ? PLUM : undefined);
      else drawEngine(g, x, y, a, s);
    }
  }
  // For the stills tool: the sizes that were drawn, so it can check them against the design's table.
  const sizes = lookLayout(width, height, scene.hand);
  document.body.dataset.square = String(sizes.square);
  document.body.dataset.smallest = String(Math.min(...sizes.buttons.map((b) => Math.min(b.box.w, b.box.h)), ...sizes.items.map((b) => Math.min(b.box.w, b.box.h))));
  document.body.dataset.done = name;
}

export const sceneNames = Object.keys(scenes);
show();
