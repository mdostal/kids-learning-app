/**
 * Painted places in the lantern look: a zone of a world shown as the inside
 * of somewhere (a cabin, a den, a grove), with each game on a thing in the
 * picture instead of a sign on a flat field (PANT-1834).
 *
 * Pure data (no Phaser), in design pixels: the painting is drawn to fill the
 * screen, so a point here is a point on screen. A zone with no entry here
 * keeps the flat view.
 */

import { GAME_WIDTH, hudBox, hudChipBox, PUPPET_TOUCH } from '../layout';
import { clampToArea, type Rect } from '../walk';
import { ARCH_CELLS } from './archCells';

export interface Pt {
  x: number;
  y: number;
}

/** A thing in the painting a child can tap: its middle, its size, and where the guide stands to use it. */
export interface Hotspot extends Pt {
  width: number;
  height: number;
  standAt: Pt;
  /** Where the game's star is pinned, when the box's top right corner would cover the thing's face. */
  pin?: Pt;
  /** Where the game's little picture sign sits, when the box's top left corner would cover the thing's face or crowd its star. */
  plaque?: Pt;
  /** A medallion hung on a kite tail sways as well as bobbing (Rich only, never in calm). */
  sway?: true;
}

/** Where a picture stands in a room: its middle and size as drawn. */
export interface ArchBox extends Pt {
  width: number;
  height: number;
  /** A small wooden arch of its own round the picture; without it the picture fills an opening that is painted. */
  framed?: true;
}

/** A painted opening: a door, a gate, an archway. Where it leads is `roomWays` (src/core/navigation.ts). */
export interface Opening extends Hotspot {
  /** Where the picture of a room stands when this opening leads to one. */
  show?: ArchBox;
  /** What is seen through it when it is the way outside, for an opening that does not look like one (tools/lantern/south/ways_out.py). */
  outside?: ArchBox & { texture: string; file: string };
}

/** One layer of a layered place, drawn on the Rich tier only (Lite draws the place's own flat picture). */
export interface PlaceLayer {
  /** Texture key and file (under public/assets/lantern/). */
  texture: string;
  file: string;
  /** Scene depth: behind the guide below 0, in front of everyone at 900. */
  depth: number;
  /** Where the layer's top edge sits, for a band narrower than the screen (default 0). */
  y?: number;
  /** Slow sideways drift (px/s, leftward), wrapping; still when absent or in calm. */
  drift?: number;
  /** Gentle side-to-side sway (± px); still when absent or in calm. */
  sway?: number;
  alpha?: number;
}

export interface PaintedPlace {
  id: string;
  worldId: string;
  /** The zone it shows ("main" is a world's first zone). */
  zoneId: string;
  /** Texture key and file (under public/assets/lantern/). */
  texture: string;
  file: string;
  /** The floor the guide walks on. */
  floor: { x: number; y: number; width: number; height: number };
  /** How big the guide is at the back of the floor and at the front. */
  guideScale: readonly [number, number];
  /** Where the guide stands when the place opens. */
  start: Pt;
  /** Where it stands on coming in through the opening on the left or the right, when the usual spot (`enterPlaceAt`) is not clear. */
  enterLeft?: Pt;
  enterRight?: Pt;
  /** The painted opening on the left: a door, nearly always. */
  wayBack: Opening;
  /** The painted opening on the right, in every room but the last of its world. */
  wayOn?: Opening;
  /** Which of the two looks most like a door out: that one leads outside (ow-06). The left one when not said. */
  door?: 'wayOn';
  /** Where a small arch stands on the floor for a room next door that has no painted opening left for it. */
  arch?: Hotspot;
  /** Where the zone's reading medallion stands (ZoneDef.medallion), when it has one (PANT-2636). */
  medallion?: Hotspot;
  /** One thing per game, by the game's spot id. */
  spots: Readonly<Record<string, Hotspot>>;
  /**
   * Where a game's sign stands when some of the room's games are not in it (ow-14: the three drawing games of
   * Cloud Meadow live in the orchard), for each game that moves: the ones left are spread over the room's
   * painted things, so it does not look half empty. With every game in the room (a child a grown-up has locked
   * in), all stand at `spots`. Read through `spotsFor`.
   */
  spread?: Readonly<Record<string, Hotspot>>;
  /**
   * Seats a friend can snap onto later (W2). Not games: tapping one only walks
   * the guide there. Empty on a learning place.
   */
  seats?: Readonly<Record<string, Hotspot>>;
  /** Props in the room, tappable so a small finger can find them. Not games. */
  storySpots?: Readonly<Record<string, Hotspot>>;
  props?: Readonly<Record<string, Hotspot>>;
  /** Where the zone's shy critter peeks up (from under the bottom edge of the screen). */
  critter: Pt;
  /** Rich-tier layers, back to front. Lite (and a place without layers) draws `file` alone. */
  layers?: readonly PlaceLayer[];
  /** Bounce pads (cloud tufts). Not games: tapping one walks the guide there to bounce; `standAt` is the tuft's top. */
  tufts?: Readonly<Record<string, Hotspot>>;
  /** Each game is a medallion hung on its spot (its picture sign on a felt disc) instead of a plaque on painted decor. */
  medallions?: true;
  /** Ground effects the place opts into. */
  fx?: { prints: 'cloud' };
  /** The smallest a tap box may be here, when bigger than the app-wide minimum. */
  minTouch?: number;
}

/** The soft light round a thing reaches this far past it on every side. */
export const HALO_PAD = 26;

/** The star pinned to a thing's top right corner sits this far inside its box. */
export const PIN_INSET = 6;

export function pinAt(h: Hotspot): Pt {
  return h.pin ?? { x: h.x + h.width / 2 - PIN_INSET, y: h.y - h.height / 2 + PIN_INSET };
}

/**
 * The game's picture sign, small, on its thing (PANT-2044). The thing in the
 * painting is the room's decor (a kite, a snail); the plaque is what says which
 * game it opens, the same picture as on a flat screen's sign. It sits in the
 * box's top left corner, across from the star, by default.
 */
export const PLAQUE = { scale: 0.6, inset: 26 } as const;

export function plaqueAt(h: Hotspot): Pt {
  return h.plaque ?? { x: h.x - h.width / 2 + PLAQUE.inset, y: h.y - h.height / 2 + PLAQUE.inset };
}

/** A painted opening by its left, right, top and bottom edge. */
const gap = (left: number, right: number, top: number, bottom: number): ArchBox => ({ x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top });

/** The small arch, as large as it is everywhere. */
const ARCH = { width: 126, height: 172 } as const;
const framed = (x: number, y: number): ArchBox => ({ x, y, ...ARCH, framed: true });
const arch = (x: number, y: number, standX: number, standY: number): Hotspot => ({ x, y, ...ARCH, standAt: { x: standX, y: standY } });

/** The pictures in the arches that lead to the rooms, each cut from its room's painting, on one sheet (tools/lantern/south/ways_out.py). */
export const ARCH_ROOMS = { texture: 'lantern.place.arch-rooms', file: 'places/arch-rooms.webp' } as const;
/** The picture in the arch that leads to a room: the sheet and where on it (left, top, width, height), or null for a room that is next to none. */
export const archPictureOf = (place: PaintedPlace): { texture: string; file: string; cell: readonly number[] } | null => {
  const cell = ARCH_CELLS[place.id];
  return cell ? { ...ARCH_ROOMS, cell } : null;
};
/** The frame of the small arch, empty. */
export const ARCH_FRAME = { texture: 'lantern.place.arch-frame', file: 'places/arch-frame.webp' } as const;

