/**
 * Every painted file the lantern look loads, and the texture key it gets.
 *
 * Painted art is not palette-locked like docs/art; its rule is this list
 * instead. `tests/unit/lantern.test.ts` checks that every file here exists,
 * that nothing else sits in public/assets/lantern, and that each file has a
 * record of where it came from (public/assets/lantern/manifest.json).
 * Files are in the install cache like everything else: nothing is fetched
 * from a server while a child plays.
 */

import type { Critter } from '../activities/finds/everywhere';
import { HOME_MAP, HOME_PLAYS, HOME_SPOTS } from './homeMap';
import { PAINTED_PLACES, type PaintedPlace } from './places';
import { ALL_PLUSH_FILES, PLUSH_CELL, PLUSH_WALK_STRIPS, VILLAGE_TREE_ASSETS } from './plushSprites';
import { HOME_TILE_ID, WORLD_BACKDROP, WORLD_TILES } from './worldMap';
import { TREASURE_KINDS, type TreasureKind } from './worldTreasures';

export interface PaintedFile {
  key: string;
  /** Path under public/assets/lantern/. */
  file: string;
  /** When set, Phaser loads this file as a uniform grid spritesheet instead of a single image. */
  frame?: { readonly frameWidth: number; readonly frameHeight: number };
}

const LANTERN_PARTS = ['body', 'head', 'earL', 'earR', 'armL', 'armR', 'legL', 'legR', 'tail', 'scarf'] as const;
const FRIEND_PARTS = ['body', 'head', 'earL', 'earR', 'armL', 'armR', 'legL', 'legR', 'tail'] as const;
const FRIENDS_WITH_PARTS = ['nubbin', 'puff', 'sprout', 'plum', 'pip', 'bramble'] as const;
const OUTFIT_FILES = ['outfits/winter/hat.png', 'outfits/winter/scarf.png', 'outfits/winter/mitten.png'] as const;
const FACES = [
  'eye_open', 'eye_half', 'eye_closed', 'eye_happy', 'eye_wide',
  'eye_large_open', 'eye_large_half', 'eye_large_closed', 'eye_large_happy', 'eye_large_wide',
  'mouth_rest', 'mouth_A', 'mouth_E', 'mouth_O', 'mouth_M',
] as const;

/** A sign painting is a board on a post: the board (the picture) is this much of its height, from the top. */
export const SIGN_BOARD = 0.72;

export function signKey(spotId: string): string {
  return `lantern.sign.${spotId}`;
}

/** A game's painted sign on the home map (a round wooden medallion, signs/games/<game>.png): every game there has one. */
export function gameSignKey(activityId: string): string {
  return `lantern.gamesign.${activityId}`;
}

/**
 * The peek-a-boo critters that have a painting (critters/<art>.png). The rest
 * keep their flat picture until theirs is painted (tools/lantern/critters/).
 */
export const PAINTED_CRITTERS: readonly Critter[] = ['mouse', 'beetle', 'chick', 'mole', 'caterpillar', 'owlet', 'lizard', 'bat'];

/** The texture a critter wears in the lantern look: its painting, or the flat picture while it has none. */
export function critterKey(art: Critter): string {
  return PAINTED_CRITTERS.includes(art) ? `lantern.critter.${art}` : `critter-${art}`;
}

/** A treasure's painting on the home map (treasures/<kind>.png). The sticker book keeps the flat pictures. */
export function treasureKey(kind: TreasureKind): string {
  return `lantern.treasure.${kind}`;
}

/** Painted 18-frame Home Map interactive props spritesheet (6x3, 192x192 cells, PANT-3000). */
export const HOME_PROPS_KEY = 'lantern.props.home';
export const HOME_PROPS_CELL = { frameWidth: 192, frameHeight: 192 } as const;
export const HOME_PROP_FRAME = {
  kettle: 0,
  snowdriftA: 1,
  snowdriftB: 2,
  trailBell: 3,
  cocoaMug: 4,
  dialPost: 5,
  dialSun: 6,
  dialMoon: 7,
  bridgePlank: 8,
  bridgeIcicle: 9,
  xyloLog: 10,
  acorn: 11,
  pineTuft: 12,
  hollowStump: 13,
  teaBlanket: 14,
  lanternPostUnlit: 15,
  lanternPostLit: 16,
  bandStump: 17,
} as const;

export const LANTERN_ASSETS: readonly PaintedFile[] = [
  { key: HOME_MAP.texture, file: 'worlds/winter-isometric-map.jpg' },
  { key: WORLD_BACKDROP.texture, file: WORLD_BACKDROP.file },
  { key: HOME_PROPS_KEY, file: 'props/home-props.webp', frame: HOME_PROPS_CELL },
  ...ALL_PLUSH_FILES.map((spec) => ({
    key: spec.key,
    file: spec.file,
    frame: { frameWidth: PLUSH_CELL.width, frameHeight: PLUSH_CELL.height },
  })),
  ...PLUSH_WALK_STRIPS.map((strip) => ({
    key: strip.key,
    file: strip.file,
    frame: { frameWidth: PLUSH_CELL.width, frameHeight: PLUSH_CELL.height },
  })),
  ...VILLAGE_TREE_ASSETS.map((tree) => ({ key: tree.key, file: tree.file })),
  ...LANTERN_PARTS.map((part) => ({ key: `lantern.${part}`, file: `characters/lantern/${part}.png` })),
  ...FRIENDS_WITH_PARTS.flatMap((id) =>
    FRIEND_PARTS.map((part) => ({ key: `${id}.${part}`, file: `characters/${id}/${part}.png` })),
  ),
  ...FACES.map((face) => ({ key: `face3d.${face}`, file: `faces/${face}.png` })),
  ...OUTFIT_FILES.map((file) => ({ key: `outfit.winter.${file.split('/').pop()!.replace('.png', '')}`, file })),
  ...HOME_SPOTS.map((spot) => ({ key: signKey(spot.id), file: `signs/${spot.id}.png` })),
  ...HOME_PLAYS.flatMap((play) => play.games.map((g) => ({ key: gameSignKey(g.activityId), file: `signs/games/${g.activityId}.png` }))),
  ...TREASURE_KINDS.map((kind) => ({ key: treasureKey(kind), file: `treasures/${kind}.png` })),
  ...PAINTED_CRITTERS.map((art) => ({ key: critterKey(art), file: `critters/${art}.png` })),
];

/** Queue a PaintedFile onto a Phaser Loader (spritesheet when `frame` is set, otherwise image). */
export function loadPaintedFile(loader: Phaser.Loader.LoaderPlugin, asset: PaintedFile): void {
  const url = LANTERN_ASSET_ROOT + asset.file;
  if (asset.frame) loader.spritesheet(asset.key, url, asset.frame);
  else loader.image(asset.key, url);
}

/** A painted place's own picture: loaded when the place opens, not at home (each is a big texture). */
export function placeAsset(place: PaintedPlace): PaintedFile {
  return { key: place.texture, file: place.file };
}

export const PLACE_ASSETS: readonly PaintedFile[] = PAINTED_PLACES.map(placeAsset);

/** Non-home world tiles: loaded at run time as the guide nears them, not preloaded at start. */
export const WORLD_TILE_ASSETS: readonly PaintedFile[] = WORLD_TILES
  .filter((tile) => tile.id !== HOME_TILE_ID)
  .map((tile) => ({ key: tile.texture, file: tile.file }));

export const LANTERN_ASSET_ROOT = 'assets/lantern/';
