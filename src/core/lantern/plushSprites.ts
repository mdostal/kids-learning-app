/**
 * Cohesive 3D plushie sprite-atlas definitions & pose selector.
 *
 * Replaces the legacy 10-part chroma-sliced cut-out rig for plushie skins
 * (Lantern Hero + Lantern Kin townsfolk) with a single unified 4x2 WebP sprite
 * sheet per character driven by continuous Phaser squash-and-stretch, idle
 * breathing, seeded blinking, walk cadence, north-facing back-walk, and drag
 * inertia sway.
 *
 * Frame layout (4 cols x 2 rows, each cell 256x320, feet anchored at y=308):
 *   0: idle      — front-facing idle standing pose
 *   1: walkA     — 3/4 right-facing walk stride A
 *   2: walkB     — 3/4 right-facing walk stride B (fluttering scarf)
 *   3: cheer     — joyful cheer hop (Option A has ^‿^ happy squint!)
 *   4: dangle    — playful picked-up dangling pose
 *   5: walkBack  — 3/4 back-right walking pose (scarf knot & pom-pom tail)
 *   6: talk      — front-facing waving & talking pose
 *   7: blink     — cozy giggling blink pose
 */
import type { CastSkin } from '../../lantern/rig';
import { withoutMittens, type WornLayers } from './outfits';
import { BOUNCE_CROUCH, BOUNCE_PROFILES, stretchAt } from './bounce';
import {
  PLUSH_HAT_ANCHORS,
  PLUSH_HAT_ART,
  PLUSH_OVER_HAT_FILE,
  PLUSH_SEAT_HAT_ANCHORS,
  PLUSH_WALK_HAT_ANCHORS,
  type PlushHatAnchor,
} from './plushAnchors';
import { strideLift, WALK_LEAN_DEG } from './stride';

export const PLUSH_FRAME = {
  idle: 0,
  walkA: 1,
  walkB: 2,
  cheer: 3,
  dangle: 4,
  walkBack: 5,
  talk: 6,
  blink: 7,
} as const;

export type PlushFrameName = keyof typeof PLUSH_FRAME;

export const PLUSH_CELL = {
  width: 256,
  height: 320,
  /** Foot baseline inside the 320 px cell (normalized originY = 308 / 320). */
  footY: 308,
  originX: 0.5,
  originY: 308 / 320,
  /** Scale from atlas texels to round-creature art px (character ~280 art px tall). */
  artScale: 0.98,
} as const;

export type PlushPersonality = 'curious' | 'peppy';
export type PlushVariantName = 'mittens' | 'winter' | 'boots';

export interface PlushVariantAsset {
  readonly key: string;
  readonly file: string;
}

/**
 * A skin's sled seat frames (founder 12-20: sitting on the sled, legs whole, not cut off): a one-row
 * atlas of 256x320 cells with the seat on footY 308, one cell per look in `looks` (null = base model).
 * Built by `tools/lantern/plush/build_plush_atlases.py --seat` from art/characters/<id>/seat/.
 */
export interface PlushSeatAsset {
  readonly key: string;
  readonly file: string;
  readonly looks: readonly (PlushVariantName | null)[];
}

export interface PlushWalkStripAsset {
  readonly key: string;
  readonly file: string;
  /** Number of horizontal walk frames in the strip (each PLUSH_CELL.width x PLUSH_CELL.height). */
  readonly frames: number;
}

