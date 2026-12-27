/**
 * What a screen reader says for each thing on the train table (train table redo, story tt-05; design
 * discussion 3.7): a square is named by its place and by what is there, a rack item and a bar button
 * by one or two plain words. Nothing here draws; the names are never shown to the child.
 */
import { edges, type Board, type Dir, type Kind } from '../../core/lantern/train';
import type { BarButton, RackItem } from './look';

/** The rack's items. */
export const RACK_NAMES: Record<RackItem, string> = {
  track: 'Track', switch: 'Switch', bridge: 'Bridge', tunnel: 'Tunnel', chime: 'Chime', cottage: 'Cottage',
  turn: 'Turn', rubber: 'Rubber', straight: 'Straight', curve: 'Curve',
};

/** The bar's buttons: the same words that show under their pictures. */
export const BAR_NAMES: Record<BarButton, string> = {
  back: 'Back', say: 'Say again', cards: 'Cards', friends: 'Friends', whistle: 'Whistle', undo: 'Undo', new: 'New table', go: 'GO',
};

const SIDES: Record<Dir, string> = { n: 'top', e: 'right', s: 'bottom', w: 'left' };
const KINDS: Record<Kind, string> = {
  straight: 'track', curve: 'track', bridge: 'bridge', tunnel: 'tunnel', chime: 'chime', switch: 'switch', cottage: 'cottage',
  bakery: 'the Bakery', cabin: 'the Reading Cabin', shore: 'Shell Shore', buffer: 'the end of the line',
};

/** The way a piece lies, in words: "left to right", "a bend from top to right". */
function lie(ends: readonly Dir[]): string {
  const [a, b] = ends;
  if ((a === 'w' && b === 'e') || (a === 'e' && b === 'w')) return 'left to right';
  if ((a === 'n' && b === 's') || (a === 's' && b === 'n')) return 'up and down';
  // A bend is named in the order top, right, bottom, left, so the same bend always has the same name.
  const [first, second] = (['n', 'e', 's', 'w'] as const).filter((d) => d === a || d === b);
  return `a bend from ${SIDES[first]} to ${SIDES[second]}`;
}

/** What lies on a square, in words: "track, left to right"; "switch, from left, set to top"; "empty". */
export function pieceName(board: Board, at: number): string {
  const tile = board.tiles[at];
  if (!tile) return board.ground[at] === 'grass' ? 'empty' : 'empty, ' + board.ground[at];
  const ends = edges(tile);
  if (tile.kind === 'switch') return `switch, from ${SIDES[ends[0]]}, set to ${SIDES[ends[1 + (tile.to ?? 0)]]}`;
  if (ends.length === 2) return `${KINDS[tile.kind]}, ${lie(ends)}`;
  return KINDS[tile.kind];
}

/**
 * A square's name: its row and column, then what is there. `engine`: the engine stands on it
 * (`on-mark`: on its bare home mark). `gap`: a lesson asks for a piece here.
 */
export function squareName(board: Board, at: number, opts: { engine?: boolean; gap?: boolean } = {}): string {
  const place = `row ${Math.floor(at / board.cols) + 1}, column ${(at % board.cols) + 1}`;
  if (opts.engine) return `${place}: the engine` + (board.tiles[at] ? `, on ${pieceName(board, at)}` : ', on its home mark');
  return `${place}: ${pieceName(board, at)}` + (opts.gap ? ', the gap to fill' : '');
}