const SKY = 'places/cloud-meadow/';

/**
 * Twilight Observatory Hill (PANT-2849): the Stargazer's star-chart sign in Music Pond's
 * open dusk sky, up and right of the band jam sign, left of the far shore's trees, high
 * above the shell and drum games. Kept here, free of Phaser, so e2e specs can import it.
 */
export const STAR_SIGN = { x: 720, y: 110 } as const;

/**
 * Cloud Meadow's first zone as an open sky archipelago (PANT-2656, plan
 * docs/plan/cloud-meadow-sky-archipelago.md): quilted-cotton cloud decks, each
 * game a felt medallion on a kite tail, pinwheel, buoy or hammock, and three
 * trampoline tufts on the walk deck. Coordinates are measured on the painted
 * Nano Banana 3 layered composition.
 */
/** The low felt kite's ribbon tail, left of the big pinwheel: a sign hung on it sways with it. */
const LOW_KITE_TAIL: Hotspot = { x: 355, y: 390, width: 124, height: 124, standAt: { x: 355, y: 745 }, sway: true };

export const CLOUD_MEADOW_SKY: PaintedPlace = {
  id: 'cloud-meadow-sky',
  worldId: 'calm',
  zoneId: 'main',
  // The flattened picture: the whole place on Lite, and the composition master the layers are cut from.
  texture: 'lantern.place.cloud-meadow-sky',
  file: 'places/cloud-meadow-sky.webp',
  layers: [
    { texture: 'lantern.place.cloud-meadow.l0', file: `${SKY}l0-sky.jpg`, depth: -40 },
    { texture: 'lantern.place.cloud-meadow.l1', file: `${SKY}l1-far.webp`, depth: -30, y: 260, drift: 6 },
    { texture: 'lantern.place.cloud-meadow.l2', file: `${SKY}l2-mid.webp`, depth: -20 },
    { texture: 'lantern.place.cloud-meadow.l3', file: `${SKY}l3-walk.webp`, depth: -10, y: 460 },
    { texture: 'lantern.place.cloud-meadow.l4', file: `${SKY}l4-front.webp`, depth: 900, y: 620, sway: 8, alpha: 0.85 },
  ],
  medallions: true,
  fx: { prints: 'cloud' },
  minTouch: 112,
  floor: { x: 70, y: 600, width: GAME_WIDTH - 140, height: 190 },
  guideScale: [0.56, 0.7],
  start: { x: 590, y: 760 },
  // The wicker balloon basket moored to a cloud post, far left.
  wayBack: { x: 135, y: 455, width: 190, height: 180, standAt: { x: 170, y: 660 } },
  // The rainbow kite tether arching off to the right, on to Music Pond.
  wayOn: { x: 1085, y: 330, width: 160, height: 210, standAt: { x: 1010, y: 660 }, show: framed(1095, 318) },
  spots: {
    // On the low felt kite's ribbon tail.
    coloring: LOW_KITE_TAIL,
    // On the big pinwheel perch's timber stem.
    'free-draw': { x: 485, y: 345, width: 124, height: 124, standAt: { x: 485, y: 745 } },
    // On the star-lantern buoy's rope at the deck's edge.
    mazes: { x: 595, y: 480, width: 124, height: 124, standAt: { x: 595, y: 755 } },
    // On the high kite's tail, hanging to mid height.
    'dot-to-dot': { x: 755, y: 310, width: 124, height: 124, standAt: { x: 755, y: 745 }, sway: true },
    // On the cloud hammock's edge.
    memory: { x: 870, y: 465, width: 124, height: 124, standAt: { x: 870, y: 755 } },
    // On the small pinwheel on its cloud tuft.
    jigsaw: { x: 1005, y: 505, width: 124, height: 124, standAt: { x: 1005, y: 785 } },
  },
  // With drawing, coloring and dot-to-dot in the orchard (ow-14), three signs are left: mazes on the star lantern
  // and memory on the hammock stay where a child knows them, and the jigsaw moves from the small pinwheel by the
  // arch to the low kite's tail, so the three stand a quarter, a half and three quarters of the way across the
  // room. The big pinwheel, the high kite and the small pinwheel are then scenery, like the clouds.
  spread: { jigsaw: LOW_KITE_TAIL },
  // Three round trampoline tufts on the walk deck: left, middle and right.
  tufts: {
    'tuft-left': { x: 330, y: 680, width: 180, height: 112, standAt: { x: 330, y: 640 } },
    'tuft-middle': { x: 590, y: 680, width: 180, height: 112, standAt: { x: 590, y: 640 } },
    'tuft-right': { x: 850, y: 680, width: 180, height: 112, standAt: { x: 850, y: 640 } },
  },
  // Story 5 (The Tumbled Star's Cloud Trampoline): Cloud Puff by the hammock, right tuft, fallen star drop, rainbow kite.
  storySpots: {
    puff: { x: 740, y: 470, width: 112, height: 112, standAt: { x: 740, y: 745 } },
    'tuft-right': { x: 850, y: 680, width: 180, height: 112, standAt: { x: 850, y: 640 } },
    'star-drop': { x: 715, y: 710, width: 112, height: 112, standAt: { x: 715, y: 710 } },
    // The rainbow where it comes down below the arch to Music Pond, clear of the arch and the jigsaw.
    'rainbow-kite': { x: 1124, y: 500, width: 112, height: 124, standAt: { x: 1010, y: 660 } },
  },
  critter: { x: 960, y: 800 },
};