export interface PlushSkinSpec {
  readonly skin: CastSkin;
  readonly key: string;
  /** Path relative to public/assets/lantern/. */
  readonly file: string;
  /** True for Lantern Kin who cast a warm golden lantern snow pool beneath their feet. */
  readonly hasLanternGlow: boolean;
  /** Warm ground-glow color tint (hex number) under this character's feet when glowing. */
  readonly glowColor: number;
  /** Distinct movement personality: Option B ('curious') vs Option A ('peppy' ^‿^ hop). */
  readonly personality: PlushPersonality;
  /** Hop height during cheer (art px). */
  readonly cheerHopPx: number;
  /** Vertical bounce amplitude per stride while walking (art px). */
  readonly walkBouncePx: number;
  /** Stride cycles per second. */
  readonly walkRate: number;
  /** Optional alternate full-body plushie models wearing found gear (mittens, snow boots, winter set). */
  readonly variants?: Readonly<Partial<Record<PlushVariantName, PlushVariantAsset>>>;
  /** Optional smooth multi-frame horizontal walk strip (used in rich quality mode for fluid stride motion). */
  readonly walkStrip?: PlushWalkStripAsset;
  /** Sled seat nudge in art px for round versus tall bodies (PANT-2632 plan §5); default 0, 0. */
  readonly seatNudge?: { readonly dx: number; readonly dy: number };
  /** Seated sled frames (every skin has them, for each look it can ride in); without them, or if the atlas fails to load, the ride uses SEAT_FALLBACK (the cropped idle frame). */
  readonly seat?: PlushSeatAsset;
  /** Hat fit per seat cell, measured like hatAnchor (PLUSH_SEAT_HAT_ANCHORS); null for a look that never wears the Dress-up hat. */
  readonly seatHatAnchor?: readonly (PlushHatAnchor | null)[];
  /** Hat fit per walk strip frame (PLUSH_WALK_HAT_ANCHORS), when the skin has a walk strip. */
  readonly walkHatAnchor?: readonly PlushHatAnchor[];
  /**
   * Where the Dress-up hat sits per frame (8 entries, atlas cell px relative to the foot origin): the brim
   * line, the head's width there, skull top and eye line, and what pokes out over the hat. Measured from
   * the atlas by tools/lantern/plush/hat_fit.py, so the hat fits each head instead of one fixed size.
   */
  readonly hatAnchor: readonly PlushHatAnchor[];
}

