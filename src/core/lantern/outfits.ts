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
import type { Knit } from './millinery';
import { woolKey } from './wool';

export const OUTFIT_LAYERS = ['hat', 'scarf', 'mittens'] as const;
export type OutfitLayer = (typeof OUTFIT_LAYERS)[number];

export interface WornLayers {
  /** Print, fiber and up to six swatches from the loom. */
  fabric?: string;
  knit?: Knit;
  hat: boolean;
  scarf: boolean;
  mittens: boolean;
  /** Wool colours from the Cozy Shop ("0xrrggbb"), kept only for owned items (PANT-2640). */
  color?: { hat?: string; scarf?: string };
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
  return { slot, bone, z, texture: `outfit.winter.${layer === 'mittens' ? file.split('/').pop()!.replace('.webp', '') : layer}`, file, ...place };
}

/**
 * Everyone's mittens are crimson knit with cream cuffs, like the plush models' (Nubbin's, the
 * ones he gets back in Story 1, and the Dress-up House residents'). The teal pair, painted to
 * match the guide's own scarf, is Luma's alone (founder, 2026-12-20: the rabbit's are red, the
 * green ones are another character's).
 */
export const MITTEN_FILE = 'outfits/winter/mitten-red.webp';
export const OWN_MITTENS: Partial<Record<CastSkin, { texture: string; file: string }>> = {
  lantern: { texture: 'outfit.winter.mitten', file: 'outfits/winter/mitten.webp' },
};

/**
 * Winter pictures, painted once and worn by every character: a knitted bobble hat, the guide's own
 * knitted scarf, and a pair of mittens (one is the other mirrored, thumbs inward).
 */
export const WINTER_MOUNTS: readonly LayerMount[] = [
  mount('hat', 'hat', 'head', 12, 'outfits/winter/hat.webp', { x: 0, y: -84, ox: 0.5, oy: 0.86 }),
  mount('scarf', 'scarf', 'scarf', 6, 'outfits/winter/scarf.webp', { x: 0, y: -49, ox: 0.5, oy: 0.34 }),
  { ...mount('mittens', 'mittenL', 'armL', 8, MITTEN_FILE, { x: 6, y: 34, ox: 0.5, oy: 0.3 }), flip: true },
  mount('mittens', 'mittenR', 'armR', 8, MITTEN_FILE, { x: -6, y: 34, ox: 0.5, oy: 0.3 }),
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

/** The layers as worn by a skin with no mitten picture: hat and scarf only. */
export function withoutMittens(worn: WornLayers): WornLayers {
  return worn.mittens ? { ...worn, mittens: false } : worn;
}

/**
 * The next layer swap a tap in the Dress-up House makes. `plush` is true when the walker is a plush model;
 * `mittens` is false for a skin with no mitten picture (plushHasMittens), whose cycle then leaves mittens out,
 * so every tap changes what the child sees.
 */
export function swapLayers(worn: WornLayers, plush = false, mittens = true): WornLayers {
  const full = plush ? PLUSH_CYCLE : CYCLE;
  const cycle = mittens ? full : full.map(withoutMittens).filter((c, i, all) => all.findIndex((d) => sameWorn(c, d)) === i);
  const now = mittens ? worn : withoutMittens(worn);
  const i = cycle.findIndex((c) => sameWorn(c, now));
  const next = { ...(cycle[(i + 1) % cycle.length] ?? cycle[0]!) };
  if (worn.fabric) next.fabric = worn.fabric;
  if (worn.knit) next.knit = worn.knit;
  return worn.color ? { ...next, color: { ...worn.color } } : next;
}

export function wornLabel(worn: WornLayers): string {
  const on = OUTFIT_LAYERS.filter((layer) => worn[layer]);
  return on.length ? on.join(',') : 'none';
}

export const fabricKey = (skin: string) => 'loom.hat.' + skin;

function attachment(m: LayerMount, texture = m.texture): Attachment {
  return { texture, x: m.x, y: m.y, ox: m.ox, oy: m.oy, sx: m.flip ? -S : S, sy: S, rot: 0 };
}

/** The picture each worn layer uses: a Cozy Shop colour has its own copy (src/core/lantern/wool.ts). */
export function wornTextures(worn: WornLayers): { base: string; key: string; color: string }[] {
  const out: { base: string; key: string; color: string }[] = [];
  for (const m of WINTER_MOUNTS) {
    const layer = layerOf(m);
    const color = layer === 'mittens' ? undefined : worn.color?.[layer];
    if (worn[layer] && color && !out.some((t) => t.base === m.texture)) out.push({ base: m.texture, key: woolKey(m.texture, color), color });
  }
  return out;
}

/** The picture a mount uses on a skin: its own mittens where it has them (OWN_MITTENS). */
export function mountTexture(m: LayerMount, skin: string): string {
  return layerOf(m) === 'mittens' ? (OWN_MITTENS[skin as CastSkin]?.texture ?? m.texture) : m.texture;
}

/**
 * Put the worn layers on a puppet. The same mounts fit every skin. A colour's picture is used only once
 * it exists (`hasTexture`; scenes paint it first, src/scenes/lantern/wool.ts), so a missing one shows the plain wool.
 */
export function dressPuppet(puppet: Puppet, worn: WornLayers, hasTexture: (key: string) => boolean = () => false): void {
  for (const m of WINTER_MOUNTS) {
    const layer = layerOf(m);
    const color = layer === 'mittens' ? undefined : worn.color?.[layer];
    const print = layer === 'hat' && worn.fabric ? fabricKey(puppet.skin) : undefined;
    const key = print ?? (color ? woolKey(m.texture, color) : m.texture);
    puppet.setCover(m.slot, worn[layer] ? attachment(m, (print || color) && hasTexture(key) ? key : mountTexture(m, puppet.skin)) : null);
  }
}