export const PAINTED_PLACES: readonly PaintedPlace[] = [
  {
    // Big Letters (Doodle Path's first zone): a writing cabin. Each game is a thing in the room,
    // the same thing as the sticker it gives.
    id: 'big-letters-cabin',
    worldId: 'writing',
    zoneId: 'main',
    texture: 'lantern.place.big-letters-cabin',
    file: 'places/big-letters-cabin.webp',
    floor: { x: 70, y: 560, width: GAME_WIDTH - 140, height: 220 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 680 },
    wayBack: { x: 124, y: 372, width: 212, height: 350, standAt: { x: 170, y: 600 } },
    wayOn: { x: 1062, y: 372, width: 188, height: 350, standAt: { x: 1050, y: 600 }, show: gap(1021, 1131, 228, 508) },
    spots: {
      // The ladybug on the left sill.
      'warm-up-lines': { x: 400, y: 408, width: 146, height: 92, standAt: { x: 330, y: 705 }, pin: { x: 344, y: 356 }, plaque: { x: 453, y: 382 } },
      // The felt sun on the wall.
      'trace-shapes': { x: 416, y: 167, width: 132, height: 132, standAt: { x: 470, y: 640 }, plaque: { x: 370, y: 213 } },
      // The bunting. Its sign sits right of the middle, clear of the heart counter (PANT-2640).
      'print-upper-lines': { x: 705, y: 157, width: 360, height: 110, standAt: { x: 640, y: 620 }, plaque: { x: 800, y: 160 } },
      // The kite, with the top of its tail.
      'print-upper-slants': { x: 597, y: 356, width: 96, height: 200, standAt: { x: 545, y: 705 }, pin: { x: 648, y: 268 } },
      // The felt rainbow on the right sill.
      'print-upper-curves': { x: 708, y: 413, width: 130, height: 68, standAt: { x: 760, y: 680 }, plaque: { x: 690, y: 420 } },
      // The goldfish bowl.
      'trace-numbers': { x: 873, y: 405, width: 106, height: 92, standAt: { x: 900, y: 700 } },
    },
    critter: { x: 255, y: 792 },
  },
  {
    // Little Letters: a glass garden room behind the cabin.
    id: 'little-letters-garden-room',
    worldId: 'writing',
    zoneId: 'little-letters',
    texture: 'lantern.place.little-letters-garden-room',
    file: 'places/little-letters-garden-room.webp',
    floor: { x: 70, y: 560, width: GAME_WIDTH - 140, height: 220 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 680 },
    wayBack: { x: 125, y: 420, width: 190, height: 340, standAt: { x: 170, y: 620 }, show: gap(48, 192, 268, 585) },
    wayOn: { x: 1075, y: 425, width: 180, height: 330, standAt: { x: 1050, y: 620 }, show: gap(1020, 1136, 265, 575) },
    spots: {
      // The snail on its flowerpot (the snail only, so the guide can stand in front of the pot).
      'print-lower-c': { x: 355, y: 415, width: 180, height: 130, standAt: { x: 340, y: 720 } },
      // The top of the ladder against the plant shelf.
      'print-lower-down': { x: 515, y: 470, width: 90, height: 90, standAt: { x: 520, y: 760 }, plaque: { x: 490, y: 488 } },
      // The framed picture of three hills.
      'print-lower-humps': { x: 590, y: 282, width: 170, height: 135, standAt: { x: 620, y: 650 } },
      // The gift box with the zigzag ribbon.
      'print-lower-rest': { x: 840, y: 452, width: 110, height: 105, standAt: { x: 850, y: 740 } },
      // The two hanging hearts.
      'letter-partners': { x: 790, y: 300, width: 160, height: 115, standAt: { x: 760, y: 650 } },
    },
    critter: { x: 255, y: 792 },
  },
  {
    // Loop Lane: an attic study under the roof. The stairs go down to the porch.
    id: 'loop-lane-attic',
    worldId: 'writing',
    zoneId: 'loop-lane',
    texture: 'lantern.place.loop-lane-attic',
    file: 'places/loop-lane-attic.webp',
    floor: { x: 70, y: 600, width: GAME_WIDTH - 140, height: 190 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 700 },
    enterLeft: { x: 300, y: 690 },
    wayBack: { x: 125, y: 572, width: 200, height: 190, standAt: { x: 200, y: 680 }, show: framed(110, 579) },
    wayOn: { x: 1085, y: 490, width: 150, height: 300, standAt: { x: 1060, y: 680 }, show: framed(1085, 550) },
    door: 'wayOn',
    spots: {
      // The ribbon in three loops on its hook.
      'cursive-warm-up': { x: 215, y: 397, width: 70, height: 155, standAt: { x: 250, y: 700 }, plaque: { x: 215, y: 450 } },
      // The quill in its stand.
      'cursive-lower-1': { x: 330, y: 400, width: 120, height: 200, standAt: { x: 340, y: 740 }, plaque: { x: 290, y: 470 } },
      // The ink pot on the little table.
      'cursive-lower-2': { x: 495, y: 436, width: 96, height: 96, standAt: { x: 500, y: 720 } },
      // The crown on its cushion.
      'cursive-upper': { x: 688, y: 450, width: 150, height: 110, standAt: { x: 690, y: 740 } },
      // The toy caterpillar on the shelf.
      'cursive-joins': { x: 890, y: 460, width: 220, height: 80, standAt: { x: 880, y: 740 } },
    },
    critter: { x: 960, y: 792 },
  },
  {
    // Paper Porch: the cabin's covered front porch, the end of the path (no way on).
    id: 'paper-porch',
    worldId: 'writing',
    zoneId: 'paper-porch',
    texture: 'lantern.place.paper-porch',
    file: 'places/paper-porch.webp',
    floor: { x: 70, y: 560, width: GAME_WIDTH - 140, height: 220 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 680 },
    wayBack: { x: 125, y: 380, width: 210, height: 340, standAt: { x: 155, y: 620 }, show: gap(48, 196, 244, 545) },
    arch: arch(290, 636, 430, 730),
    spots: {
      // The pencil in its cup. The guide stands to its right, clear of the arch (so in Word Tree and Shape Shop).
      'free-letters': { x: 318, y: 408, width: 70, height: 115, standAt: { x: 428, y: 700 }, plaque: { x: 318, y: 440 } },
      // The open notebook on the desk.
      'write-words': { x: 472, y: 416, width: 176, height: 80, standAt: { x: 480, y: 700 } },
      // The blank name sign on the middle post.
      'my-name': { x: 592, y: 275, width: 145, height: 100, standAt: { x: 620, y: 640 } },
      // The mailbox with a card in it.
      'greeting-card': { x: 862, y: 390, width: 126, height: 100, standAt: { x: 860, y: 700 } },
    },
    critter: { x: 1000, y: 792 },
  },
  {
    // Reading Cabin (Letter Garden's first zone, PANT-2636 / PANT-3000): cozy storybook phonics cabin.
    id: 'reading-cabin',
    worldId: 'letters',
    zoneId: 'main',
    texture: 'lantern.place.reading-cabin',
    file: 'places/reading-cabin.webp',
    floor: { x: 70, y: 560, width: GAME_WIDTH - 140, height: 220 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 690 },
    wayBack: { x: 120, y: 380, width: 200, height: 340, standAt: { x: 170, y: 620 } },
    wayOn: { x: 1065, y: 385, width: 190, height: 330, standAt: { x: 1030, y: 620 }, show: gap(1032, 1146, 238, 535) },
    spots: {
      // The felt honeybee beside the potted daisy on the left windowsill.
      'sound-bee': { x: 390, y: 400, width: 140, height: 110, standAt: { x: 375, y: 710 } },
      // The carved wooden reading bench with pastel blocks and glowing lantern in the center.
      'sound-bench': { x: 575, y: 430, width: 150, height: 110, standAt: { x: 575, y: 745 } },
      // The miniature carved wooden sled on the right windowsill.
      'slide-sled': { x: 746, y: 400, width: 120, height: 96, standAt: { x: 746, y: 720 } },
      // The open storybook and wooden magnifying glass on the carved side stool.
      'read-reveal': { x: 895, y: 430, width: 132, height: 110, standAt: { x: 895, y: 745 }, plaque: { x: 900, y: 455 } },
    },
    critter: { x: 250, y: 792 },
  },
  {
    // Sprout Patch (Letter Garden's second zone since PANT-2636): a potting shed opening onto the garden.
    id: 'sprout-patch-shed',
    worldId: 'letters',
    zoneId: 'sprout-patch',
    texture: 'lantern.place.sprout-patch-shed',
    file: 'places/sprout-patch-shed.webp',
    floor: { x: 70, y: 560, width: GAME_WIDTH - 140, height: 220 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 680 },
    wayBack: { x: 115, y: 375, width: 200, height: 340, standAt: { x: 170, y: 620 }, show: gap(50, 194, 240, 528) },
    wayOn: { x: 1070, y: 375, width: 190, height: 340, standAt: { x: 1040, y: 620 }, show: gap(1022, 1135, 238, 535) },
    enterLeft: { x: 420, y: 700 },
    medallion: { x: 330, y: 600, width: 112, height: 112, standAt: { x: 420, y: 680 } },
    spots: {
      // The big felt flower in its pot. The guide stands to its left, clear of the medallion's middle.
      'find-letter': { x: 296, y: 382, width: 112, height: 166, standAt: { x: 240, y: 725 } },
      // The terracotta seed pot with sprouts.
      'letter-pairs': { x: 426, y: 416, width: 100, height: 96, standAt: { x: 426, y: 710 } },
      // The plush toy bee beside its beehive.
      'letter-sounds': { x: 590, y: 419, width: 152, height: 106, standAt: { x: 590, y: 715 } },
      // The wooden toy train on its track.
      'abc-train': { x: 773, y: 436, width: 162, height: 80, standAt: { x: 773, y: 720 } },
      // The magnifying glass on its flower pot.
      'look-find': { x: 917, y: 410, width: 106, height: 128, standAt: { x: 917, y: 720 }, plaque: { x: 917, y: 440 } },
      // The snowy window: dusk pines outside, where the owlet sleeps (PANT-2637; moves to the Reading Cabin's back door with PANT-2636).
      'hush-song': { x: 770, y: 320, width: 150, height: 110, standAt: { x: 770, y: 720 } },
    },
    critter: { x: 255, y: 792 },
  },
  {
    // Block Bridge (Letter Garden's second zone): a playroom with a toy-block bridge across it.
    id: 'block-bridge-playroom',
    worldId: 'letters',
    zoneId: 'block-bridge',
    texture: 'lantern.place.block-bridge-playroom',
    file: 'places/block-bridge-playroom.webp',
    floor: { x: 70, y: 560, width: GAME_WIDTH - 140, height: 220 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 680 },
    wayBack: { x: 110, y: 380, width: 200, height: 340, standAt: { x: 170, y: 630 }, show: gap(48, 192, 240, 532) },
    wayOn: { x: 1072, y: 380, width: 190, height: 340, standAt: { x: 1035, y: 630 }, show: gap(1028, 1138, 240, 540) },
    spots: {
      // The blank wooden letter block on a low stool.
      'spin-blocks': { x: 303, y: 430, width: 104, height: 90, standAt: { x: 303, y: 720 } },
      // The blank colourful wooden spinning wheel on a stand.
      'letter-wheel': { x: 445, y: 416, width: 138, height: 136, standAt: { x: 445, y: 730 }, plaque: { x: 445, y: 420 } },
      // The blank wooden block with a holiday ribbon bow on a pedestal.
      'holiday-words': { x: 580, y: 410, width: 96, height: 132, standAt: { x: 580, y: 725 }, plaque: { x: 580, y: 420 } },
      // The wooden tray of blank letter tiles on a low table.
      'letter-tiles': { x: 712, y: 432, width: 136, height: 76, standAt: { x: 712, y: 725 } },
      // The big chunky pastel toy die on a round mat.
      'letter-dice': { x: 808, y: 500, width: 102, height: 76, standAt: { x: 808, y: 778 }, plaque: { x: 816, y: 520 } },
      // The big soft plush patchwork block on a low bench.
      'big-blocks': { x: 902, y: 414, width: 128, height: 100, standAt: { x: 902, y: 725 } },
    },
    critter: { x: 245, y: 792 },
  },
  {
    // Picture Pond (Letter Garden's third zone): a garden pond clearing.
    id: 'picture-pond-clearing',
    worldId: 'letters',
    zoneId: 'picture-pond',
    texture: 'lantern.place.picture-pond-clearing',
    file: 'places/picture-pond-clearing.webp',
    floor: { x: 70, y: 620, width: GAME_WIDTH - 140, height: 180 },
    guideScale: [0.5, 0.6],
    start: { x: 590, y: 740 },
    wayBack: { x: 125, y: 482, width: 210, height: 265, standAt: { x: 185, y: 730 }, show: gap(98, 203, 395, 585) },
    wayOn: { x: 1035, y: 252, width: 190, height: 256, standAt: { x: 960, y: 730 }, show: gap(985, 1092, 146, 345) },
    enterRight: { x: 968, y: 730 },
    spots: {
      // The plush toy frog on its mossy stone.
      'picture-word': { x: 358, y: 465, width: 126, height: 160, standAt: { x: 358, y: 775 } },
      // The big iridescent soap bubble on its wand.
      'missing-letter': { x: 518, y: 378, width: 146, height: 146, standAt: { x: 518, y: 760 } },
      // The felt lily pad with pink blossom on the pond.
      'first-sound': { x: 748, y: 425, width: 250, height: 100, standAt: { x: 748, y: 760 } },
      // The colourful toy drum on a flat rock.
      'rhyme-time': { x: 702, y: 532, width: 116, height: 96, standAt: { x: 702, y: 790 }, plaque: { x: 702, y: 545 } },
      // The crossed wooden toy drum sticks on a bench.
      'syllable-clap': { x: 880, y: 556, width: 180, height: 102, standAt: { x: 880, y: 795 } },
      // The wooden toy robot sitting on a tree stump.
      'blend-it': { x: 1068, y: 468, width: 126, height: 166, standAt: { x: 1068, y: 780 } },
    },
    critter: { x: 240, y: 792 },
  },
  {
    // Word Tree (Letter Garden's fourth and final zone): a cosy library inside a hollow tree (no way on).
    id: 'word-tree-library',
    worldId: 'letters',
    zoneId: 'word-tree',
    texture: 'lantern.place.word-tree-library',
    file: 'places/word-tree-library.webp',
    floor: { x: 70, y: 585, width: GAME_WIDTH - 140, height: 195 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 700 },
    wayBack: { x: 109, y: 405, width: 188, height: 340, standAt: { x: 138, y: 650 }, show: gap(50, 196, 262, 565) },
    arch: arch(268, 624, 406, 725),
    spots: {
      // The small potted tree on a low wooden stool.
      'word-family': { x: 308, y: 408, width: 130, height: 205, standAt: { x: 408, y: 745 } },
      // The colourful bubble wand in a wooden cup with floating bubbles.
      'sight-pop': { x: 460, y: 425, width: 110, height: 175, standAt: { x: 460, y: 745 } },
      // The neat row of blank colourful cards on a low wooden table.
      'sight-memory': { x: 590, y: 470, width: 136, height: 90, standAt: { x: 590, y: 755 }, plaque: { x: 590, y: 470 } },
      // The big colourful wooden jigsaw puzzle piece on a small easel.
      'compound-words': { x: 748, y: 458, width: 130, height: 130, standAt: { x: 748, y: 760 }, plaque: { x: 748, y: 458 } },
      // The blank cream wooden speech-bubble sign on a post.
      'sentence-builder': { x: 900, y: 440, width: 140, height: 118, standAt: { x: 900, y: 745 }, plaque: { x: 900, y: 440 } },
      // The round golden felt bee badge on a red velvet cushion.
      'spelling-bee': { x: 1070, y: 452, width: 130, height: 120, standAt: { x: 1070, y: 750 }, plaque: { x: 1070, y: 452 } },
    },
    critter: { x: 960, y: 792 },
  },
  {
    // Tide Pools (Counting Cove's first zone): a cosy beach hut by the water.
    id: 'tide-pools-hut',
    worldId: 'numbers',
    zoneId: 'main',
    texture: 'lantern.place.tide-pools-hut',
    file: 'places/tide-pools-hut.webp',
    floor: { x: 70, y: 580, width: GAME_WIDTH - 140, height: 220 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 690 },
    wayBack: { x: 80, y: 420, width: 140, height: 440, standAt: { x: 155, y: 650 } },
    wayOn: { x: 1100, y: 408, width: 140, height: 440, standAt: { x: 1025, y: 650 }, show: gap(1042, 1136, 188, 622) },
    spots: {
      // The stitched red felt plush toy crab on a wooden crate.
      'count-tap': { x: 262, y: 448, width: 170, height: 130, standAt: { x: 262, y: 750 } },
      // The pastel blue sand bucket on a wooden stool.
      'match-amount': { x: 435, y: 460, width: 120, height: 110, standAt: { x: 435, y: 750 } },
      // The painted wooden toy boat with a cream felt sail on a low table.
      'ten-frame': { x: 590, y: 430, width: 130, height: 145, standAt: { x: 590, y: 750 } },
      // The woven rope toy fishing net leaning on a wooden barrel.
      'more-or-less': { x: 728, y: 458, width: 110, height: 145, standAt: { x: 728, y: 770 } },
      // The stitched green felt plush toy turtle on a woven mat on a bench.
      'quick-look': { x: 915, y: 475, width: 165, height: 100, standAt: { x: 915, y: 760 } },
    },
    critter: { x: 245, y: 792 },
  },
  {
    // Hop Dock (Counting Cove's second zone): a wooden dock over calm winter water.
    id: 'hop-dock',
    worldId: 'numbers',
    zoneId: 'hop-dock',
    texture: 'lantern.place.hop-dock',
    file: 'places/hop-dock.webp',
    floor: { x: 70, y: 515, width: GAME_WIDTH - 140, height: 195 },
    guideScale: [0.58, 0.72],
    start: { x: 590, y: 640 },
    wayBack: { x: 160, y: 325, width: 195, height: 240, standAt: { x: 185, y: 585 }, show: gap(86, 214, 215, 355) },
    wayOn: { x: 1048, y: 275, width: 210, height: 300, standAt: { x: 1015, y: 585 }, show: gap(975, 1108, 165, 402) },
    enterRight: { x: 1050, y: 590 },
    spots: {
      // The mossy wooden log with the stitched green plush toy frog.
      'hop-in': { x: 398, y: 375, width: 190, height: 175, standAt: { x: 398, y: 690 } },
      // The colourful stitched plush toy bird perched on the rope-wrapped dock post.
      'fly-away': { x: 540, y: 328, width: 105, height: 200, standAt: { x: 540, y: 675 }, plaque: { x: 540, y: 390 } },
      // The woven basket of red and green felt apples on a wooden crate.
      'make-ten': { x: 665, y: 368, width: 120, height: 185, standAt: { x: 665, y: 690 }, plaque: { x: 665, y: 405 } },
      // The chunky wooden balance scale with two hanging pans on a low wooden table.
      balance: { x: 840, y: 352, width: 170, height: 210, standAt: { x: 840, y: 690 }, plaque: { x: 840, y: 405 } },
    },
    critter: { x: 960, y: 700 },
  },
  {
    // Number Pier (Counting Cove's third zone): the end of the pier over calm winter water.
    id: 'number-pier',
    worldId: 'numbers',
    zoneId: 'number-pier',
    texture: 'lantern.place.number-pier',
    file: 'places/number-pier.webp',
    floor: { x: 70, y: 605, width: GAME_WIDTH - 140, height: 195 },
    guideScale: [0.58, 0.72],
    start: { x: 590, y: 710 },
    wayBack: { x: 135, y: 285, width: 200, height: 290, standAt: { x: 165, y: 685 }, show: gap(84, 200, 142, 376), outside: { ...gap(84, 200, 116, 376), texture: 'lantern.place.way-out-shapes', file: 'places/way-out-shapes.webp' } },
    wayOn: { x: 1040, y: 282, width: 220, height: 312, standAt: { x: 1015, y: 685 }, show: gap(965, 1092, 135, 378) },
    spots: {
      // The sturdy blank wooden pier post wrapped with thick rope.
      'number-line': { x: 358, y: 292, width: 110, height: 205, standAt: { x: 358, y: 720 } },
      // The red-and-white striped plush felt buoy on a low wooden crate.
      'missing-number': { x: 488, y: 298, width: 100, height: 195, standAt: { x: 488, y: 720 } },
      // The colourful stitched plush felt toy fish on a low wooden bench.
      'hungry-fish': { x: 648, y: 320, width: 175, height: 150, standAt: { x: 648, y: 720 } },
      // The soft grey stitched plush felt toy seal on a wooden pier piling.
      'order-numbers': { x: 834, y: 338, width: 132, height: 135, standAt: { x: 834, y: 720 } },
      // Smooth rounded stepping stones rising above the calm water on the lower right.
      'skip-count': { x: 1000, y: 518, width: 250, height: 100, standAt: { x: 960, y: 795 } },
    },
    critter: { x: 220, y: 785 },
  },
  {
    // Shape Shop (Counting Cove's fourth and last zone): a cosy little seaside corner shop.
    id: 'shape-shop',
    worldId: 'numbers',
    zoneId: 'shape-shop',
    texture: 'lantern.place.shape-shop',
    file: 'places/shape-shop.webp',
    floor: { x: 70, y: 605, width: GAME_WIDTH - 140, height: 195 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 710 },
    wayBack: { x: 100, y: 385, width: 165, height: 320, standAt: { x: 97, y: 760 }, show: gap(48, 186, 250, 545) },
    arch: arch(226, 643, 356, 745),
    spots: {
      // The red-and-cream striped fabric awning over the seaside display shelf.
      'shape-hunt': { x: 435, y: 285, width: 230, height: 120, standAt: { x: 435, y: 690 } },
      // The chunky wooden shape-sorter box with cutout shapes and felt blocks on a stool.
      'shape-sort': { x: 265, y: 485, width: 155, height: 142, standAt: { x: 358, y: 785 } },
      // The colourful string of beads on a wooden peg stand on a crate.
      patterns: { x: 578, y: 485, width: 135, height: 150, standAt: { x: 578, y: 785 } },
      // The stitched felt coin purse with brass clasp and blank golden coins on a table.
      coins: { x: 735, y: 480, width: 145, height: 160, standAt: { x: 735, y: 785 }, plaque: { x: 735, y: 505 } },
      // The shiny brass shop bell resting on a wooden counter.
      'shop-change': { x: 900, y: 492, width: 145, height: 144, standAt: { x: 900, y: 785 }, plaque: { x: 900, y: 510 } },
      // The coiled colourful cloth ribbon tape measure on a low wooden bench.
      measure: { x: 1080, y: 508, width: 175, height: 112, standAt: { x: 1080, y: 785 }, plaque: { x: 1080, y: 515 } },
    },
    critter: { x: 960, y: 790 },
  },
  {
    // Harvest Yard (Kwanzaa's second and last zone): a cosy outdoor harvest yard at twilight.
    id: 'harvest-yard',
    worldId: 'kwanzaa',
    zoneId: 'harvest-yard',
    texture: 'lantern.place.harvest-yard',
    file: 'places/harvest-yard.webp',
    floor: { x: 70, y: 605, width: GAME_WIDTH - 140, height: 195 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 710 },
    wayBack: { x: 170, y: 395, width: 200, height: 250, standAt: { x: 175, y: 760 }, show: gap(88, 262, 290, 498) },
    arch: arch(310, 622, 442, 760),
    spots: {
      // Woven harvest basket brimming with colourful felt mazao produce on a wooden bench.
      'harvest-walk': { x: 478, y: 440, width: 220, height: 190, standAt: { x: 478, y: 785 } },
      // Chunky golden felt muhindi ears of corn with green husks in a low wooden crate.
      'corn-for-each': { x: 732, y: 462, width: 205, height: 175, standAt: { x: 732, y: 785 } },
      // Low wooden Kwanzaa celebration table with mkeka mat, kinara, and unity cup.
      table: { x: 995, y: 470, width: 280, height: 200, standAt: { x: 995, y: 785 }, plaque: { x: 995, y: 495 } },
    },
    critter: { x: 960, y: 790 },
  },
  {
    // Window Street (Hanukkah's second and last zone): a quiet night street of lit house windows.
    id: 'window-street',
    worldId: 'hanukkah',
    zoneId: 'window-street',
    texture: 'lantern.place.window-street',
    file: 'places/window-street.webp',
    floor: { x: 70, y: 605, width: GAME_WIDTH - 140, height: 195 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 710 },
    wayBack: { x: 120, y: 422, width: 200, height: 330, standAt: { x: 140, y: 750 }, show: gap(48, 196, 285, 575) },
    arch: arch(300, 617, 430, 750),
    spots: {
      // The stitched royal-blue felt gelt pouch with blank golden coins on a low wooden porch step.
      'gelt-hunt': { x: 450, y: 425, width: 225, height: 210, standAt: { x: 450, y: 750 } },
      // The chunky blue-and-gold wooden dreidel (blank sides) resting on a stone stoop step.
      'dreidel-letters': { x: 740, y: 402, width: 170, height: 220, standAt: { x: 740, y: 750 } },
      // The warm glowing lit house window with a nine-branched menorah on the sill.
      window: { x: 1038, y: 368, width: 240, height: 260, standAt: { x: 1038, y: 750 } },
    },
    critter: { x: 890, y: 775 },
  },
  {
    // Leafy Trail (Whisper Woods's first zone): a cosy woodland forest clearing.
    id: 'leafy-trail',
    worldId: 'woods',
    zoneId: 'main',
    texture: 'lantern.place.leafy-trail',
    file: 'places/leafy-trail.webp',
    floor: { x: 70, y: 605, width: GAME_WIDTH - 140, height: 195 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 710 },
    wayBack: { x: 112, y: 408, width: 175, height: 290, standAt: { x: 130, y: 760 } },
    wayOn: { x: 1068, y: 408, width: 175, height: 290, standAt: { x: 1050, y: 760 }, show: gap(1018, 1124, 290, 530) },
    spots: {
      // The woven wicker basket overflowing with colourful stitched felt leaves on a mossy log.
      'leaf-sort': { x: 315, y: 455, width: 165, height: 175, standAt: { x: 315, y: 780 } },
      // The big chunky stitched felt green-and-gold leaf hanging from a curved wooden branch.
      'letter-leaves': { x: 472, y: 382, width: 130, height: 150, standAt: { x: 472, y: 750 }, plaque: { x: 472, y: 405 } },
      // The small woven foraging basket sitting beside a chunky wooden tree stump.
      'first-sound-hunt': { x: 605, y: 505, width: 124, height: 96, standAt: { x: 605, y: 785 }, plaque: { x: 605, y: 505 } },
      // The chunky wooden garden signpost carved with a circle, triangle and square.
      'shape-walk': { x: 725, y: 452, width: 112, height: 165, standAt: { x: 725, y: 780 } },
      // The small plush four-seasons tree in a round mossy patch.
      'season-sort': { x: 875, y: 408, width: 165, height: 275, standAt: { x: 875, y: 780 } },
    },
    critter: { x: 960, y: 780 },
  },
  {
    // Firefly Glen (Whisper Woods' second and last zone): the woods at night.
    id: 'firefly-glen',
    worldId: 'woods',
    zoneId: 'firefly-glen',
    texture: 'lantern.place.firefly-glen',
    file: 'places/firefly-glen.webp',
    floor: { x: 70, y: 655, width: GAME_WIDTH - 140, height: 155 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 745 },
    wayBack: { x: 165, y: 425, width: 152, height: 300, standAt: { x: 147, y: 760 }, show: gap(104, 240, 285, 574) },
    // Locked in, with no arch there: beside the door that leads to the room before.
    enterLeft: { x: 320, y: 745 },
    arch: arch(304, 638, 456, 780),
    spots: {
      // The chunky glass mason jar glowing with firefly light specks on a mossy stump.
      'firefly-numbers': { x: 430, y: 457, width: 160, height: 189, standAt: { x: 456, y: 780 } },
      // The chunky wooden clipboard with blank cream felt paper and pencil on a mossy stump.
      'scavenger-list': { x: 805, y: 415, width: 220, height: 265, standAt: { x: 805, y: 780 } },
    },
    critter: { x: 980, y: 785 },
  },
  CLOUD_MEADOW_SKY,
  {
    // Music Pond (Cloud Meadow's second zone): a quiet pond clearing at dusk.
    id: 'music-pond',
    worldId: 'calm',
    zoneId: 'music-pond',
    texture: 'lantern.place.music-pond',
    file: 'places/music-pond.webp',
    floor: { x: 110, y: 595, width: GAME_WIDTH - 220, height: 205 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 715 },
    wayBack: { x: 154, y: 459, width: 224, height: 196, standAt: { x: 158, y: 650 }, show: gap(72, 232, 395, 575) },
    // Locked in, with no arch there: beside the door that leads to the room before.
    enterLeft: { x: 345, y: 745 },
    arch: arch(284, 643, 440, 780),
    spots: {
      // The colourful wooden toy xylophone with two mallets on a low mossy stone.
      xylophone: { x: 392, y: 500, width: 205, height: 96, standAt: { x: 440, y: 780 } },
      // The big cream-and-peach spiral seashell on a woven cushion on a wooden stump.
      'sound-match': { x: 605, y: 472, width: 180, height: 150, standAt: { x: 605, y: 780 }, plaque: { x: 605, y: 472 } },
      // The stitched green felt plush frog-shaped toy drum on a wooden log.
      rhythm: { x: 812, y: 478, width: 175, height: 150, standAt: { x: 812, y: 780 } },
      // The soft puffy white stitched felt cloud floating low above the pond edge.
      breathing: { x: 1038, y: 486, width: 215, height: 138, standAt: { x: 1015, y: 780 } },
    },
    critter: { x: 960, y: 790 },
  },
  {
    // Christmas Living Room (christmas/main): a cosy wooden living room with a fir tree.
    id: 'christmas-living-room',
    worldId: 'christmas',
    zoneId: 'main',
    texture: 'lantern.place.christmas-living-room',
    file: 'places/christmas-living-room.webp',
    floor: { x: 70, y: 585, width: GAME_WIDTH - 140, height: 215 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 700 },
    wayBack: { x: 115, y: 380, width: 170, height: 320, standAt: { x: 135, y: 720 } },
    wayOn: { x: 1068, y: 380, width: 170, height: 320, standAt: { x: 1045, y: 720 }, show: gap(1022, 1135, 235, 520) },
    spots: {
      // The plush green fir tree with warm golden fairy lights in a round wooden stand.
      tree: { x: 390, y: 350, width: 190, height: 350, standAt: { x: 390, y: 750 } },
      // The large berry-red and gold striped Christmas ornament on a wooden stand and stool.
      count: { x: 558, y: 425, width: 105, height: 210, standAt: { x: 558, y: 750 } },
      // The chunky green-and-cream felt Christmas present with a red bow on a low wooden table.
      presents: { x: 682, y: 440, width: 115, height: 185, standAt: { x: 682, y: 750 } },
      // The chunky curved wooden sled with red felt trim leaning on a low wooden bench.
      maze: { x: 875, y: 488, width: 135, height: 135, standAt: { x: 875, y: 785 } },
      // The plump snowman in a red scarf and cap seen outside through the right cottage window.
      coloring: { x: 800, y: 340, width: 95, height: 130, standAt: { x: 780, y: 750 } },
    },
    critter: { x: 960, y: 760 },
  },
  {
    // Gingerbread Lane (Christmas's second zone): a warm cosy wooden kitchen.
    id: 'gingerbread-lane',
    worldId: 'christmas',
    zoneId: 'gingerbread-lane',
    texture: 'lantern.place.gingerbread-lane',
    file: 'places/gingerbread-lane.webp',
    floor: { x: 70, y: 575, width: GAME_WIDTH - 140, height: 215 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 710 },
    wayBack: { x: 108, y: 392, width: 175, height: 320, standAt: { x: 130, y: 740 }, show: gap(48, 162, 258, 522) },
    wayOn: { x: 1070, y: 392, width: 175, height: 320, standAt: { x: 1040, y: 740 }, show: gap(1000, 1132, 250, 535) },
    door: 'wayOn',
    // Beside the archway back to the living room, not past the arch to the Snow Yard.
    enterLeft: { x: 235, y: 715 },
    arch: arch(462, 520, 596, 740),
    spots: {
      // The woven wicker basket filled with colourful glossy round Christmas ornaments on a low stool.
      'ornament-hunt': { x: 300, y: 460, width: 130, height: 170, standAt: { x: 300, y: 760 } },
      // The lush evergreen holiday wreath with a bright red felt bow hanging on the pantry door.
      'wreath-walk': { x: 450, y: 348, width: 145, height: 170, standAt: { x: 450, y: 788 } },
      // The big lush evergreen Christmas tree with a golden star on top in a wooden tub.
      'trim-the-tree': { x: 662, y: 372, width: 185, height: 340, standAt: { x: 662, y: 760 } },
      // The frosted gingerbread house with icing trim and gumdrops on a low wooden table.
      'gingerbread-house': { x: 855, y: 438, width: 155, height: 210, standAt: { x: 855, y: 760 } },
    },
    critter: { x: 960, y: 790 },
  },
  {
    // Snow Yard (Christmas's third and last zone): a cosy snowy back yard behind a winter cottage.
    id: 'snow-yard',
    worldId: 'christmas',
    zoneId: 'snow-yard',
    texture: 'lantern.place.snow-yard',
    file: 'places/snow-yard.webp',
    floor: { x: 70, y: 605, width: GAME_WIDTH - 140, height: 195 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 710 },
    wayBack: { x: 165, y: 345, width: 210, height: 400, standAt: { x: 185, y: 760 }, show: gap(118, 232, 150, 545) },
    // Locked in, with no arch there: beside the door that leads to the room before.
    enterLeft: { x: 320, y: 745 },
    arch: arch(320, 643, 454, 785),
    spots: {
      // The plump stitched white felt plush snow friend with a knitted green beanie and striped scarf.
      'snow-friend': { x: 460, y: 403, width: 200, height: 306, standAt: { x: 460, y: 785 } },
      // The empty wooden picture frame on a chunky wooden easel.
      'sticker-scene': { x: 800, y: 365, width: 320, height: 410, standAt: { x: 800, y: 785 } },
    },
    critter: { x: 1020, y: 790 },
  },
  {
    // Hanukkah Family Dining Room (Hanukkah's first zone): an evening family dining room.
    id: 'hanukkah-dining-room',
    worldId: 'hanukkah',
    zoneId: 'main',
    texture: 'lantern.place.hanukkah-dining-room',
    file: 'places/hanukkah-dining-room.webp',
    floor: { x: 70, y: 660, width: GAME_WIDTH - 140, height: 145 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 745 },
    wayBack: { x: 115, y: 440, width: 170, height: 400, standAt: { x: 150, y: 760 } },
    wayOn: { x: 1055, y: 442, width: 170, height: 404, standAt: { x: 1030, y: 760 }, show: gap(990, 1097, 246, 640) },
    spots: {
      // The glowing golden Hanukkah menorah on the evening window sill.
      menorah: { x: 590, y: 370, width: 165, height: 150, standAt: { x: 590, y: 735 } },
      // The chunky blue-and-gold wooden dreidel resting on a low wooden stool.
      dreidel: { x: 305, y: 480, width: 120, height: 155, standAt: { x: 305, y: 775 } },
      // The plate of golden potato latkes and bowl of applesauce on the dining table.
      latkes: { x: 545, y: 525, width: 195, height: 100, standAt: { x: 520, y: 785 } },
      // The colourful crayons and blank drawing paper on the dining table.
      coloring: { x: 780, y: 530, width: 220, height: 90, standAt: { x: 780, y: 790 } },
    },
    critter: { x: 920, y: 775 },
  },
  {
    // Kwanzaa Family Room (kwanzaa/main): a warm timber family room with woven banners.
    id: 'kwanzaa-family-room',
    worldId: 'kwanzaa',
    zoneId: 'main',
    texture: 'lantern.place.kwanzaa-family-room',
    file: 'places/kwanzaa-family-room.webp',
    floor: { x: 70, y: 600, width: GAME_WIDTH - 140, height: 200 },
    guideScale: [0.56, 0.7],
    start: { x: 590, y: 710 },
    wayBack: { x: 115, y: 390, width: 190, height: 340, standAt: { x: 130, y: 760 } },
    wayOn: { x: 1070, y: 390, width: 180, height: 340, standAt: { x: 1050, y: 760 }, show: gap(1040, 1135, 255, 545) },
    door: 'wayOn',
    arch: arch(300, 638, 435, 770),
    spots: {
      // The chunky wooden kinara with seven lit candles (three red, one black, three green).
      kinara: { x: 368, y: 420, width: 175, height: 155, standAt: { x: 435, y: 770 } },
      // The woven harvest basket of crops (mazao) on a low wooden stool.
      harvest: { x: 538, y: 445, width: 130, height: 125, standAt: { x: 538, y: 770 } },
      // The woven straw mkeka mat with crimson, black and green stripes on a low bench.
      pattern: { x: 725, y: 505, width: 195, height: 105, standAt: { x: 725, y: 785 } },
      // The carved wooden unity cup (kikombe cha umoja) on a small round stool.
      coloring: { x: 902, y: 455, width: 115, height: 130, standAt: { x: 902, y: 770 } },
    },
    critter: { x: 960, y: 785 },
  },
  {
    // Dress-up House (PANT-2141): a warm room on the meadow, empty of friends.
    // Seats and props are here so the room reads as a home; friends arrive later.
    id: 'dress-up-house',
    worldId: 'house',
    zoneId: 'main',
    texture: 'lantern.place.dress-up-house',
    file: 'places/dress-up-house.webp',
    floor: { x: 70, y: 560, width: GAME_WIDTH - 140, height: 220 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 680 },
    wayBack: { x: 124, y: 372, width: 180, height: 300, standAt: { x: 170, y: 640 } },
    spots: {},
    seats: {
      bench: { x: 400, y: 430, width: 180, height: 80, standAt: { x: 400, y: 760 } },
      chair: { x: 600, y: 440, width: 90, height: 100, standAt: { x: 600, y: 760 } },
      'window-seat': { x: 800, y: 390, width: 150, height: 70, standAt: { x: 800, y: 760 } },
      'beside-toy-box': { x: 960, y: 450, width: 80, height: 80, standAt: { x: 960, y: 760 } },
    },
    props: {
      'toy-box': { x: 1080, y: 468, width: 104, height: 104, standAt: { x: 1080, y: 760 } },
      lantern: { x: 515, y: 200, width: 70, height: 80, standAt: { x: 515, y: 760 } },
      // Under the window seat, 24 px clear of the sewing basket and every other house box.
      runway: { x: 780, y: 484, width: 104, height: 88, standAt: { x: 780, y: 780 } },
      // The Plushie Salon sign (PANT-2832): on the empty wall between the lantern and the window.
      salon: { x: 650, y: 215, width: 140, height: 130, standAt: { x: 650, y: 760 } },
      outfits: { x: 270, y: 430, width: 80, height: 80, standAt: { x: 270, y: 760 } },
      // The Cozy Shop counter (PANT-2640), run by Pip from beside the toy box: on the empty wall, 24 px clear of every other box.
      atelier: { x: 1040, y: 270, width: 180, height: 140, standAt: { x: 1040, y: 760 } },
      cobbler: { x: 480, y: 310, width: 144, height: 88, standAt: { x: 480, y: 760 } },
      // The Dollhouse Decorator (PANT-2823): a little dollhouse between the salon and the shop, 24 px clear of every other box.
      dollhouse: { x: 820, y: 240, width: 100, height: 150, standAt: { x: 820, y: 760 } },
    },
    storySpots: {
      mirror: { x: 310, y: 225, width: 144, height: 200, standAt: { x: 310, y: 760 } },
      nubbin: { x: 1040, y: 600, width: 104, height: 110, standAt: { x: 1040, y: 760 } },
      'sewing-basket': { x: 860, y: 600, width: 108, height: 88, standAt: { x: 860, y: 760 } },
      'boot-tray': { x: 250, y: 600, width: 140, height: 84, standAt: { x: 250, y: 740 } },
    },
    critter: { x: 250, y: 792 },
  },
];