const SKINS: readonly Omit<PlushSkinSpec, 'hatAnchor' | 'seatHatAnchor' | 'walkHatAnchor'>[] = [
  {
    skin: 'lantern',
    key: 'lantern.plush.lantern',
    file: 'plush/lantern.webp',
    seat: { key: 'lantern.plush.lantern.seat', file: 'plush/lantern-seat.webp', looks: [null] },
    walkStrip: { key: 'lantern.plush.lantern.walk', file: 'plush/lantern-walk.webp', frames: 4 },
    hasLanternGlow: true,
    glowColor: 0xffcf70,
    personality: 'curious',
    cheerHopPx: 26,
    walkBouncePx: 4,
    walkRate: 2.8,
  },
  {
    skin: 'wick',
    key: 'lantern.plush.wick',
    file: 'plush/wick.webp',
    seat: { key: 'lantern.plush.wick.seat', file: 'plush/wick-seat.webp', looks: [null] },
    hasLanternGlow: true,
    glowColor: 0xffbe68,
    personality: 'peppy',
    cheerHopPx: 38,
    walkBouncePx: 5.5,
    walkRate: 3.1,
  },
  {
    skin: 'glim',
    key: 'lantern.plush.glim',
    file: 'plush/glim.webp',
    seat: { key: 'lantern.plush.glim.seat', file: 'plush/glim-seat.webp', looks: [null] },
    hasLanternGlow: true,
    glowColor: 0xffe082,
    personality: 'peppy',
    cheerHopPx: 34,
    walkBouncePx: 5,
    walkRate: 3.0,
  },
  {
    skin: 'pipkin',
    key: 'lantern.plush.pipkin',
    file: 'plush/pipkin.webp',
    seat: { key: 'lantern.plush.pipkin.seat', file: 'plush/pipkin-seat.webp', looks: [null] },
    hasLanternGlow: true,
    glowColor: 0xffc878,
    personality: 'curious',
    cheerHopPx: 28,
    walkBouncePx: 4.5,
    walkRate: 2.9,
  },
  {
    skin: 'nubbin',
    key: 'lantern.plush.nubbin',
    file: 'plush/nubbin.webp',
    hasLanternGlow: false,
    glowColor: 0xffcf70,
    personality: 'peppy',
    cheerHopPx: 36,
    walkBouncePx: 6,
    walkRate: 3.1,
    variants: {
      mittens: { key: 'lantern.plush.nubbin.mittens', file: 'plush/nubbin-mittens.webp' },
      winter: { key: 'lantern.plush.nubbin.winter', file: 'plush/nubbin-winter.webp' },
    },
    seat: { key: 'lantern.plush.nubbin.seat', file: 'plush/nubbin-seat.webp', looks: [null, 'mittens', 'winter'] },
  },
  {
    skin: 'bramble',
    key: 'lantern.plush.bramble',
    file: 'plush/bramble.webp',
    seat: { key: 'lantern.plush.bramble.seat', file: 'plush/bramble-seat.webp', looks: [null] },
    hasLanternGlow: false,
    glowColor: 0xffcf70,
    personality: 'curious',
    cheerHopPx: 30,
    walkBouncePx: 5,
    walkRate: 3.0,
    variants: {
      boots: { key: 'lantern.plush.bramble.boots', file: 'plush/bramble-boots.webp' },
    },
  },
  {
    skin: 'panda',
    key: 'lantern.plush.panda',
    file: 'plush/panda.webp',
    seat: { key: 'lantern.plush.panda.seat', file: 'plush/panda-seat.webp', looks: [null] },
    hasLanternGlow: false,
    glowColor: 0xffdf80,
    personality: 'peppy',
    cheerHopPx: 40,
    walkBouncePx: 5.5,
    walkRate: 3.1,
  },
  {
    skin: 'ember',
    key: 'lantern.plush.ember',
    file: 'plush/ember.webp',
    seat: { key: 'lantern.plush.ember.seat', file: 'plush/ember-seat.webp', looks: [null] },
    hasLanternGlow: true,
    glowColor: 0xff9b4a,
    personality: 'curious',
    cheerHopPx: 34,
    walkBouncePx: 5,
    walkRate: 2.95,
  },
  {
    skin: 'puff',
    key: 'lantern.plush.puff',
    file: 'plush/puff.webp',
    seat: { key: 'lantern.plush.puff.seat', file: 'plush/puff-seat.webp', looks: [null, 'mittens', 'winter'] },
    variants: {
      mittens: { key: 'lantern.plush.puff.mittens', file: 'plush/puff-mittens.webp' },
      winter: { key: 'lantern.plush.puff.winter', file: 'plush/puff-winter.webp' },
    },
    hasLanternGlow: false,
    glowColor: 0xb8e2ff,
    personality: 'peppy',
    cheerHopPx: 35,
    walkBouncePx: 5,
    walkRate: 2.9,
  },
  {
    skin: 'sprout',
    key: 'lantern.plush.sprout',
    file: 'plush/sprout.webp',
    seat: { key: 'lantern.plush.sprout.seat', file: 'plush/sprout-seat.webp', looks: [null, 'mittens', 'winter'] },
    variants: {
      mittens: { key: 'lantern.plush.sprout.mittens', file: 'plush/sprout-mittens.webp' },
      winter: { key: 'lantern.plush.sprout.winter', file: 'plush/sprout-winter.webp' },
    },
    hasLanternGlow: false,
    glowColor: 0xaef0c8,
    personality: 'curious',
    cheerHopPx: 30,
    walkBouncePx: 4.5,
    walkRate: 3.0,
  },
  {
    skin: 'plum',
    key: 'lantern.plush.plum',
    file: 'plush/plum.webp',
    seat: { key: 'lantern.plush.plum.seat', file: 'plush/plum-seat.webp', looks: [null, 'mittens', 'winter'] },
    variants: {
      mittens: { key: 'lantern.plush.plum.mittens', file: 'plush/plum-mittens.webp' },
      winter: { key: 'lantern.plush.plum.winter', file: 'plush/plum-winter.webp' },
    },
    hasLanternGlow: false,
    glowColor: 0xd8c2ff,
    personality: 'peppy',
    cheerHopPx: 32,
    walkBouncePx: 5,
    walkRate: 2.85,
  },
  {
    skin: 'pip',
    key: 'lantern.plush.pip',
    file: 'plush/pip.webp',
    seat: { key: 'lantern.plush.pip.seat', file: 'plush/pip-seat.webp', looks: [null, 'mittens', 'winter'] },
    variants: {
      mittens: { key: 'lantern.plush.pip.mittens', file: 'plush/pip-mittens.webp' },
      winter: { key: 'lantern.plush.pip.winter', file: 'plush/pip-winter.webp' },
    },
    hasLanternGlow: false,
    glowColor: 0xffc6b8,
    personality: 'peppy',
    cheerHopPx: 34,
    walkBouncePx: 5.5,
    walkRate: 3.15,
  },
] as const;

