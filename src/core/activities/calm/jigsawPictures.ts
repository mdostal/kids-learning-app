/**
 * The jigsaw's own pictures (CA-10): finished sticker scenes. Each is one of
 * the sticker scene's backdrops with sixteen different stickers on it, one in
 * every cell of the hardest puzzle (4 x 4), so no two pieces of any puzzle
 * look the same. (An empty scene made a puzzle of nine plain sky squares.)
 *
 * Plain TypeScript, no Phaser. Coordinates are stage design pixels.
 */

import type { StickerArt } from '../../worlds';
import { STAGE, type Backdrop } from '../maker/levels';
import type { Piece } from '../maker/board';

/** The square of the stage a puzzle shows (the stage is wider than tall). */
export const PUZZLE_CROP = {
  left: (STAGE.left + STAGE.right) / 2 - (STAGE.bottom - STAGE.top) / 2,
  top: STAGE.top,
  size: STAGE.bottom - STAGE.top,
} as const;

/** Stickers per side: the hardest puzzle's grid. */
export const PUZZLE_SIDE = 4;

export interface PuzzlePicture {
  id: string;
  backdrop: Backdrop;
  /** Sixteen stickers, row by row from the top left: sky things first, ground things last. */
  stickers: readonly StickerArt[];
}

export const PUZZLE_PICTURES: readonly PuzzlePicture[] = [
  {
    id: 'beach-day',
    backdrop: 'beach',
    stickers: ['kite', 'bird', 'rainbow', 'breath-cloud', 'ten-boat', 'buoy', 'hungry-fish', 'seal', 'crab', 'bucket', 'shell', 'turtle', 'fish-net', 'treasure-chest', 'stepping-stones', 'pier'],
  },
  {
    id: 'woods-walk',
    backdrop: 'woods',
    stickers: ['sun-shape', 'bee', 'kite', 'bird', 'ladybug', 'caterpillar', 'firefly-jar', 'frog-log', 'flower', 'bush', 'leaf-basket', 'snail', 'seed-pot', 'magnifier', 'frog', 'letter-leaf'],
  },
  {
    id: 'snow-play',
    backdrop: 'snow',
    stickers: ['star', 'breath-cloud', 'bird', 'kite', 'fir-tree', 'snowman', 'sled', 'snow-friend', 'train', 'robot', 'drum', 'crown', 'big-block', 'letter-block', 'puzzle-piece', 'two-hearts'],
  },
  {
    id: 'space-party',
    backdrop: 'space',
    stickers: ['star', 'sun-shape', 'rainbow', 'kite', 'robot', 'crown', 'two-hearts', 'bubble-wand', 'train', 'drum', 'xylophone', 'bead-string', 'big-block', 'letter-block', 'cards', 'puzzle-piece'],
  },
];

/** How far a sticker sits off its cell's middle, and how it leans: a small fixed scatter, so the scene does not look ruled. */
const NUDGE = [
  { dx: -8, dy: 6, angle: -6 },
  { dx: 7, dy: -7, angle: 5 },
  { dx: -5, dy: -8, angle: 8 },
  { dx: 8, dy: 5, angle: -4 },
  { dx: 6, dy: 8, angle: 3 },
] as const;
const STICKER_SCALE = 1.05;

/** The picture's stickers as pieces on the stage, each inside its own cell of the 4 x 4 puzzle. */
export function puzzlePieces(p: PuzzlePicture): Piece[] {
  const cell = PUZZLE_CROP.size / PUZZLE_SIDE;
  return p.stickers.map((art, i) => {
    const n = NUDGE[(i * 2 + Math.floor(i / PUZZLE_SIDE)) % NUDGE.length];
    return {
      uid: i + 1,
      kind: `sticker-${art}`,
      x: Math.round(PUZZLE_CROP.left + ((i % PUZZLE_SIDE) + 0.5) * cell + n.dx),
      y: Math.round(PUZZLE_CROP.top + (Math.floor(i / PUZZLE_SIDE) + 0.5) * cell + n.dy),
      scale: STICKER_SCALE,
      angle: n.angle,
    };
  });
}
