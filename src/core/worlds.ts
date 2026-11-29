import { Palette } from './palette';

/** Scene keys used by Phaser. Kept here so logic and tests don't need Phaser. */
export const SceneKey = {
  Boot: 'boot',
  Hub: 'hub',
  World: 'world',
  Ui: 'ui',
  Book: 'book',
} as const;
export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

/** A decoration from docs/art placed in a scene, in design pixels (x, y is the bottom centre). */
export interface Prop {
  art: 'tree' | 'bush' | 'flower';
  x: number;
  y: number;
  scale?: number;
}

/** Art a sticker can show in the sticker book (texture keys of docs/art files). */
/** Art shown on a sticker. (No cloud: it is white, like the sticker backing.) */
export type StickerArt = 'star' | 'flower' | 'tree' | 'bush' | 'door' | 'home-door';

/**
 * A place in a world where an activity starts. Finishing it gives a star, the
 * activity's sticker, and a little surprise in the world (decorations pop in).
 */
export interface ActivitySpot {
  /** Lowercase words joined by "-"; saved on the device as "<worldId>/<id>". */
  id: string;
  /** Where the spot's star floats, in design pixels. */
  x: number;
  y: number;
  /** Where the guide stands to start it. */
  standAt: { x: number; y: number };
  sticker: StickerArt;
  /** Decorations that appear in the world once this activity is finished. */
  surprise: readonly Prop[];
}

export interface WorldDef {
  id: string;
  /** Colors from the default palette (docs/art/palette.json). */
  sky: number;
  ground: number;
  /** Glow behind this world's door in the hub, so worlds read by color, not words. */
  door: number;
  /** Where the world's door stands in the hub, in design pixels. */
  doorX: number;
  doorY: number;
  props: readonly Prop[];
  /** 3 to 6 activity spots (README Structure). */
  activities: readonly ActivitySpot[];
  /** Spoken lines (content/lines ids). */
  arriveLine: string;
  /** A new star was earned here. */
  starLine: string;
  /** Tapping a star that was already earned. */
  againLine: string;
  /** Every star in this world is found. */
  allDoneLine: string;
}

/** The line ids a world names as data (so the line tests can check them). */
export function worldLines(w: WorldDef): string[] {
  return [w.arriveLine, w.starLine, w.againLine, w.allDoneLine];
}

/** The hub uses the same default look as every world. */
export const HUB = {
  sky: Palette.sky,
  ground: Palette.grass,
  props: [
    { art: 'tree', x: 120, y: 470, scale: 0.9 },
    { art: 'tree', x: 1080, y: 455, scale: 0.75 },
    { art: 'bush', x: 330, y: 470 },
    { art: 'bush', x: 700, y: 462, scale: 0.8 },
    { art: 'flower', x: 250, y: 760 },
    { art: 'flower', x: 290, y: 775, scale: 0.8 },
    { art: 'flower', x: 1060, y: 770 },
    { art: 'flower', x: 600, y: 790, scale: 0.9 },
  ] satisfies Prop[],
} as const;

/**
 * Worlds reachable from the hub. Phase 1 adds the three holiday worlds here;
 * for now there is one stub world behind one door.
 */
export const WORLDS: readonly WorldDef[] = [
  {
    id: 'stub',
    sky: Palette.cream,
    ground: Palette.grassLight,
    door: Palette.coral,
    doorX: 940,
    doorY: 600,
    props: [
      { art: 'tree', x: 1050, y: 470, scale: 0.85 },
      { art: 'bush', x: 420, y: 466 },
      { art: 'flower', x: 560, y: 770 },
      { art: 'flower', x: 980, y: 780, scale: 0.8 },
    ],
    // Placeholder activities: tapping the star finishes it. Real activities come with the holiday worlds.
    activities: [
      {
        id: 'star-1',
        x: 480,
        y: 540,
        standAt: { x: 420, y: 650 },
        sticker: 'flower',
        surprise: [
          { art: 'flower', x: 360, y: 560, scale: 0.9 },
          { art: 'flower', x: 400, y: 575 },
        ],
      },
      {
        id: 'star-2',
        x: 760,
        y: 520,
        standAt: { x: 700, y: 640 },
        sticker: 'bush',
        surprise: [{ art: 'bush', x: 640, y: 470, scale: 0.8 }],
      },
      {
        id: 'star-3',
        x: 1000,
        y: 640,
        standAt: { x: 900, y: 720 },
        sticker: 'tree',
        surprise: [{ art: 'tree', x: 820, y: 455, scale: 0.6 }],
      },
    ],
    arriveLine: 'worlds.stub.arrive',
    starLine: 'worlds.stub.star',
    againLine: 'worlds.stub.again',
    allDoneLine: 'worlds.stub.all',
  },
];

export interface StickerSlot {
  worldId: string;
  activityId: string;
  art: StickerArt;
}

/** Every sticker the book has room for: one per activity, world by world. */
export function stickerSlots(worlds: readonly WorldDef[] = WORLDS): StickerSlot[] {
  return worlds.flatMap((w) => w.activities.map((a) => ({ worldId: w.id, activityId: a.id, art: a.sticker })));
}

export function findWorld(id: string): WorldDef | undefined {
  return WORLDS.find((w) => w.id === id);
}