export const PLUSH_SKINS: readonly PlushSkinSpec[] = SKINS.map((spec) => ({
  ...spec,
  hatAnchor: PLUSH_HAT_ANCHORS[spec.skin] ?? [],
  ...(spec.seat ? { seatHatAnchor: PLUSH_SEAT_HAT_ANCHORS[spec.skin] ?? [] } : {}),
  ...(spec.walkStrip ? { walkHatAnchor: PLUSH_WALK_HAT_ANCHORS[spec.skin] ?? [] } : {}),
}));

/** The over-hat atlas: antennae, ears and horns cut from the plush cells, drawn over the Dress-up hat. */
export const PLUSH_OVER_HAT_ASSET = { key: 'lantern.plush.over-hat', file: PLUSH_OVER_HAT_FILE } as const;

/** Every plushie spritesheet file (base skins + wearable gear variants) for asset preloading. */
export const ALL_PLUSH_FILES: readonly PlushVariantAsset[] = PLUSH_SKINS.flatMap((spec) => [
  { key: spec.key, file: spec.file },
  ...Object.values(spec.variants ?? {}).filter((v): v is PlushVariantAsset => v !== undefined),
]);

/** Optional smooth multi-frame horizontal walk strips (loaded alongside base atlases for rich-tier smooth motion). */
export const PLUSH_WALK_STRIPS: readonly PlushWalkStripAsset[] = PLUSH_SKINS.map((s) => s.walkStrip).filter(
  (w): w is PlushWalkStripAsset => w !== undefined,
);

/** Every sled seat atlas (one per skin that has seated art), loaded with the plush atlases. */
export const PLUSH_SEAT_ATLASES: readonly PlushSeatAsset[] = PLUSH_SKINS.map((s) => s.seat).filter(
  (a): a is PlushSeatAsset => a !== undefined,
);

/**
 * The seat cell for the look a plush wears (base, mittens or winter), or undefined when the skin has
 * no seated art for that look (the ride then falls back to the cropped idle frame).
 */
export function plushSeatFrame(spec: PlushSkinSpec, look: PlushVariantName | null): number | undefined {
  const i = spec.seat?.looks.indexOf(look) ?? -1;
  return i >= 0 ? i : undefined;
}

/** The look (variant) a texture key is for: the base model, or one of the skin's gear variants. */
export function plushLookOfKey(spec: PlushSkinSpec, key: string): PlushVariantName | null {
  for (const [name, v] of Object.entries(spec.variants ?? {})) if (v?.key === key) return name as PlushVariantName;
  return null;
}

/** Map distance-driven stride phase (radians, 2π = full left+right cycle) onto a multi-frame walk strip. */
export function smoothWalkFrame(phase: number, frames: number): number {
  const count = Math.max(1, Math.floor(frames));
  const twoPi = Math.PI * 2;
  const wrapped = ((phase % twoPi) + twoPi) % twoPi;
  return Math.floor((wrapped / twoPi) * count) % count;
}