/**
 * Places built ahead of their art. `?place=<id>` shows one in its zone instead
 * of the zone's own place, with placeholder art for any file not painted yet.
 */
export const PREVIEW_PLACES: readonly PaintedPlace[] = [];

/** The preview place asked for in the address (`?place=<id>`), if any. */
export function previewPlaceId(search = typeof location === 'undefined' ? '' : location.search): string | null {
  return new URLSearchParams(search).get('place');
}

/** The painted place for a zone, if it has one (or the preview asked for, when it is of this zone). */
export function paintedPlace(worldId: string, zoneId: string, previewId: string | null = null): PaintedPlace | undefined {
  const here = (p: PaintedPlace): boolean => p.worldId === worldId && p.zoneId === zoneId;
  return (previewId ? PREVIEW_PLACES.find((p) => p.id === previewId && here(p)) : undefined) ?? PAINTED_PLACES.find(here);
}

/**
 * Where the sign of each game in a room stands, given the games that are in it (`roomGames` in signRooms.ts):
 * at `spots`, or, when some of the room's games are elsewhere, at `spread` for those it moves.
 */
export function spotsFor(p: PaintedPlace, games: readonly string[]): Readonly<Record<string, Hotspot>> {
  const all = Object.keys(p.spots).every((id) => games.includes(id));
  return Object.fromEntries(games.flatMap((id) => {
    const at = (all ? undefined : p.spread?.[id]) ?? p.spots[id];
    return at ? [[id, at] as const] : [];
  }));
}

