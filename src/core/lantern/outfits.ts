/**
 * Outfit layers on the one shared body plan (docs/lantern/cast.md, "dress").
 * Hat, scarf and mittens are the same pictures for every skin, so a new
 * character gets every outfit without new art. Winter is the first seasonal
 * set; later seasons add a set, and a child's own choice is remembered on
 * the device (PANT-2145).
 */
import { CAST_SKINS, GUIDE_TEXELS, roundCreature, type CastSkin } from '../../lantern/rig';
import type { Attachment } from '../../puppet/schema';
import type { Puppet } from '../../puppet/puppet';

export const OUTFIT_LAYERS = ['hat', 'scarf', 'mittens'] as const;
export type OutfitLayer = (typeof OUTFIT_LAYERS)[number];

export interface WornLayers {
  hat: boolean;
  scarf: boolean;
  mittens: boolean;
}

/** Where one picture sits on the shared skeleton. Mittens are two mounts. */
export interface LayerMount {
  slot: string;
  bone: string;
  z: number;
  texture: string;
  file: string;
  x: number;
  y: number;
  ox: number;
  oy: number;
  /** Drawn mirrored left to right. */
  flip?: boolean;
}

export interface Outfit {
  readonly id: string;
  readonly season: 'winter';
  readonly layers: readonly OutfitLayer[];
}

const S = 1 / GUIDE_TEXELS;

function mount(layer: OutfitLayer, slot: string, bone: string, z: number, file: string, place: Pick<LayerMount, 'x' | 'y' | 'ox' | 'oy'>): LayerMount {
  return { slot, bone, z, texture: `outfit.winter.${layer === 'mittens' ? 'mitten' : layer}`, file, ...place };
}

/**
 * Winter pictures, painted once and worn by every character: a knitted bobble hat, the guide's own
 * knitted scarf, and a pair of mittens (one is the other mirrored, thumbs inward).
 */
export const WINTER_MOUNTS: readonly LayerMount[] = [
  mount('hat', 'hat', 'head', 12, 'outfits/winter/hat.png', { x: 0, y: -84, ox: 0.5, oy: 0.86 }),
  mount('scarf', 'scarf', 'scarf', 6, 'outfits/winter/scarf.png', { x: 0, y: -49, ox: 0.5, oy: 0.34 }),
  { ...mount('mittens', 'mittenL', 'armL', 8, 'outfits/winter/mitten.png', { x: 6, y: 34, ox: 0.5, oy: 0.3 }), flip: true },
  mount('mittens', 'mittenR', 'armR', 8, 'outfits/winter/mitten.png', { x: -6, y: 34, ox: 0.5, oy: 0.3 }),
];

export const OUTFITS: readonly Outfit[] = [
  { id: 'winter', season: 'winter', layers: ['hat', 'scarf', 'mittens'] },
];

/**
 * What a character wears before a child dresses it: the scarf only, as on the model sheet. The hat and
 * mittens go on in the Dress-up House.
 */
export const WINTER_WORN: WornLayers = { hat: false, scarf: true, mittens: false };

const bones = new Set(roundCreature.bones.map((b) => b.id));
const slots = new Set(roundCreature.slots.map((s) => s.id));

/** Each layer's pictures ride a bone and a slot that already exist on the shared plan. */
export function mountsOf(layer: OutfitLayer): readonly LayerMount[] {
  return WINTER_MOUNTS.filter((m) => layerOf(m) === layer);
}

function layerOf(m: LayerMount): OutfitLayer {
  if (m.slot === 'hat') return 'hat';
  if (m.slot === 'scarf') return 'scarf';
  return 'mittens';
}

export function layerMapsOntoBodyPlan(layer: OutfitLayer): boolean {
  const mounts = mountsOf(layer);
  return mounts.length > 0 && mounts.every((m) => bones.has(m.bone) && slots.has(m.slot));
}

/** Every character wears the same outfit pictures. */
export function outfitFor(skin: CastSkin): readonly Outfit[] {
  if (!isCastSkin(skin)) return [];
  return OUTFITS;
}

export function isCastSkin(id: string): id is CastSkin {
  return (CAST_SKINS as readonly string[]).includes(id);
}

export function seasonalDefault(): WornLayers {
  return { ...WINTER_WORN };
}

const CYCLE: readonly WornLayers[] = [
  { hat: true, scarf: true, mittens: true },
  { hat: false, scarf: true, mittens: true },
  { hat: true, scarf: false, mittens: true },
  { hat: true, scarf: true, mittens: false },
  { hat: false, scarf: false, mittens: false },
];

export function sameWorn(a: WornLayers, b: WornLayers): boolean {
  return OUTFIT_LAYERS.every((layer) => a[layer] === b[layer]);
}

/**
 * Plush models have the scarf knitted on, so taking it off would change nothing on screen: their cycle
 * keeps the scarf and ends on the scarf alone, as on the model sheet (PANT-2659 plan, section 4).
 */
const PLUSH_CYCLE: readonly WornLayers[] = [...CYCLE.filter((c) => c.scarf), WINTER_WORN];

/** The next layer swap a tap in the Dress-up House makes. `plush` is true when the walker is a plush model. */
export function swapLayers(worn: WornLayers, plush = false): WornLayers {
  const cycle = plush ? PLUSH_CYCLE : CYCLE;
  const i = cycle.findIndex((c) => sameWorn(c, worn));
  return { ...(cycle[(i + 1) % cycle.length] ?? cycle[0]!) };
}

export function wornLabel(worn: WornLayers): string {
  const on = OUTFIT_LAYERS.filter((layer) => worn[layer]);
  return on.length ? on.join(',') : 'none';
}

function attachment(m: LayerMount): Attachment {
  return { texture: m.texture, x: m.x, y: m.y, ox: m.ox, oy: m.oy, sx: m.flip ? -S : S, sy: S, rot: 0 };
}

/** Put the worn layers on a puppet. The same mounts fit every skin. */
export function dressPuppet(puppet: Puppet, worn: WornLayers): void {
  for (const m of WINTER_MOUNTS) {
    const on = worn[layerOf(m)];
    puppet.setCover(m.slot, on ? attachment(m) : null);
  }
}