const BY_SKIN = new Map<string, PlushSkinSpec>(PLUSH_SKINS.map((s) => [s.skin, s]));

export function plushSpecFor(skin: string): PlushSkinSpec | undefined {
  return BY_SKIN.get(skin);
}

export function plushTextureKey(spec: PlushSkinSpec, variant: PlushVariantName | null | undefined): string {
  if (variant && spec.variants?.[variant]) return spec.variants[variant]!.key;
  return spec.key;
}

/**
 * The worn-gear model a plush shows for the Dress-up layers it wears: the full winter set (hat, scarf and
 * mittens knitted on) or mittens, when that skin has the atlas. Gear without a variant falls back to the
 * base model (plus the anchored hat). Worn gear is part of the plush model, never a floating sticker.
 */
export function plushVariantForWorn(
  spec: PlushSkinSpec,
  worn: { readonly hat: boolean; readonly mittens: boolean },
): PlushVariantName | null {
  if (worn.hat && worn.mittens && spec.variants?.winter) return 'winter';
  if (worn.mittens && spec.variants?.mittens) return 'mittens';
  return null;
}

/**
 * True when a skin can show mittens: a plush has them only as a painted model (its mittens or winter atlas).
 * Lantern, Wick, Glim, Pipkin, Bramble, Panda and Ember have none yet, so they do not offer mittens in the
 * Dress-up House and their December outfit is the hat and scarf. A skin drawn on the rig wears the mitten pictures.
 */
export function plushHasMittens(skin: string): boolean {
  const spec = BY_SKIN.get(skin);
  return !spec || spec.variants?.mittens !== undefined || spec.variants?.winter !== undefined;
}

/** The layers a skin shows of those it is dressed in: no mittens on a plush without mitten art (plushHasMittens). */
export function wornOn(skin: string, worn: WornLayers): WornLayers {
  return plushHasMittens(skin) ? worn : withoutMittens(worn);
}

/** Hat anchor for one atlas frame, or the idle frame's anchor when that frame was not measured. */
export function plushHatAnchor(spec: PlushSkinSpec, frame: number): PlushHatAnchor | undefined {
  return spec.hatAnchor[frame] ?? spec.hatAnchor[0];
}

/** The hat's fit on one cell, in that cell's px (relative to the foot origin, y down), before the pose. */
export interface PlushHatPlacement {
  /** Hat picture px to cell px, across and down. */
  readonly scaleX: number;
  readonly scaleY: number;
  /** The hat picture's origin (its cuff line's centre), as a fraction of the picture. */
  readonly originX: number;
  readonly originY: number;
  /** The brim (cuff) width on the head. */
  readonly brimWidth: number;
  /** The hat picture is drawn down to this row (its own px): below the cuff's lip it shows the hat's inside. */
  readonly cropY: number;
  /** The brim line, the hat's top (pom-pom) and its lowest point (the cuff's front lip on the forehead). */
  readonly brimY: number;
  readonly top: number;
  readonly bottom: number;
}

/** Where the Dress-up hat goes on a cell: cuff as wide as the head (PLUSH_HAT_ART.fit), cuff line on the anchor. */
export function plushHatPlacement(anchor: PlushHatAnchor): PlushHatPlacement {
  const art = PLUSH_HAT_ART;
  const scaleX = (anchor.width * art.fit) / art.cuffWidth;
  const scaleY = scaleX * art.squash;
  return {
    scaleX,
    scaleY,
    originX: art.cuffX / art.width,
    originY: art.cuffY / art.height,
    brimWidth: art.cuffWidth * scaleX,
    cropY: art.bottomY,
    brimY: anchor.y,
    top: anchor.y - art.cuffY * scaleY,
    bottom: anchor.y + (art.bottomY - art.cuffY) * scaleY,
  };
}

