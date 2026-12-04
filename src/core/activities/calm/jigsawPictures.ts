/**
 * The jigsaw's own pictures (CA-10): three finished scenes. Each has a
 * background drawn for the puzzle (src/scenes/activities/calm/puzzleScenes.ts)
 * with sixteen different stickers on it, one in every cell of the hardest
 * puzzle (4 x 4), so no two pieces of any puzzle look the same. (An empty
 * scene made a puzzle of nine plain sky squares.) Things stand where they
 * belong: air things in the sky, boats on the sea, toys on the shelves.
 *
 * Plain TypeScript, no Phaser. Coordinates are stage design pixels.
 */

import type { StickerArt } from '../../worlds';
import { STAGE } from '../maker/levels';
import type { Piece } from '../maker/board';

/** The square of the stage a puzzle shows (the stage is wider than tall). */
export const PUZZLE_CROP = {
  left: (STAGE.left + STAGE.right) / 2 - (STAGE.bottom - STAGE.top) / 2,
  top: STAGE.top,
  size: STAGE.bottom - STAGE.top,
} as const;

/** Stickers per side: the hardest puzzle's grid. */
export const PUZZLE_SIDE = 4;

export const PUZZLE_SCENES = ['beach', 'woods', 'playroom'] as const;
export type PuzzleScene = (typeof PUZZLE_SCENES)[number];

export interface PuzzlePicture {
  id: string;
  scene: PuzzleScene;
  /** Sixteen stickers, row by row from the top left. */
  stickers: readonly StickerArt[];
}

export const PUZZLE_PICTURES: readonly PuzzlePicture[] = [
  {
    id: 'beach-day',
    scene: 'beach',
    // The sky, the sea, then two rows of sand.
    stickers: ['kite', 'bird', 'rainbow', 'breath-cloud', 'ten-boat', 'buoy', 'seal', 'pier', 'turtle', 'crab', 'bucket', 'shell', 'fish-net', 'treasure-chest', 'stepping-stones', 'magnifier'],
  },
  {
    id: 'woods-walk',
    scene: 'woods',
    // The sky, trees on the far hills, then two rows of meadow (the frogs by the pond).
    stickers: ['sun-shape', 'bee', 'bird', 'kite', 'tree', 'fir-tree', 'season-tree', 'bush', 'flower', 'ladybug', 'caterpillar', 'snail', 'leaf-basket', 'seed-pot', 'firefly-jar', 'frog-log'],
  },
  {
    id: 'play-room',
    scene: 'playroom',
    // Two shelves, then two rows of floor.
    stickers: ['robot', 'crown', 'drum', 'xylophone', 'crayon-box', 'paintbrush', 'cards', 'bead-string', 'train', 'big-block', 'letter-block', 'puzzle-piece', 'quilt', 'bubble-wand', 'pencil', 'two-hearts'],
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
