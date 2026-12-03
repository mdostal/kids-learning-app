/**
 * Painted places in the lantern look: a zone of a world shown as the inside
 * of somewhere (a cabin, a den, a grove), with each game on a thing in the
 * picture instead of a sign on a flat field (PANT-1834).
 *
 * Pure data (no Phaser), in design pixels: the painting is drawn to fill the
 * screen, so a point here is a point on screen. A zone with no entry here
 * keeps the flat view.
 */

import { GAME_WIDTH, HUD } from '../layout';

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
  /** The way out: home (a world's first zone) or the zone before. */
  wayBack: Hotspot;
  /** The way on to the next zone, when there is one. */
  wayOn?: Hotspot;
  /** One thing per game, by the game's spot id. */
  spots: Readonly<Record<string, Hotspot>>;
  /** Where the zone's shy critter peeks up (from under the bottom edge of the screen). */
  critter: Pt;
}

/** The soft light round a thing reaches this far past it on every side. */
export const HALO_PAD = 26;

/** The star pinned to a thing's top right corner sits this far inside its box. */
export const PIN_INSET = 6;

export function pinAt(h: Hotspot): Pt {
  return h.pin ?? { x: h.x + h.width / 2 - PIN_INSET, y: h.y - h.height / 2 + PIN_INSET };
}

export const PAINTED_PLACES: readonly PaintedPlace[] = [
  {
    // Big Letters (Doodle Path's first zone): a writing cabin. Each game is a thing in the room,
    // the same thing as the sticker it gives.
    id: 'big-letters-cabin',
    worldId: 'writing',
    zoneId: 'main',
    texture: 'lantern.place.big-letters-cabin',
    file: 'places/big-letters-cabin.jpg',
    floor: { x: 70, y: 560, width: GAME_WIDTH - 140, height: 220 },
    guideScale: [0.62, 0.8],
    start: { x: 590, y: 680 },
    wayBack: { x: 124, y: 372, width: 212, height: 350, standAt: { x: 170, y: 600 } },
    wayOn: { x: 1062, y: 372, width: 188, height: 350, standAt: { x: 1050, y: 600 } },
    spots: {
      // The ladybug on the left sill.
      'warm-up-lines': { x: 400, y: 408, width: 146, height: 92, standAt: { x: 330, y: 705 }, pin: { x: 344, y: 356 } },
      // The felt sun on the wall.
      'trace-shapes': { x: 416, y: 167, width: 132, height: 132, standAt: { x: 470, y: 640 } },
      // The bunting.
      'print-upper-lines': { x: 705, y: 157, width: 360, height: 110, standAt: { x: 640, y: 620 } },
      // The kite, with the top of its tail.
      'print-upper-slants': { x: 597, y: 356, width: 96, height: 200, standAt: { x: 545, y: 705 }, pin: { x: 648, y: 268 } },
      // The felt rainbow on the right sill.
      'print-upper-curves': { x: 708, y: 413, width: 130, height: 68, standAt: { x: 760, y: 680 } },
      // The goldfish bowl.
      'trace-numbers': { x: 873, y: 405, width: 106, height: 92, standAt: { x: 900, y: 700 } },
    },
    critter: { x: 255, y: 792 },
  },
];

/** The painted place for a zone, if it has one. */
export function paintedPlace(worldId: string, zoneId: string): PaintedPlace | undefined {
  return PAINTED_PLACES.find((p) => p.worldId === worldId && p.zoneId === zoneId);
}

/** Every thing a child can tap in a place, with a name for messages. */
export function hotspotsOf(p: PaintedPlace): { name: string; at: Hotspot }[] {
  return [
    { name: 'way back', at: p.wayBack },
    ...(p.wayOn ? [{ name: 'way on', at: p.wayOn }] : []),
    ...Object.entries(p.spots).map(([id, at]) => ({ name: id, at })),
  ];
}

/** The top bar's buttons, as boxes no star pin should sit under. */
export const HUD_BOXES = [HUD.book, HUD.stars, HUD.map, HUD.grownUp, HUD.mute].map((b) => ({ left: b.x - 48, right: b.x + 48, top: 0, bottom: b.y + 48 }));

/** The guide's height (antennae included) at full size, and how big it is standing at `y` on a place's floor. */
export const GUIDE_HEIGHT = 300;

export function guideScaleAt(p: PaintedPlace, y: number): number {
  const t = Math.min(Math.max((y - p.floor.y) / p.floor.height, 0), 1);
  return p.guideScale[0] + (p.guideScale[1] - p.guideScale[0]) * t;
}
