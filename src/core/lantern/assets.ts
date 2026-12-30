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
import { FOOTBRIDGE_ART } from './footbridge';
import SLED_ART from './sledArt.json' with { type: 'json' };
import { HOME_MAP, HOME_PLAYS, HOME_SPOTS } from './homeMap';
import { ARCH_FRAME, archPictureOf, PAINTED_PLACES, type PaintedPlace } from './places';
import { ALL_PLUSH_FILES, PLUSH_CELL, PLUSH_OVER_HAT_ASSET, PLUSH_SEAT_ATLASES, PLUSH_WALK_STRIPS, VILLAGE_TREE_ASSETS } from './plushSprites';
import SOUTH_THINGS from './southThings.json' with { type: 'json' };
import { HOME_TILE_ID, WORLD_BACKDROP, WORLD_TILES } from './worldMap';
import { TOYLAND_KEY, TOYLAND_SHEET } from './toyland';
import { TREASURE_KINDS, type TreasureKind } from './worldTreasures';

export interface PaintedFile {
  key: string;
  /** Path under public/assets/lantern/. */
  file: string;
  /** When set, Phaser loads this file as a uniform grid spritesheet instead of a single image. */
  frame?: { readonly frameWidth: number; readonly frameHeight: number };
}

const OUTFIT_FILES = ['outfits/winter/hat.webp', 'outfits/winter/scarf.webp', 'outfits/winter/mitten.webp', 'outfits/winter/mitten-red.webp'] as const;
/** A sign painting is a board on a post: the board (the picture) is this much of its height, from the top. */
export const SIGN_BOARD = 0.72;

export function signKey(spotId: string): string {
  return `lantern.sign.${spotId}`;
}

/** A game's painted sign on the home map (a round wooden medallion, signs/games/<game>.webp): every game there has one. */
export function gameSignKey(activityId: string): string {
  return `lantern.gamesign.${activityId}`;
}

/**
 * The peek-a-boo critters that have a painting (critters/<art>.webp). The rest
 * keep their flat picture until theirs is painted (tools/lantern/critters/).
 */
export const PAINTED_CRITTERS: readonly Critter[] = ['mouse', 'beetle', 'chick', 'mole', 'caterpillar', 'owlet', 'lizard', 'bat'];

/** The texture a critter wears in the lantern look: its painting, or the flat picture while it has none. */
export function critterKey(art: Critter): string {
  return PAINTED_CRITTERS.includes(art) ? `lantern.critter.${art}` : `critter-${art}`;
}

/** A treasure's painting on the home map (treasures/<kind>.webp). The sticker book keeps the flat pictures. */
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

/**
 * The painted Frosted Chime Footbridge: one picture of the whole bridge (deck, rails and front beam),
 * cut by tools/lantern/footbridge/build.py; src/core/lantern/footbridge.ts lays it along its trail.
 */
export const FOOTBRIDGE_KEY = 'lantern.props.footbridge';

/**
 * The painted Sled Hill sled, one picture for the hill's sled and the cocoa delivery's tow sled, and
 * the patch of bare snow that paints the map's own small sled out (both made by
 * tools/lantern/sled/build.py; src/core/lantern/sledRig.ts has the sled's deck and sizes).
 */
export const SLED_KEY = 'lantern.props.sled';
export const SLED_BARE_KEY = 'lantern.props.sled-hill-snow';

/** The school bell and the pond's ducks, cut out of the painting to move when tapped (tools/lantern/south/build.py). */
export const SOUTH_THINGS_KEY = 'lantern.props.south-things';

/**
 * Painted story props (story/props.webp, 8x3, 224x224 cells): the soup story's wash tub, pot, soup
 * and turnips, the shell story's mounds, crab and shells, the button story's things, the errand
 * keepsakes and the firefly errand's hedgehog. Painted and packed by tools/lantern/story/ (frame order: art/story/picks.json, the
 * same as here). `storyPicture` draws them; the code drawings stay as the fallback.
 */
export const STORY_PROPS_KEY = 'lantern.story.props';
export const STORY_PROPS_CELL = { frameWidth: 224, frameHeight: 224 } as const;
export const STORY_PROP_FRAME = {
  barrel: 0,
  pot: 1,
  potOpen: 2,
  bowl: 3,
  ladle: 4,
  muddy: 5,
  clean: 6,
  basket: 7,
  mound: 8,
  spiral: 9,
  crab: 10,
  snug: 11,
  button: 12,
  vest: 13,
  boots: 14,
  snow: 15,
  mirror: 16,
  sewing: 17,
  'firefly-lantern': 18,
  'tea-set': 19,
  'lantern-post': 20,
  hedgehog: 21,
} as const;

