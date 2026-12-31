/**
 * Where a child's last drawing hangs in the painting orchard (ow-11). The easel and its blank sheet are part of
 * the painted tile; the drawing is laid on the sheet along its own edges, inside the paper and below the wooden
 * clip at the top. Measured on the tile, in painting px. Plain numbers, no Phaser.
 */
import { HOME_MAP, toScreen, type Pt } from './homeMap';
import { tileAt } from './worldMap';

/** The paper a child draws on in Free Draw (780 x 545, src/scenes/activities/calm/layout.ts PAPER). The whole of it is shown. */
export const DRAWN = { width: 780, height: 545 } as const;

/** The middle of the drawing on the sheet, its width, and which way its top and its left edge run (degrees; y is down). */
const HANGS = { x: -2536, y: 1288, width: 156, top: -26, left: 68.5 } as const;

const along = (degrees: number, length: number): Pt => ({ x: Math.cos((degrees * Math.PI) / 180) * length, y: Math.sin((degrees * Math.PI) / 180) * length });

/** One px of the child's paper on the sheet, across and down (painting px). */
export const ACROSS = along(HANGS.top, HANGS.width / DRAWN.width);
export const DOWN = along(HANGS.left, HANGS.width / DRAWN.width);

/** A place on the child's paper, on the painted map. */
export const onSheet = (x: number, y: number): Pt => {
  const [dx, dy] = [x - DRAWN.width / 2, y - DRAWN.height / 2];
  return { x: HANGS.x + ACROSS.x * dx + DOWN.x * dy, y: HANGS.y + ACROSS.y * dx + DOWN.y * dy };
};

/** The corners of the child's whole paper on the painted map: top left, top right, bottom right, bottom left. */
export const EASEL_CORNERS: readonly Pt[] = [onSheet(0, 0), onSheet(DRAWN.width, 0), onSheet(DRAWN.width, DRAWN.height), onSheet(0, DRAWN.height)];

/** The tile the easel is painted on. */
export const EASEL_TILE = tileAt(HANGS);

/** The corners in the map px of the screen, and the box round them in whole px. */
export const EASEL_ON_MAP = ((): { corners: readonly Pt[]; box: { x: number; y: number; width: number; height: number } } => {
  const corners = EASEL_CORNERS.map(toScreen);
  const x = Math.floor(Math.min(...corners.map((c) => c.x)));
  const y = Math.floor(Math.min(...corners.map((c) => c.y)));
  return { corners, box: { x, y, width: Math.ceil(Math.max(...corners.map((c) => c.x))) - x, height: Math.ceil(Math.max(...corners.map((c) => c.y))) - y } };
})();

/** Canvas transform from the child's paper to a picture of that box, `res` picture px to a map px. */
export function easelTransform(res: number): [number, number, number, number, number, number] {
  const s = HOME_MAP.scale * res;
  const [from] = EASEL_ON_MAP.corners;
  const { box } = EASEL_ON_MAP;
  return [ACROSS.x * s, ACROSS.y * s, DOWN.x * s, DOWN.y * s, (from!.x - box.x) * res, (from!.y - box.y) * res];
}
