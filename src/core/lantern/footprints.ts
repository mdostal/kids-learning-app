/**
 * Living footprints: surface model, pool sizing and print placement (PANT-2632, plan §3 in
 * docs/plan/grounded-walk-footprints-occlusion-sled.md). Pure, so it can be unit tested; HomeScene
 * owns the pooled images and the tweens.
 */
import type { Pt } from './homeMap';
import type { QualityTier } from './quality';
import { snowfallAt } from './worldSnow';
import { ICE_POND } from './worldThings';

export type FootSurface = 'snow' | 'sand' | 'none';
export type PrintShape = 'dimple' | 'paw' | 'boot';

/** Map-px rect by its top-left corner. */
interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The Shell Shore beach on tile (1, 0), from the shoreline nodes `shore` … `sands`. Stands in
 * for the sand grid (`worldSurface.json`) until the surface pass of the world snow tool lands.
 */
export const SHELL_SHORE_SAND: Rect = { x: 1400, y: 540, width: 1352, height: 250 };

/**
 * The sand of the coast (ow-18), read off the painting: the desert round the oasis down to the dunes, the beach at the
 * west end of the crossing, the sandbar, the beach of the huts and the south bank. Between them lie the stepping stones.
 */
export const COAST_SAND: readonly Rect[] = [
  { x: 2752, y: -620, width: 2050, height: 600 },
  { x: 4700, y: -200, width: 480, height: 360 },
  { x: 2880, y: 640, width: 540, height: 660 },
  { x: 3940, y: 890, width: 550, height: 300 },
  { x: 4760, y: 590, width: 500, height: 840 },
  { x: 3480, y: 1440, width: 1480, height: 210 },
];

/**
 * The sand of the islands (ow-22): the beach of the bay, the beach of the pier and its way to the stage, the sand of the
 * path to the lemon trees, and what is not grass on the two islands. On the stepping stones a foot leaves nothing.
 */
export const ISLAND_SAND: readonly Rect[] = [
  { x: 5180, y: -510, width: 1850, height: 560 },
  { x: 7330, y: -530, width: 240, height: 180 },
  { x: 6080, y: 740, width: 1060, height: 420 },
  { x: 7020, y: 560, width: 120, height: 180 },
  { x: 6200, y: 1150, width: 200, height: 850 },
  { x: 7930, y: 490, width: 690, height: 110 },
  { x: 8730, y: 700, width: 160, height: 140 },
  { x: 8480, y: -260, width: 660, height: 300 },
];

/** The frozen plaza pond: ice takes no print and gets its own soft tick (Rich). */
const ICE: Rect = {
  x: ICE_POND.area.x - ICE_POND.area.width / 2,
  y: ICE_POND.area.y - ICE_POND.area.height / 2,
  width: ICE_POND.area.width,
  height: ICE_POND.area.height,
};

const inRect = (p: Pt, r: Rect): boolean => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

/** True on the frozen pond (no print, a soft ice tick instead of a crunch). */
export function onIce(p: Pt): boolean {
  return inRect(p, ICE);
}

/**
 * What a foot leaves a print in at map point `p`: snow where it lies thick enough, sand on the
 * Shell Shore beach, the coast and the islands, otherwise nothing (meadow, cobbles, wooden decks, ice and water).
 */
export function surfaceAt(p: Pt): FootSurface {
  if (onIce(p)) return 'none';
  if (snowfallAt(p) >= 0.25) return 'snow';
  if (inRect(p, SHELL_SHORE_SAND) || [...COAST_SAND, ...ISLAND_SAND].some((r) => inRect(p, r))) return 'sand';
  return 'none';
}

/**
 * Most prints per second the map can put down: hero plus buddy at the fastest walk rate
 * (Pip, 3.15 strides/s → 6.3 plants/s each).
 */
export const MAX_PRINT_RATE = 2 * 2 * 3.15;

/**
 * Pool size and fade per tier. A slot is reused after `pool / MAX_PRINT_RATE` seconds, which is
 * at least the longest fade, so a print that is still visible is never recycled (plan §3, sized
 * from the §2 cadence as the PANT-2631 review asked: Rich 56 / Lite 24).
 */
export const FOOTPRINT_TIERS: Readonly<Record<QualityTier, { readonly pool: number; readonly fadeMs: Readonly<Record<Exclude<FootSurface, 'none'>, number>> }>> = {
  rich: { pool: 56, fadeMs: { snow: 4400, sand: 3400 } },
  lite: { pool: 24, fadeMs: { snow: 1800, sand: 1400 } },
};

export const PRINT_STYLE: Readonly<Record<Exclude<FootSurface, 'none'>, { readonly color: number; readonly alpha: number }>> = {
  snow: { color: 0x6f8db8, alpha: 0.34 },
  sand: { color: 0x8b6e4e, alpha: 0.3 },
};

/** Texture size (px) of one baked print. */
export const PRINT_TEX = { width: 24, height: 14 } as const;

/** Texture key of a baked print. */
export function printTextureKey(surface: Exclude<FootSurface, 'none'>, shape: PrintShape): string {
  return `fx.print.${surface}.${shape}`;
}

/**
 * Proposed per-species print shapes (the epic's open founder question). Everyone prints the
 * shared `dimple` until the founder picks; flipping PRINT_SHAPES_BY_SPECIES on is the one-line swap.
 */
export const SPECIES_PRINT: Readonly<Record<string, PrintShape>> = {
  nubbin: 'paw',
  bramble: 'paw',
  panda: 'paw',
  puff: 'paw',
  pip: 'paw',
  lantern: 'boot',
  wick: 'boot',
  glim: 'boot',
  pipkin: 'boot',
  ember: 'boot',
  sprout: 'dimple',
  plum: 'dimple',
};
export const PRINT_SHAPES_BY_SPECIES = false;

/** The print shape a skin leaves, with gear variants (boots, winter set) printing boots. */
export function printShapeFor(skin: string, variant: string | null | undefined): PrintShape {
  if (!PRINT_SHAPES_BY_SPECIES) return 'dimple';
  if (variant === 'boots' || variant === 'winter') return 'boot';
  return SPECIES_PRINT[skin] ?? 'dimple';
}

/** How flat the 2.5D ground plane reads on screen (screen y per ground unit). */
export const GROUND_SQUASH = 0.55;

/** Where one print sits: screen offset beside the foot, rotation along the walk, and its squashed ground-plane scale. */
export function placePrint(
  x: number,
  y: number,
  foot: -1 | 1,
  vx: number,
  vy: number,
  actorScale: number,
): { x: number; y: number; rotation: number; scaleX: number; scaleY: number } {
  const moving = Math.abs(vx) + Math.abs(vy) > 1e-3;
  const rotation = moving ? Math.atan2(vy, vx) : 0;
  const c = Math.cos(rotation);
  const sn = Math.sin(rotation);
  // Lateral offset is perpendicular to the walking direction, squashed onto the 2.5D ground plane.
  const side = foot * 7 * actorScale;
  return {
    x: x - sn * side,
    y: y + 3 + c * side * GROUND_SQUASH,
    rotation,
    // Whichever print axis points up the screen is foreshortened by the ground plane.
    scaleX: actorScale * Math.hypot(c, GROUND_SQUASH * sn),
    scaleY: actorScale * Math.hypot(sn, GROUND_SQUASH * c),
  };
}
