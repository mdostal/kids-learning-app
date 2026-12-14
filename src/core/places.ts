/**
 * Every place a child can go from the hub (docs/plan/activities.md section 2):
 * the hub's doors, the map and the grown-ups' Progress page all read this one list.
 *
 * The hub is two screens wide. Winter Lane (left) holds the three holiday
 * worlds; Learning Lane (right) holds the Letter Garden and the doors of places
 * that are not built yet. A place without a world is closed ("coming soon").
 */

import { doorStarsHalfWidth, GAME_WIDTH, HUB_DOOR } from './layout';
import { Palette } from './palette';
import { allActivities, findWorld, type StickerArt } from './worlds';

export type Lane = 'winter' | 'learning';
export const LANES: readonly Lane[] = ['winter', 'learning'];

/** A place's picture on the map: the art of a sticker, or one big numeral. */
export type PlacePicture = { art: StickerArt } | { numeral: string };

export interface PlaceDef {
  /** The world id (docs/plan/activities.md places table). */
  id: string;
  /** Working name, for grown-ups only (kids see color and picture, never words). */
  name: string;
  lane: Lane;
  /**
   * What a child learns there, in a few big words: the label over its signpost
   * and door (playtest check C7), so a grown-up can see at a glance what each place is for.
   */
  skill: string;
  /** The color glowing behind its door and filling its spot on the map. */
  color: number;
  /**
   * What stands for the place on the picture map, so a child can tell the
   * places apart: a sticker's art, or a numeral for the counting place. In the
   * lantern look the map shows the place's signpost picture instead, so a place
   * has one symbol there (MapScene.addPicture).
   */
  picture: PlacePicture;
  /** Door position in the hub (hub coordinates; the door's bottom edge). */
  doorX: number;
}

/** Doors stand on this line in the hub. */
export const HUB_DOOR_Y = 600;
/** Where Learning Lane starts. */
export const LEARNING_LANE_X = GAME_WIDTH;

/** Closed doors are drawn smaller (this scale), so all seven doors fit on Learning Lane. */
export const CLOSED_DOOR = { scale: 0.6, glowWidth: 100 } as const;
/** Learning Lane's first door, from the lane's left edge. */
const LANE_START = 120;
/** Space between two neighbouring doors' glows (or star rows). */
const DOOR_SPACE = 10;

type PlaceSpec = Omit<PlaceDef, 'doorX'>;

/** Half the room a door takes: its glow, or its star row when that is wider. Closed doors have no stars. */
function doorHalf(id: string): number {
  const w = findWorld(id);
  if (!w) return CLOSED_DOOR.glowWidth / 2;
  return Math.max(HUB_DOOR.glowWidth / 2, doorStarsHalfWidth(allActivities(w).length));
}

/** Learning Lane's doors in a row from the left, each as close to the last as its glow and stars allow. */
function packLane(specs: readonly PlaceSpec[]): PlaceDef[] {
  let x = LEARNING_LANE_X + LANE_START;
  return specs.map((p, i) => {
    if (i > 0) x += doorHalf(specs[i - 1].id) + DOOR_SPACE + doorHalf(p.id);
    return { ...p, doorX: x };
  });
}

export const PLACES: readonly PlaceDef[] = [
  { id: 'kwanzaa', name: 'Kwanzaa world', skill: 'Sorting and patterns', lane: 'winter', color: Palette.kwanzaaGreen, picture: { art: 'kinara' }, doorX: 230 },
  { id: 'christmas', name: 'Christmas world', skill: 'Colors and counting', lane: 'winter', color: Palette.berry, picture: { art: 'big-tree' }, doorX: 590 },
  { id: 'hanukkah', name: 'Hanukkah world', skill: 'Counting and letters', lane: 'winter', color: Palette.gold, picture: { art: 'menorah-lit' }, doorX: 950 },
  ...packLane([
    { id: 'letters', name: 'Letter Garden', skill: 'Letters and reading', lane: 'learning', color: Palette.coral, picture: { art: 'letter-block' } },
    { id: 'writing', name: 'Doodle Path', skill: 'Learning to write', lane: 'learning', color: Palette.lilac, picture: { art: 'pencil' } },
    { id: 'numbers', name: 'Counting Cove', skill: 'Counting and numbers', lane: 'learning', color: Palette.blue, picture: { numeral: '3' } },
    { id: 'woods', name: 'Whisper Woods', skill: 'Finding and sorting', lane: 'learning', color: Palette.leafDark, picture: { art: 'season-tree' } },
    { id: 'shore', name: 'Shell Shore', skill: 'Looking and finding', lane: 'learning', color: Palette.potato, picture: { art: 'shell' } },
    { id: 'maker', name: 'Maker Barn', skill: 'Building and making', lane: 'learning', color: Palette.wood, picture: { art: 'block-house' } },
    { id: 'calm', name: 'Cloud Meadow', skill: 'Calm and music', lane: 'learning', color: Palette.portal, picture: { art: 'breath-cloud' } },
  ]),
];