/** Every thing a child can tap in a place, with a name for messages. */
export function hotspotsOf(p: PaintedPlace): { name: string; at: Hotspot }[] {
  return [
    { name: 'way back', at: p.wayBack },
    ...(p.wayOn ? [{ name: 'way on', at: p.wayOn }] : []),
    ...(p.arch ? [{ name: 'arch', at: p.arch }] : []),
    ...(p.medallion ? [{ name: 'medallion', at: p.medallion }] : []),
    ...Object.entries(p.spots).map(([id, at]) => ({ name: id, at })),
    ...Object.entries(p.seats ?? {}).map(([id, at]) => ({ name: id, at })),
    ...Object.entries(p.props ?? {}).map(([id, at]) => ({ name: id, at })),
    ...Object.entries(p.tufts ?? {}).map(([id, at]) => ({ name: id, at })),
  ];
}

/** The top bar's buttons, as boxes no star pin should sit under. */
/** The top bar's buttons and jar chips (at their widest: 999 stars, 99 hearts), as boxes no star pin should sit under. */
export const HUD_BOXES = [...(['book', 'map', 'grownUp', 'mute'] as const).map((k) => hudBox(k)), hudChipBox('stars', 3), hudChipBox('hearts', 2)].map((b) => ({ ...b, top: 0 }));