/** The over-hat piece's frame name in the over-hat atlas. */
export function overHatFrame(piece: { readonly ax: number; readonly ay: number }): string {
  return `${piece.ax},${piece.ay}`;
}

export function isPlushSkin(skin: string): boolean {
  return BY_SKIN.has(skin);
}

/** 3D snowy diorama pine tree sprites placed in the main village for y-sorted foreground depth. */
export const VILLAGE_TREE_ASSETS = [
  { key: 'lantern.village.tree-spruce', file: 'village/tree-spruce.webp' },
  { key: 'lantern.village.tree-fir', file: 'village/tree-fir.webp' },
] as const;

export interface PlushPoseInput {
  readonly spec: PlushSkinSpec;
  readonly time: number;
  readonly mode: 'ground' | 'walking' | 'held' | 'flying' | 'falling' | 'bouncing';
  /** Active one-shot action clip name on the underlying Puppet, if any. */
  readonly action: string | null;
  /** Elapsed time inside the active one-shot action (seconds). */
  readonly actionTime: number;
  readonly speaking: boolean;
  /** True during a seeded blink window (from Puppet's eye slot). */
  readonly blinking: boolean;
  /** True when walking primarily north/upward away from the camera. */
  readonly walkingNorth: boolean;
  /** Horizontal world velocity (px/s) for subtle lean & dangle swing. */
  readonly vx: number;
  /** Facing direction (+1 right, -1 left). */
  readonly facing: 1 | -1;
  /** While bouncing: upward speed as a share of launch speed (1 take-off, 0 apex, -1 landing). */
  readonly bounceV?: number;
  /** While bouncing: the stretch factor `k` of the bounce profile (scaleY reaches 1 + k). */
  readonly bounceStretch?: number;
  /**
   * Distance-driven stride phase (radians, a foot plants at every multiple of π). When set it
   * replaces the clock for walking, so the frame swap, plant squash, print and foley line up.
   */
  readonly stridePhase?: number;
  /** Forward-lean amount 0…1, ramped in when a walk starts and out when it ends (default 1 walking, 0 standing). */
  readonly lean?: number;
  /** The look the plush wears (null = base model), which picks the seat cell on the sled. */
  readonly look?: PlushVariantName | null;
  /** False when the skin's seat atlas failed to load, so the sled uses the cropped fallback. Default true. */
  readonly seatArt?: boolean;
}

export interface PlushPoseResult {
  readonly frame: number;
  /** Horizontal flip multiplier (+1 right / natural, -1 mirrored left). */
  readonly flipX: 1 | -1;
  /** Additional local vertical offset in art px (negative = hop upward). */
  readonly offsetY: number;
  /** Squash-and-stretch scale multipliers around foot anchor. */
  readonly scaleX: number;
  readonly scaleY: number;
  /** Subtle body tilt / sway in radians. */
  readonly rotRad: number;
  /** Fraction of the cell to crop off the bottom (the fallback sled seat tucks the legs into the sled). */
  readonly cropBottom?: number;
  /** 'seat': `frame` is a cell of the skin's seat atlas (`spec.seat`), not of its 4x2 pose atlas. */
  readonly texture?: 'seat';
}

/**
 * Fallback sled seat until the seat atlas lands (PANT-2632 plan §5): the idle frame sunk 18 art px
 * with the bottom 22% of the cell cropped, so the sled's front lip drawn over it reads as tucked in.
 */
export const SEAT_FALLBACK = { offsetY: 18, cropBottom: 0.22, joltPx: 1.6 } as const;

/**
 * Compute the cohesive plushie sprite frame and grounded secondary motion
 * (planted footstep compression, steady forward lean, ^‿^ cheer hop, cozy sled seat,
 * land squash, and drag dangle swing).
 */
