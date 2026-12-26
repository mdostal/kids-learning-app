/*
 * Small things both the rules seat (adapter.ts) and the dialog seat (dialog.ts) need from the
 * train's rules (src/core/lantern/train.ts).
 */
import { isTrack, joined, parseTrain, TrainTable, type Board, type Piece, type Tile, type TrainSave } from '../../../src/core/lantern/train';
import type { Square } from '../core/types';

/** What each rack item is for, in the core's words (tools/table/core/types.ts Thing.tags). */
export function rackTags(tool: string): string[] {
  if (tool === 'rubber') return ['eraser'];
  if (tool === 'straight') return ['line', 'track'];
  return isTrack(tool as Piece) ? ['track'] : [];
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

/** The free table as it comes back after it is saved and loaded again. */
export const keptSquares = (game: TrainTable): Square[] => keptFrom(game.save());

/** A table from a state read off the screen, for the rules' own questions (is this joined?). */
export function boardOf(squares: readonly Square[], cols: number): Board {
  return {
    cols,
    rows: squares.length / cols,
    ground: squares.map(() => 'grass'),
    tiles: squares.map((q) => (q.kind ? ({ kind: q.kind, rot: q.rot, to: q.to } as Tile) : null)),
  };
}