/** The guide's height (antennae included) at full size, and how big it is standing at `y` on a place's floor. */
export const GUIDE_HEIGHT = 300;

export function guideScaleAt(p: PaintedPlace, y: number): number {
  const t = Math.min(Math.max((y - p.floor.y) / p.floor.height, 0), 1);
  return p.guideScale[0] + (p.guideScale[1] - p.guideScale[0]) * t;
}

/** Everything the painted guide answers a tap on, standing at `at` in a place. */
export function guideTouchBox(p: PaintedPlace, at: Pt): Rect {
  const s = guideScaleAt(p, at.y);
  const { width, height, below } = PUPPET_TOUCH;
  return { x: at.x - (width * s) / 2, y: at.y + (below - height) * s, width: width * s, height: height * s };
}

/** Which way of a room: the painted opening on the left or on the right, or the arch on the floor. */
export type WaySpot = 'wayBack' | 'wayOn' | 'arch';

/** Where the guide stands on coming in by a way: beside it, clear of the picture in it. */
export function enterPlaceAt(p: PaintedPlace, way: WaySpot): Pt {
  if (way === 'arch' && p.arch) return p.arch.standAt;
  return way === 'wayOn' ? (p.enterRight ?? { x: 905, y: 690 }) : (p.enterLeft ?? { x: 275, y: 690 });
}

/** Every spot the guide comes to rest on by itself in a place: at the start, on coming in from either side, and at each thing. */
export function standingSpots(p: PaintedPlace): { name: string; at: Pt }[] {
  const left = enterPlaceAt(p, 'wayBack');
  return [
    { name: 'start', at: p.start },
    // An arch that stands on that spot is the way he comes in by, and he stands beside it.
    { name: 'in on the left', at: p.arch && left.x > p.arch.x - p.arch.width ? p.arch.standAt : left },
    { name: 'in on the right', at: enterPlaceAt(p, 'wayOn') },
    ...hotspotsOf(p).map(({ name, at }) => ({ name, at: at.standAt })),
    ...Object.entries(p.storySpots ?? {}).map(([name, at]) => ({ name, at: at.standAt })),
  ].map(({ name, at }) => ({ name, at: clampToArea(at, p.floor) }));
}

/** The ways out of a place: its painted openings, its arch and its medallion. */
export function waysOf(p: PaintedPlace): { name: string; at: Hotspot }[] {
  return hotspotsOf(p).filter(({ at }) => at === p.wayBack || at === p.wayOn || at === p.arch || at === p.medallion);
}