export function selectPlushPose(input: PlushPoseInput): PlushPoseResult {
  const { spec, time, mode, action, actionTime, speaking, blinking, walkingNorth, vx, facing, stridePhase, lean } = input;
  const deg = Math.PI / 180;

  // 1. Airborne: picked up / dragging / gliding down
  if (mode === 'held' || mode === 'flying' || mode === 'falling') {
    const sway = Math.max(-18, Math.min(18, -vx * 0.025)) + Math.sin(time * 7.5) * 3.5;
    const kick = Math.sin(time * 10) * 0.025;
    return {
      frame: PLUSH_FRAME.dangle,
      flipX: facing,
      offsetY: Math.sin(time * 6) * 3,
      scaleX: 1 - kick,
      scaleY: 1 + kick,
      rotRad: sway * deg,
    };
  }

  // 1b. Bouncing on a cloud tuft: stretch with speed (up or down), round at the apex,
  // arms up only when the scene marks the top of the highest bounce with 'cheer'.
  if (mode === 'bouncing') {
    const { scaleX, scaleY } = stretchAt(input.bounceStretch ?? BOUNCE_PROFILES.playful.stretch, input.bounceV ?? 0);
    return {
      frame: action === 'cheer' ? PLUSH_FRAME.cheer : blinking ? PLUSH_FRAME.blink : PLUSH_FRAME.idle,
      flipX: facing,
      offsetY: 0,
      scaleX,
      scaleY,
      rotRad: 0,
    };
  }

  // 1c. Crouch before a bounce (anticipation): squash down with the tuft.
  if (action === 'crouch') {
    return {
      frame: blinking ? PLUSH_FRAME.blink : PLUSH_FRAME.idle,
      flipX: facing,
      offsetY: BOUNCE_CROUCH.offsetY,
      scaleX: 1.05,
      scaleY: BOUNCE_CROUCH.scaleY,
      rotRad: 0,
    };
  }

  // 2. Seated riding pose (e.g. firmly perched on the wooden sled down Sled Hill)
  // The rider's tilt is the sled's (the rig turns the whole puppet), so the pose adds none.
  if (action === 'seat') {
    const jolt = Math.sin(time * 10.5) * SEAT_FALLBACK.joltPx;
    const seatFrame = input.seatArt === false ? undefined : plushSeatFrame(spec, input.look ?? null);
    if (seatFrame !== undefined) {
      // Real seated art: legs bent forward and whole, the seat on the foot baseline. No crop.
      return { texture: 'seat', frame: seatFrame, flipX: facing, offsetY: jolt, scaleX: 1, scaleY: 1, rotRad: 0 };
    }
    return {
      frame: blinking ? PLUSH_FRAME.blink : PLUSH_FRAME.idle,
      flipX: facing,
      offsetY: SEAT_FALLBACK.offsetY + jolt,
      scaleX: 1,
      scaleY: 1,
      rotRad: 0,
      cropBottom: SEAT_FALLBACK.cropBottom,
    };
  }

  // 3. Joyful cheer hop (Option A's peppy ^‿^ smile hop / Option B's sparkling cheer)
  if (action === 'cheer' && actionTime < 0.9) {
    const u = Math.max(0, Math.min(1, actionTime / 0.85));
    const arc = Math.sin(u * Math.PI);
    const stretch = arc * (spec.personality === 'peppy' ? 0.09 : 0.06);
    const tilt = Math.sin(u * Math.PI * 2) * (spec.personality === 'peppy' ? 4.2 : 2.5);
    return {
      frame: PLUSH_FRAME.cheer,
      flipX: 1,
      offsetY: -arc * spec.cheerHopPx,
      scaleX: 1 - stretch * 0.65,
      scaleY: 1 + stretch,
      rotRad: tilt * deg,
    };
  }

  // 4. Friendly wave / greeting
  if (action === 'wave' && actionTime < 0.95) {
    const u = Math.max(0, Math.min(1, actionTime / 0.95));
    const sway = Math.sin(u * Math.PI * 3) * 3.5;
    const hop = spec.personality === 'peppy' ? Math.sin(u * Math.PI) * 12 : Math.sin(u * Math.PI) * 4;
    const frame = spec.personality === 'peppy' && u > 0.35 && u < 0.72 ? PLUSH_FRAME.cheer : PLUSH_FRAME.talk;
    return {
      frame,
      flipX: 1,
      offsetY: -hop,
      scaleX: 1 - hop * 0.002,
      scaleY: 1 + hop * 0.003,
      rotRad: sway * deg,
    };
  }

  // 5. Touchdown squash-and-stretch
  if (action === 'land' && actionTime < 0.36) {
    const u = Math.max(0, Math.min(1, actionTime / 0.36));
    const sq = Math.sin(u * Math.PI) * Math.exp(-u * 1.4);
    return {
      frame: blinking ? PLUSH_FRAME.blink : PLUSH_FRAME.idle,
      flipX: 1,
      offsetY: sq * 4,
      scaleX: 1 + sq * 0.14,
      scaleY: 1 - sq * 0.12,
      rotRad: 0,
    };
  }

  // 6. Shiver (story reaction)
  if (action === 'shiver') {
    const vib = Math.sin(time * 42) * 3.2;
    return {
      frame: PLUSH_FRAME.blink,
      flipX: 1,
      offsetY: 0,
      scaleX: 0.97,
      scaleY: 1.02,
      rotRad: vib * deg,
    };
  }

  // 7. Grounded walking across the village trails (planted footfalls, zero seesaw wobble)
  if (mode === 'walking') {
    const phase = stridePhase ?? time * spec.walkRate * Math.PI * 2;
    // Planted foot-contact dwell at bottom of stride; brief gentle lift mid-stride
    const lift = strideLift(phase);
    const plant = 1 - lift;
    const squashX = 1 + plant * 0.042 - lift * 0.018;
    const squashY = 1 - plant * 0.036 + lift * 0.022;
    if (walkingNorth) {
      return {
        frame: PLUSH_FRAME.walkBack,
        flipX: facing,
        offsetY: -lift * spec.walkBouncePx,
        scaleX: squashX,
        scaleY: squashY,
        rotRad: 0,
      };
    }
    const strideFrame = Math.sin(phase) >= 0 ? PLUSH_FRAME.walkA : PLUSH_FRAME.walkB;
    return {
      frame: strideFrame,
      flipX: facing,
      offsetY: -lift * spec.walkBouncePx,
      scaleX: squashX,
      scaleY: squashY,
      // Steady gentle forward lean into the walk — never side-to-side cardboard rocking
      rotRad: facing * WALK_LEAN_DEG * (lean ?? 1) * deg,
    };
  }

  // 7. Speaking while standing still (alternates warm open-mouth wave/talk & idle)
  if (speaking) {
    const talkBeat = Math.sin(time * 13) > -0.15;
    const nod = Math.sin(time * 9) * 0.025;
    return {
      frame: talkBeat ? PLUSH_FRAME.talk : PLUSH_FRAME.idle,
      flipX: 1,
      offsetY: -Math.max(0, nod) * 40,
      scaleX: 1 - nod * 0.6,
      scaleY: 1 + nod,
      rotRad: Math.sin(time * 5.5) * 1.8 * deg,
    };
  }

  // 8. Cozy standing idle with gentle breathing & seeded giggling blink
  const breath = Math.sin(time * 2.6);
  return {
    frame: blinking ? PLUSH_FRAME.blink : PLUSH_FRAME.idle,
    flipX: 1,
    offsetY: 0,
    scaleX: 1 - breath * 0.014,
    scaleY: 1 + breath * 0.024,
    // Lean eases back to upright over LEAN_OUT_S after a walk ends
    rotRad: (Math.sin(time * 1.3) * 0.9 + facing * WALK_LEAN_DEG * (lean ?? 0)) * deg,
  };
}
