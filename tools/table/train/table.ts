/*
 * Small things both the rules seat (adapter.ts) and the dialog seat (dialog.ts) need from the
 * train's rules (src/core/lantern/train.ts).
 */
import { edges, isTrack, joined, neighbour, parseTrain, TrainTable, type Board, type Piece, type Tile, type TrainSave } from '../../../src/core/lantern/train';
import type { Square } from '../core/types';

/** What each rack item is for, in the core's words (tools/table/core/types.ts Thing.tags). `tool` is the item's own id: track, bridge, rubber. */
export function rackTags(tool: string): string[] {
  if (tool === 'rubber') return ['eraser'];
  // The piece a line is laid with: Track in free play, the straight piece in a lesson.
  if (tool === 'track' || tool === 'straight') return ['line', 'path'];
  return tool !== 'turn' && tool !== 'cottage' && (tool === 'curve' || isTrack(tool as Piece)) ? ['path'] : [];
}

export const squareOf = (tile: Tile | null | undefined): Square => ({ kind: tile?.kind ?? '', rot: tile?.rot ?? 0, to: tile?.kind === 'switch' ? tile.to ?? 0 : undefined, marks: [] });

/** How many joins lie between the squares of a row. */
export function joinsAlong(board: Board, row: number): number {
  let n = 0;
  for (let col = 0; col < board.cols - 1; col++) if (joined(board, row * board.cols + col, 'e')) n++;
  return n;
}

/** The free table a save gives when it is loaded again (the save goes through text, as on the device). */
export function keptFrom(save: TrainSave | undefined): Square[] {
  const again = new TrainTable(parseTrain(save === undefined ? undefined : JSON.parse(JSON.stringify(save))));
  if (!again.free) again.toggle();
  return again.board.tiles.map(squareOf);
}

/** A table from a state read off the screen, for the rules' own questions (is this joined?). */
export function boardOf(squares: readonly Square[], cols: number): Board {
  return {
    cols,
    rows: squares.length / cols,
    ground: squares.map(() => 'grass'),
    tiles: squares.map((q) => (q.kind ? ({ kind: q.kind, rot: q.rot, to: q.to } as Tile) : null)),
  };
}

/** How many of a piece's ends meet another piece's end (0 for an empty square). */
export const joinsOf = (board: Board, at: number): number => (board.tiles[at] ? edges(board.tiles[at]!).filter((d) => joined(board, at, d)).length : 0);

/** True when these squares all hold a piece and are one joined track together (other squares may be joined on too). */
export function oneTrack(board: Board, squares: readonly number[]): boolean {
  if (!squares.length || squares.some((at) => !board.tiles[at])) return false;
  const seen = new Set([squares[0]]);
  const todo = [squares[0]];
  while (todo.length) {
    const at = todo.pop()!;
    for (const d of edges(board.tiles[at]!)) {
      const next = neighbour(board, at, d);
      if (next !== undefined && joined(board, at, d) && !seen.has(next)) {
        seen.add(next);
        todo.push(next);
      }
    }
  }
  return squares.every((at) => seen.has(at));
}
