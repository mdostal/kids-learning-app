import { Palette } from './palette';

/** Scene keys used by Phaser. Kept here so logic and tests don't need Phaser. */
export const SceneKey = {
  Boot: 'boot',
  Hub: 'hub',
  World: 'world',
  Ui: 'ui',
} as const;
export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

/** A decoration from docs/art placed in a scene, in design pixels (x, y is the bottom centre). */
export interface Prop {
  art: 'tree' | 'bush' | 'flower';
  x: number;
  y: number;
  scale?: number;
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
  /** Spoken lines (content/lines ids). */
  arriveLine: string;
  starLine: string;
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
    arriveLine: 'worlds.stub.arrive',
    starLine: 'worlds.stub.star',
  },
];

export function findWorld(id: string): WorldDef | undefined {
  return WORLDS.find((w) => w.id === id);
}
