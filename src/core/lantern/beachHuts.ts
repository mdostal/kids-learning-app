/**
 * What is painted at the huts of Word Beach (ow-18), traced from the sharp tiles of column 3: each hut with its roof and
 * its steps, and the deck chair. An outline is where a tap opens the hut's game (HOME_DOORS in homeMap.ts) and the ground
 * the guide keeps off (paintedGround.ts). The huts stand one behind the other: where two overlap, the one in front has it.
 */

interface Spot {
  readonly x: number;
  readonly y: number;
}

/** By the game it opens. Painting px. */
export const BEACH_HUTS = {
  // The purple hut.
  'first-sound': [{ x: 5203, y: 1352 }, { x: 5255, y: 1318 }, { x: 5265, y: 1227 }, { x: 5318, y: 1193 }, { x: 5428, y: 1177 }, { x: 5452, y: 1264 }, { x: 5430, y: 1372 }, { x: 5313, y: 1389 }, { x: 5259, y: 1398 }],
  // The green hut.
  'rhyme-time': [{ x: 5213, y: 1143 }, { x: 5268, y: 1102 }, { x: 5278, y: 1010 }, { x: 5325, y: 982 }, { x: 5440, y: 966 }, { x: 5465, y: 1052 }, { x: 5455, y: 1060 }, { x: 5442, y: 1156 }, { x: 5305, y: 1178 }, { x: 5280, y: 1181 }],
  // The hut with blue stripes.
  'picture-word': [{ x: 5126, y: 952 }, { x: 5198, y: 917 }, { x: 5208, y: 812 }, { x: 5245, y: 793 }, { x: 5384, y: 790 }, { x: 5391, y: 881 }, { x: 5376, y: 972 }, { x: 5323, y: 978 }, { x: 5276, y: 1006 }, { x: 5188, y: 1008 }],
  // The yellow hut.
  'blend-it': [{ x: 5034, y: 848 }, { x: 5092, y: 814 }, { x: 5107, y: 808 }, { x: 5116, y: 714 }, { x: 5159, y: 687 }, { x: 5276, y: 670 }, { x: 5295, y: 760 }, { x: 5284, y: 778 }, { x: 5284, y: 789 }, { x: 5242, y: 792 }, { x: 5207, y: 810 }, { x: 5207, y: 868 }, { x: 5147, y: 883 }, { x: 5092, y: 900 }],
  // The pink hut.
  'missing-letter': [{ x: 4937, y: 760 }, { x: 4972, y: 720 }, { x: 5007, y: 718 }, { x: 4998, y: 622 }, { x: 5055, y: 578 }, { x: 5159, y: 573 }, { x: 5187, y: 662 }, { x: 5157, y: 685 }, { x: 5111, y: 714 }, { x: 5109, y: 764 }, { x: 5055, y: 789 }, { x: 4992, y: 802 }],
  // The striped deck chair.
  'syllable-clap': [{ x: 4899, y: 1331 }, { x: 4959, y: 1280 }, { x: 5022, y: 1300 }, { x: 5113, y: 1310 }, { x: 5120, y: 1331 }, { x: 5097, y: 1343 }, { x: 5055, y: 1387 }, { x: 4980, y: 1367 }],
} as const satisfies Record<string, readonly Spot[]>;

/** The box round an outline: its middle and its size. */
export function boxRound(outline: readonly Spot[]): Spot & { width: number; height: number } {
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
}