/** Where Learning Lane's doors end (the same margin after the last door as before the first). */
const LANE_END = (() => {
  const last = PLACES[PLACES.length - 1];
  return last.doorX + doorHalf(last.id) + LANE_START;
})();

/**
 * Nubbin's corner, at the end of Learning Lane (story K16): Nubbin's house,
 * whose window shows the room the child furnished (BD-07), and the seasonal
 * tree (BD-10). Hub coordinates; both stand on the door line. Winter Lane's
 * trees are not touched: in December they stay the Christmas world's.
 */
export const NUBBIN_CORNER = {
  /** Nubbin's house: its wall's bottom centre and size. */
  room: { x: LANE_END + 170, y: HUB_DOOR_Y, width: 300, height: 250 },
  /** The window in the house wall (its centre), showing the room at a quarter size. */
  window: { x: LANE_END + 170, y: HUB_DOOR_Y - 130, width: 200, height: 135 },
  /** The seasonal tree: the bottom of its trunk. */
  tree: { x: LANE_END + 510, y: HUB_DOOR_Y },
} as const;
const CORNER_WIDTH = 720;

/**
 * The hub is two screens wide, or wider when Learning Lane's packed doors and
 * Nubbin's corner need more room.
 */
export const HUB_WIDTH = Math.max(GAME_WIDTH * 2, LANE_END + CORNER_WIDTH);

export function findPlace(id: string): PlaceDef | undefined {
  return PLACES.find((p) => p.id === id);
}

/** A place is open when its world is built. */
export function isOpen(p: PlaceDef): boolean {
  return findWorld(p.id) !== undefined;
}

/** How many stars a place holds (one per activity, all zones); 0 while it is closed. */
export function starTotal(p: PlaceDef): number {
  const w = findWorld(p.id);
  return w ? allActivities(w).length : 0;
}

/** Where Nubbin stands in front of a place's door. */
export function doorStand(p: PlaceDef): { x: number; y: number } {
  return { x: p.doorX, y: HUB_DOOR_Y + 40 };
}

/**
 * Winter season (plan section 2): from Dec 1 to Jan 6 by the device's own date,
 * Winter Lane shows snow and lights and Nubbin starts there. The rest of the
 * year Nubbin starts in Learning Lane.
 */
export function isWinterSeason(d: Date): boolean {
  const m = d.getMonth();
  return m === 11 || (m === 0 && d.getDate() <= 6);
}

/** Where Nubbin starts in the hub on a fresh launch: the middle of the lane for the season. */
export function hubStart(d: Date): { x: number; y: number } {
  const x = isWinterSeason(d) ? GAME_WIDTH / 2 - 200 : LEARNING_LANE_X + GAME_WIDTH / 2 - 200;
  return { x, y: 680 };
}

/**
 * The interactive world map (HUD map button): shows the real painted 3x3 Ramble Hollow
 * world inside a wooden storybook frame, with every place pinned to its actual landmark
 * plus a bottom quick-hop bar for Clarabel's Reading & Phonics rooms.
 */
export const MAP = {
  page: { x: 590, y: 444, width: 1084, height: 696 },
  /** The painted 3x3 world viewport inside the storybook map frame (1.794:1, matches 4128x2304 tiles). */
  world: { x: 68, y: 114, width: 1044, height: 582 },
  radius: 42,
  /** The white disc a place's picture sits on is this much smaller than its ring. */
  pictureInset: 8,
  /** Bottom ribbon inside the frame for 1-tap hops straight to Reading & Phonics rooms. */
  quickBarY: 744,
  dot: { r: 8, gap: 20, perRow: 6 },
} as const;

/**
 * Each place's geographic pin position inside MAP.world, anchored to its real landmark
 * on the 3x3 painted launch map with >=135 px spacing and clear of Globe and Close buttons.
 */
export const MAP_SPOTS: Readonly<Record<string, { x: number; y: number }>> = {
  woods: { x: 585, y: 195 },
  hanukkah: { x: 590, y: 330 },
  christmas: { x: 450, y: 405 },
  kwanzaa: { x: 730, y: 405 },
  calm: { x: 235, y: 240 },
  writing: { x: 290, y: 425 },
  letters: { x: 240, y: 585 },
  numbers: { x: 535, y: 575 },
  maker: { x: 725, y: 570 },
  shore: { x: 955, y: 385 },
};

/** Where a place sits on the world map (geographic pin on the 3x3 launch world). */
export function mapSpot(id: string): { x: number; y: number } {
  const p = findPlace(id);
  const spot = MAP_SPOTS[id];
  if (!p || !spot) throw new Error(`Unknown place "${id}"`);
  return { ...spot };
}

/** Star dot `i` of `total` under a map spot, relative to the spot's centre (rows of six, centred). */
export function mapDotAt(i: number, total: number): { dx: number; dy: number } {
  const { r, gap, perRow } = MAP.dot;
  const row = Math.floor(i / perRow);
  const inRow = Math.min(perRow, total - row * perRow);
  return { dx: ((i % perRow) - (inRow - 1) / 2) * gap, dy: MAP.radius + 20 + r + row * gap };
}