/** An errand keepsake's painted frame in the story props (`lantern.sticker.tea-set` -> `tea-set`), if it has one. */
export function keepsakeFrame(keepsakeKey: string): number | undefined {
  const id = keepsakeKey.replace(/^lantern\.sticker\./, '');
  return id !== keepsakeKey && id in STORY_PROP_FRAME ? STORY_PROP_FRAME[id as keyof typeof STORY_PROP_FRAME] : undefined;
}

export const LANTERN_ASSETS: readonly PaintedFile[] = [
  { key: HOME_MAP.texture, file: 'worlds/winter-isometric-map.jpg' },
  { key: WORLD_BACKDROP.texture, file: WORLD_BACKDROP.file },
  { key: HOME_PROPS_KEY, file: 'props/home-props.webp', frame: HOME_PROPS_CELL },
  { key: FOOTBRIDGE_KEY, file: FOOTBRIDGE_ART.file },
  { key: SLED_KEY, file: SLED_ART.file },
  { key: SLED_BARE_KEY, file: SLED_ART.bare.file },
  { key: SOUTH_THINGS_KEY, file: SOUTH_THINGS.file },
  { key: 'lantern.props.door-thresholds', file: 'props/door-thresholds.webp', frame: { frameWidth: 320, frameHeight: 320 } },
  // Toy Land: the painted toys cut out of the map tiles (tools/lantern/toyland/build.py, src/core/lantern/toyland.ts).
  { key: TOYLAND_KEY, file: TOYLAND_SHEET.file, frame: { frameWidth: TOYLAND_SHEET.cell, frameHeight: TOYLAND_SHEET.cell } },
  { key: 'lantern.story.star', file: 'story/star.webp' },
  { key: STORY_PROPS_KEY, file: 'story/props.webp', frame: STORY_PROPS_CELL },
  { key: 'lantern.sticker.star-kite', file: 'sticker/star-kite.webp' },
  { key: 'lantern.place.cloud-meadow.rainbow-kite', file: 'places/cloud-meadow/rainbow-kite.webp' },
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
  // Seated sled frames (one cell per look), used instead of the cropped idle frame on the sled.
  ...PLUSH_SEAT_ATLASES.map((seat) => ({
    key: seat.key,
    file: seat.file,
    frame: { frameWidth: PLUSH_CELL.width, frameHeight: PLUSH_CELL.height },
  })),
  // Antennae, ears and horns drawn over the Dress-up hat (frames are cut from it at runtime).
  { key: PLUSH_OVER_HAT_ASSET.key, file: PLUSH_OVER_HAT_ASSET.file },
  ...VILLAGE_TREE_ASSETS.map((tree) => ({ key: tree.key, file: tree.file })),
  ...OUTFIT_FILES.map((file) => ({ key: `outfit.winter.${file.split('/').pop()!.replace('.webp', '')}`, file })),
  ...HOME_SPOTS.map((spot) => ({ key: signKey(spot.id), file: `signs/${spot.id}.webp` })),
  ...HOME_PLAYS.flatMap((play) => play.games.map((g) => ({ key: gameSignKey(g.activityId), file: `signs/games/${g.activityId}.webp` }))),
  ...TREASURE_KINDS.map((kind) => ({ key: treasureKey(kind), file: `treasures/${kind}.webp` })),
  ...PAINTED_CRITTERS.map((art) => ({ key: critterKey(art), file: `critters/${art}.webp` })),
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

export const PLACE_ASSETS: readonly PaintedFile[] = [
  ...PAINTED_PLACES.flatMap((place) => [
    placeAsset(place),
    ...(place.layers ?? []).map((layer) => ({ key: layer.texture, file: layer.file })),
    // What the arch to it shows; the Dress-up House has no room next door.
    ...(place.worldId === 'house' ? [] : [{ key: archPictureOf(place).texture, file: archPictureOf(place).file }]),
    ...(place.wayBack.outside ? [{ key: place.wayBack.outside.texture, file: place.wayBack.outside.file }] : []),
  ]),
  { key: ARCH_FRAME.texture, file: ARCH_FRAME.file },
  ...(PAINTED_PLACES.some((p) => p.medallions) ? [{ key: 'lantern.place.sky-medallion', file: 'places/sky-medallion.webp' }] : []),
  ...(PAINTED_PLACES.some((p) => p.tufts) ? [{ key: 'lantern.place.cloud-meadow.tuft', file: 'places/cloud-meadow/tuft.webp' }] : []),
];

/** Non-home world tiles: loaded at run time as the guide nears them, not preloaded at start. */
export const WORLD_TILE_ASSETS: readonly PaintedFile[] = WORLD_TILES
  .filter((tile) => tile.id !== HOME_TILE_ID)
  .map((tile) => ({ key: tile.texture, file: tile.file }));

export const LANTERN_ASSET_ROOT = 'assets/lantern/';
