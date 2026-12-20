/**
 * Home base in the lantern look: one painted map, trails between its
 * landmarks, and a signpost for every place a child can go.
 *
 * Pure data and maths (no Phaser). Points are in the painting's own pixels
 * (`HOME_MAP.image`); the scene scales them with `toScreen`.
 *
 * A child taps a sign, the guide walks the trail to it, and a card asks
 * "go in?" before anything changes. Places keep the ids from `places.ts`, so
 * stars and progress carry over from the classic look.
 */

import { GAME_HEIGHT, GAME_WIDTH } from '../layout';

export interface Pt {
  x: number;
  y: number;
}

/**
 * How far the home map is zoomed against its first size (1.45 screen heights).
 * Playtest 2026-12-05: at 1.45 the painted tiles looked rough, so the map moved
 * back by about 0.3 to roughly 1.15 screen heights.
 */
export const HOME_ZOOM = 0.8;

/**
 * The most a painted tile may be blown up over its own pixels. Past this the
 * painting goes soft and blocky on a tablet; keep `HOME_MAP.scale` under it.
 */
export const HOME_MAX_TILE_SCALE = 1.25;

export const HOME_MAP = {
  /** Texture key and size of the painting. */
  texture: 'lantern.world.home-winter',
  image: { width: 1376, height: 768 },
  /**
   * The painting is shown larger than the screen, so the camera pans both ways
   * as the guide walks: there is room between the signs, and more to find down
   * each trail. Every painted tile is drawn at this scale over its own pixels.
   */
  scale: (GAME_HEIGHT / 768) * 1.45 * HOME_ZOOM,
} as const;

export function toScreen(p: Pt): Pt {
  return { x: p.x * HOME_MAP.scale, y: p.y * HOME_MAP.scale };
}

/** How big the guide and friends are on the home map (one size everywhere: the painting has no perspective). */
export const HOME_GUIDE_SCALE = 0.63;

/**
 * `?guide=still` holds the guide in its first pose, facing the child, with the friend and the snow
 * away, and marks where its parts are on the screen: scripts/guide-check.mjs compares that crop
 * with the test bed's render (PANT-2038, playtest check C4). Not remembered.
 */
export function guideStill(search: string): boolean {
  return new URLSearchParams(search).get('guide') === 'still';
}

export const HOME_MAP_WIDTH = HOME_MAP.image.width * HOME_MAP.scale;
export const HOME_MAP_HEIGHT = HOME_MAP.image.height * HOME_MAP.scale;

/** The "go in?" card (design px): its size, the wooden frame round it and its gap from the screen edge. */
export const HOME_CARD = { width: 460, height: 500, frame: 14, margin: 60 } as const;

export interface CardPlacement {
  /** Which side of the screen the card sits on. */
  side: 'left' | 'right';
  /** The card's centre on screen. */
  cardX: number;
  /** Where the guide stands on screen once the camera has slid over. */
  guideX: number;
  /** Space between the guide's middle and the card's nearest edge. */
  clear: number;
}

/**
 * Where the "go in?" card goes so it never covers the guide.
 *
 * The camera keeps the guide in the middle of the screen, and a card wide enough for small
 * fingers reaches the middle from either side. So the camera slides the guide into the middle of
 * the open side while the card is up. Near an end of the map the camera cannot slide that way,
 * and the card takes whichever side leaves the guide more room.
 *
 * `guideWorldX` and `scrollX` are in screen px (the scaled map).
 */
export function placeCard(
  guideWorldX: number,
  scrollX: number,
  viewWidth = GAME_WIDTH,
  minScroll = 0,
  maxScroll = Math.max(minScroll, HOME_MAP_WIDTH - viewWidth),
): CardPlacement {
  const hi = Math.max(minScroll, maxScroll);
  const half = HOME_CARD.width / 2;
  const option = (side: 'left' | 'right'): CardPlacement => {
    const cardX = side === 'right' ? viewWidth - HOME_CARD.margin - half : HOME_CARD.margin + half;
    const edge = side === 'right' ? cardX - half - HOME_CARD.frame : cardX + half + HOME_CARD.frame;
    const want = side === 'right' ? edge / 2 : (edge + viewWidth) / 2;
    const scroll = Math.min(hi, Math.max(minScroll, guideWorldX - want));
    const guideX = guideWorldX - scroll;
    return { side, cardX, guideX, clear: side === 'right' ? edge - guideX : guideX - edge };
  };
  const right = option('right');
  const left = option('left');
  if (Math.abs(right.clear - left.clear) < 1) return guideWorldX - scrollX < viewWidth / 2 ? right : left;
  return right.clear > left.clear ? right : left;
}

/** Trail junctions. The guide only ever walks from one of these to a neighbour. */
export const TRAIL_NODES = {
  // Center town (0, 0): Ramble Hollow plaza ring and three Holiday cabins.
  plaza: { x: 765, y: 500 },
  plazaN: { x: 745, y: 378 },
  plazaNE: { x: 895, y: 400 },
  plazaE: { x: 985, y: 490 },
  plazaSE: { x: 935, y: 590 },
  plazaS: { x: 765, y: 632 },
  plazaSW: { x: 590, y: 602 },
  plazaW: { x: 545, y: 495 },
  plazaNW: { x: 600, y: 395 },
  hanukkah: { x: 745, y: 322 },
  christmas: { x: 510, y: 462 },
  kwanzaa: { x: 1032, y: 486 },
  sledHill: { x: 248, y: 540 },
  pineGate: { x: 545, y: 120 },
  shoreBend: { x: 1030, y: 606 },

  // North town (0, -1), (-1, -1), (1, -1): Whisper Woods & scenic pine overlooks.
  northTrail: { x: 560, y: -155 },
  woods: { x: 680, y: -415 },
  nwPines: { x: 130, y: -435 },
  nwClearing: { x: -580, y: -380 },
  neOverlook: { x: 1060, y: -340 },
  neCoast: { x: 1920, y: -260 },

  // West town (-1, 0): Doodle Path (Writing) & Cloud Meadow (Calm).
  westGate: { x: -175, y: 545 },
  writing: { x: -544, y: 516 },
  westMeadow: { x: -326, y: 186 },
  calm: { x: -1012, y: 180 },

  // East town (1, 0): Shell Shore coast & full east beach.
  shore: { x: 1561, y: 833 },
  coastGate: { x: 1763, y: 766 },
  beachPath: { x: 1880, y: 705 },
  coast: { x: 2038, y: 594 },
  // Behind the middle of Shell Shore's spread-out row of 5 games, so the guide hides none.
  sands: { x: 2235, y: 585 },

  // South-west & South town (-1, 1) & (0, 1): Letter Garden, Counting Cove & Maker Barn yard.
  southWestBend: { x: 240, y: 865 },
  // The Winding Lantern-Post Shortcut (PANT-2652): hidden until a child lights its posts (`HIDDEN_EDGES`).
  postsLow: { x: 195, y: 800 },
  postsHigh: { x: 205, y: 650 },
  letters: { x: -370, y: 1019 },
  swMeadow: { x: -930, y: 872 },
  numbers: { x: 540, y: 1150 },
  maker: { x: 845, y: 1260 },
  marketMid: { x: 1265, y: 970 },

  // South-east town (1, 1): Market, Farm Garden & Dress-up House.
  meadowTurn: { x: 1660, y: 920 },
  meadowPath: { x: 1770, y: 1090 },
  market: { x: 1440, y: 1040 },
  farm: { x: 2030, y: 1170 },
  // The lower cottage on the farm tile: the Dress-up House (PANT-2141).
  house: { x: 2395, y: 1345 },

  // Walk points along the paths the founder drew in Dev Mode (content/devmap/exports/2026-12-19.json, npm run devmap:apply).
  x1n0: { x: -467, y: 910 }, s1p0: { x: -422, y: 935 }, s1p1: { x: -378, y: 960 }, s1p2: { x: -330, y: 977 },
  s1p3: { x: -281, y: 991 }, s1p4: { x: -231, y: 1002 }, s1p5: { x: -181, y: 1014 }, s1p6: { x: -131, y: 1025 },
  s1p7: { x: -80, y: 1026 }, s1p8: { x: -29, y: 1027 }, s1p9: { x: 22, y: 1021 }, s1p10: { x: 69, y: 1003 },
  s1p11: { x: 113, y: 976 }, s1p12: { x: 156, y: 949 }, s1p13: { x: 200, y: 922 }, s1p14: { x: 293, y: 880 },
  s1p15: { x: 340, y: 860 }, s1p16: { x: 387, y: 840 }, s1p17: { x: 417, y: 801 }, s1p18: { x: 444, y: 757 },
  s2p0: { x: -473, y: 876 }, s2p1: { x: -486, y: 836 }, s3p0: { x: -908, y: 871 }, s3p1: { x: -862, y: 855 },
  s3p2: { x: -816, y: 843 }, s3p3: { x: -767, y: 838 }, s3p4: { x: -719, y: 832 }, s3p5: { x: -671, y: 833 },
  s3p6: { x: -625, y: 847 }, s3p7: { x: -579, y: 861 }, s3p8: { x: -532, y: 875 }, s3p9: { x: -488, y: 894 },
  s3p10: { x: -446, y: 919 }, s4p0: { x: -310, y: 834 }, s4p1: { x: -357, y: 857 }, s4p2: { x: -403, y: 880 },
  s4p3: { x: -452, y: 900 }, s4p4: { x: -488, y: 934 }, s4p5: { x: -526, y: 969 }, s4p6: { x: -569, y: 998 },
  s4p7: { x: -601, y: 1039 }, s5p0: { x: -664, y: 825 }, s5p1: { x: -651, y: 782 }, s5p2: { x: -638, y: 740 },
  s5p3: { x: -625, y: 697 }, s5p4: { x: -606, y: 658 }, s6p0: { x: -832, y: 816 }, s6p1: { x: -838, y: 769 },
  s6p2: { x: -854, y: 724 }, s6p3: { x: -860, y: 677 }, s7p1: { x: -953, y: 876 },
  s7p2: { x: -997, y: 865 }, s7p3: { x: -1035, y: 838 }, s7p4: { x: -1072, y: 811 }, s7p5: { x: -1109, y: 784 },
  s8p0: { x: -1003, y: 892 }, s8p1: { x: -1045, y: 918 }, s8p2: { x: -1093, y: 934 }, s9p0: { x: -1156, y: 970 },
  s9p1: { x: -1206, y: 988 }, s9p2: { x: -1256, y: 1006 }, s9p3: { x: -1308, y: 1018 }, s9p4: { x: -1360, y: 1028 },
  s10p0: { x: 1097, y: 631 }, s10p1: { x: 1143, y: 647 }, s10p2: { x: 1190, y: 662 }, s10p3: { x: 1236, y: 678 },
  s10p4: { x: 1282, y: 693 }, s10p5: { x: 1329, y: 709 }, s10p6: { x: 1373, y: 731 }, s10p7: { x: 1415, y: 756 },
  s10p8: { x: 1457, y: 781 }, s10p9: { x: 1498, y: 808 }, s10p10: { x: 1575, y: 868 }, s11p0: { x: 1567, y: 908 },
  s11p1: { x: 1568, y: 957 }, s11p2: { x: 1563, y: 1005 }, s11p3: { x: 1534, y: 1034 }, s11p4: { x: 1486, y: 1047 },
  s11p5: { x: 1391, y: 1068 }, s11p6: { x: 1343, y: 1075 }, s11p7: { x: 1297, y: 1093 }, s11p8: { x: 1253, y: 1113 },
  s11p9: { x: 1208, y: 1132 }, s11p10: { x: 1159, y: 1129 }, s12p0: { x: 1575, y: 989 }, s12p1: { x: 1623, y: 1009 },
  s12p2: { x: 1672, y: 1028 }, s12p3: { x: 1720, y: 1048 }, s12p4: { x: 1816, y: 1087 }, s12p5: { x: 1865, y: 1107 },
  s12p6: { x: 1916, y: 1115 }, s12p7: { x: 1965, y: 1131 }, s13p0: { x: 1564, y: 857 }, s13p1: { x: 1596, y: 816 },
  s13p2: { x: 1644, y: 793 }, s13p3: { x: 1691, y: 768 }, s13p4: { x: 1790, y: 726 }, rhymeBasketStop: { x: 1681, y: 55 },
  treasureMapStop: { x: 2371, y: -464 },

  // The west shore of the north beach lake (content/devmap/exports/2026-12-19-proposals.json, npm run devmap:apply).
  westShore1: { x: 1965, y: 470 }, westShore2: { x: 1922, y: 385 }, westShore3: { x: 1872, y: 262 }, westShore4: { x: 1795, y: 165 },
  westShore5: { x: 1725, y: 95 },
} as const satisfies Record<string, Pt>;

export type TrailNode = keyof typeof TRAIL_NODES;

/** A saved junction id, if the map still has it (saved ids outlive map changes). */
export function trailNode(id: string | undefined): TrailNode | undefined {
  return id !== undefined && Object.hasOwn(TRAIL_NODES, id) ? (id as TrailNode) : undefined;
}

const RING: readonly TrailNode[] = ['plazaN', 'plazaNE', 'plazaE', 'plazaSE', 'plazaS', 'plazaSW', 'plazaW', 'plazaNW'];

export const TRAIL_EDGES: readonly (readonly [TrailNode, TrailNode])[] = [
  ...RING.map((node, i) => [node, RING[(i + 1) % RING.length]!] as const),
  ...RING.map((node) => ['plaza', node] as const),
  // Holiday cabins in Ramble Hollow (0, 0).
  ['plazaN', 'hanukkah'],
  ['plazaW', 'christmas'],
  ['plazaNW', 'christmas'],
  ['plazaE', 'kwanzaa'],
  // North Whisper Woods & outer pine loop ((0,-1), (-1,-1), (1,-1)).
  ['plazaNW', 'pineGate'],
  ['pineGate', 'northTrail'],
  ['northTrail', 'woods'],
  ['woods', 'nwPines'],
  ['nwPines', 'nwClearing'],
  ['nwClearing', 'westMeadow'],
  ['woods', 'neOverlook'],
  ['neOverlook', 'neCoast'],
  // West Sled Hill & West Town (-1, 0).
  ['plazaW', 'sledHill'],
  ['plazaSW', 'sledHill'],
  ['sledHill', 'westGate'],
  ['westGate', 'writing'],
  ['writing', 'westMeadow'],
  ['westMeadow', 'calm'],
  // East Shell Shore Coast (1, 0).
  ['plazaSE', 'shoreBend'],
  ['beachPath', 'coast'],
  ['coast', 'sands'],
  // South-east Meadow, Market, Farm & Dress-up House (1, 1).
  ['coastGate', 'meadowTurn'],
  ['meadowTurn', 'meadowPath'],
  ['farm', 'house'],
  ['market', 'marketMid'],
  // South & South-west Yards ((0, 1) and (-1, 1)).
  ['shoreBend', 'marketMid'],
  ['marketMid', 'maker'],
  ['plazaS', 'numbers'],
  ['numbers', 'maker'],
  ['plazaSW', 'southWestBend'],
  ['southWestBend', 'numbers'],
  // Trails along the paths the founder drew in Dev Mode (content/devmap/exports/2026-12-19.json, npm run devmap:apply).
  ['s1p0', 'x1n0'], ['s1p0', 's1p1'], ['s1p1', 's1p2'], ['s1p2', 's1p3'],
  ['s1p3', 's1p4'], ['s1p4', 's1p5'], ['s1p5', 's1p6'], ['s1p6', 's1p7'],
  ['s1p7', 's1p8'], ['s1p8', 's1p9'], ['s1p10', 's1p9'], ['s1p10', 's1p11'],
  ['s1p11', 's1p12'], ['s1p12', 's1p13'], ['s1p13', 'southWestBend'], ['s1p14', 'southWestBend'],
  ['s1p14', 's1p15'], ['s1p15', 's1p16'], ['s1p16', 's1p17'], ['s1p17', 's1p18'],
  ['s2p0', 's2p1'], ['s3p0', 's3p1'], ['s3p1', 's3p2'], ['s3p2', 's3p3'],
  ['s3p3', 's3p4'], ['s3p4', 's3p5'], ['s3p5', 's3p6'], ['s3p6', 's3p7'],
  ['s3p7', 's3p8'], ['s3p8', 's3p9'], ['s3p9', 'x1n0'], ['s3p10', 'x1n0'],
  ['s4p0', 's4p1'], ['s4p1', 's4p2'], ['s4p2', 's4p3'], ['s4p3', 'x1n0'],
  ['s4p4', 'x1n0'], ['s4p4', 's4p5'], ['s4p5', 's4p6'], ['s4p6', 's4p7'],
  ['s5p0', 's5p1'], ['s5p1', 's5p2'], ['s5p2', 's5p3'], ['s5p3', 's5p4'],
  ['s6p0', 's6p1'], ['s6p1', 's6p2'], ['s6p2', 's6p3'], 
  ['s7p1', 's7p2'], ['s7p2', 's7p3'], ['s7p3', 's7p4'], ['s7p4', 's7p5'],
  ['s8p0', 's8p1'], ['s8p1', 's8p2'], ['s9p0', 's9p1'], ['s9p1', 's9p2'],
  ['s9p2', 's9p3'], ['s9p3', 's9p4'], ['s10p0', 'shoreBend'], ['s10p0', 's10p1'],
  ['s10p1', 's10p2'], ['s10p2', 's10p3'], ['s10p3', 's10p4'], ['s10p4', 's10p5'],
  ['s10p5', 's10p6'], ['s10p6', 's10p7'], ['s10p7', 's10p8'], ['s10p8', 's10p9'],
  ['s10p9', 'shore'], ['s10p10', 'shore'], ['s11p0', 'shore'], ['s11p0', 's11p1'],
  ['s11p1', 's11p2'], ['s11p2', 's11p3'], ['s11p3', 's11p4'], ['market', 's11p4'],
  ['market', 's11p5'], ['s11p5', 's11p6'], ['s11p6', 's11p7'], ['s11p7', 's11p8'],
  ['s11p8', 's11p9'], ['s11p10', 's11p9'], ['s12p0', 's12p1'], ['s12p1', 's12p2'],
  ['s12p2', 's12p3'], ['meadowPath', 's12p3'], ['meadowPath', 's12p4'], ['s12p4', 's12p5'],
  ['s12p5', 's12p6'], ['s12p6', 's12p7'], ['farm', 's12p7'], ['s13p0', 'shore'],
  ['s13p1', 'shore'], ['s13p1', 's13p2'], ['s13p2', 's13p3'], ['coastGate', 's13p3'],
  ['coastGate', 's13p4'], ['letters', 's1p2'], ['s2p0', 's3p9'], ['s2p1', 's3p9'], ['s3p10', 's4p3'], ['s3p5', 's5p0'], ['s5p4', 'writing'],
  ['s3p2', 's6p0'], ['s7p2', 's8p0'], ['s8p2', 's9p0'], ['s10p10', 's13p0'],
  ['s11p2', 's12p0'], ['beachPath', 's13p4'], ['neCoast', 'rhymeBasketStop'], ['neCoast', 'treasureMapStop'],
  // Builder proposals (content/devmap/exports/2026-12-19-proposals.json): swMeadow on the drawn path, the west shore walk.
  ['swMeadow', 's3p0'], ['swMeadow', 's7p1'],
  ['coast', 'westShore1'], ['westShore1', 'westShore2'], ['westShore2', 'westShore3'], ['westShore3', 'westShore4'],
  ['westShore4', 'westShore5'], ['westShore5', 'rhymeBasketStop'],
];

export interface HomeSpot {
  /** Sign art file (public/assets/lantern/signs/<id>.png) and the node the guide stands on. */
  id: TrailNode;
  /** The place in `places.ts` this sign leads to; omitted for a painted `room`. */
  placeId?: string;
  /** A painted room that is not a learning place (the Dress-up House). Opens with the same card. */
  room?: boolean;
  /** The short word shown with the sign's picture on the "go in?" card, after a tap. */
  word: string;
  /** Where the signpost's foot stands. */
  sign: Pt;
  /**
   * The foot of the building's front door, where its exit moment plays (PANT-2666).
   * Only spots with a painted building have one; the others use the spot's node.
   */
  door?: Pt;
}

export const HOME_SPOTS: readonly HomeSpot[] = [
  // Center town (0, 0): Holiday cabin signposts tucked right beside each cottage yard, clear of doors & lanterns.
  { id: 'christmas', placeId: 'christmas', word: 'Christmas', sign: { x: 350, y: 487 }, door: { x: 460, y: 410 } },
  { id: 'hanukkah', placeId: 'hanukkah', word: 'Hanukkah', sign: { x: 879, y: 342 }, door: { x: 746, y: 284 } },
  { id: 'kwanzaa', placeId: 'kwanzaa', word: 'Kwanzaa', sign: { x: 1163, y: 600 }, door: { x: 1076, y: 452 } },
  // Outer-ring towns across the 3x3 world (order preserved for stable skill-label reporting).
  { id: 'letters', placeId: 'letters', word: 'Letters', sign: { x: -460, y: 1140 } },
  { id: 'writing', placeId: 'writing', word: 'Writing', sign: { x: -600, y: 760 } },
  { id: 'numbers', placeId: 'numbers', word: 'Counting', sign: { x: 636, y: 1217 } },
  { id: 'woods', placeId: 'woods', word: 'Woods', sign: { x: 600, y: -520 } },
  { id: 'shore', placeId: 'shore', word: 'Shore', sign: { x: 2148, y: 515 } },
  { id: 'maker', placeId: 'maker', word: 'Making', sign: { x: 1212, y: 1072 } },
  { id: 'calm', placeId: 'calm', word: 'Clouds', sign: { x: -1126, y: 232 } },
  { id: 'house', room: true, word: 'House', sign: { x: 2335, y: 1358 }, door: { x: 2526, y: 1376 } },
];
/**
 * A place played on the map itself (PANT-1835): its game signs stand on the
 * map at `node` (beside its signpost, or down the trail on another tile like
 * Shell Shore on the sands) and each game opens over the map, with no hop into
 * a flat screen. Going to the place walks the guide to `node` and greets them
 * there with no "go in?" card.
 *
 * `at` is the middle of a game's round sign and `stand` where the guide stops
 * for it, in painting pixels; `critters` is where the place's shy critters peek
 * out, one for each of its flat screens in their order (there each hid in the grass).
 */
export interface HomePlay {
  placeId: string;
  /** The junction the guide walks to on the way to any of the games (unless a game has its own). */
  node: TrailNode;
  games: readonly HomeGame[];
  critters: readonly Pt[];
}

/**
 * One game sign on the map. `node` is the game's own junction when it stands out of view of the
 * place's (spread along a coast, say): the guide walks there on the way to it and rests there after.
 */
export interface HomeGame {
  activityId: string;
  at: Pt;
  stand: Pt;
  node?: TrailNode;
}

/** The junction the guide walks to on the way to a game: its own, or its place's. */
export function gameNode(play: HomePlay, game: HomeGame): TrailNode {
  return game.node ?? play.node;
}

/** A game's sign on the map (screen px): the disc, its square touch area, the star pinned to its corner, and the critter's picture and touch area. */
export const HOME_GAME_SIGN = { size: 100, touch: 112, pin: { dx: 36, dy: -36, scale: 0.3 }, critter: 84, critterTouch: 110 } as const;

export const HOME_PLAYS: readonly HomePlay[] = [
  {
    placeId: 'maker',
    node: 'maker',
    // Organically staggered across the Maker Barn meadow instead of a flat horizontal row.
    games: [
      { activityId: 'build-house', at: { x: 436, y: 1397 }, stand: { x: 436, y: 1337 } },
      { activityId: 'my-room', at: { x: 845, y: 1435 }, stand: { x: 845, y: 1375 } },
      { activityId: 'pattern-quilt', at: { x: 1088, y: 1290 }, stand: { x: 1088, y: 1230 } },
    ],
    critters: [{ x: 1230, y: 1410 }],
  },
  {
    placeId: 'shore',
    node: 'sands',
    // Staggered organically along the curved coastline & tide pools.
    games: [
      { activityId: 'shell-sort', at: { x: 1956, y: -234 }, stand: { x: 1956, y: -289 }, node: 'neCoast' },
      { activityId: 'color-hunt', at: { x: 2150, y: 655 }, stand: { x: 2150, y: 600 } },
      { activityId: 'rhyme-basket', at: { x: 1681, y: 110 }, stand: { x: 1681, y: 55 }, node: 'rhymeBasketStop' },
      { activityId: 'tide-pool-count', at: { x: 2352, y: 549 }, stand: { x: 2352, y: 489 } },
      { activityId: 'treasure-map', at: { x: 2371, y: -409 }, stand: { x: 2371, y: -464 }, node: 'treasureMapStop' },
    ],
    // By the rocky headland west of the warm beach, and by the tide pool past the easternmost game.
    critters: [{ x: 1983, y: 543 }, { x: 2560, y: 672 }],
  },
];

/**
 * A shy critter of a place that is not played on the map (its games are in its own screens): one of
 * the place's peek-a-boo critters (`critter-<place>-<zone>`, the same find as in that zone) peeks out
 * on the map beside its signpost too, so every place on the map has a critter to find (founder,
 * triage t-038, 2026-12-19). Found here, it is found there as well, and the other way round.
 * `at` is in painting pixels; Dev Mode moves it like the HOME_PLAYS critters (`npm run devmap:apply` bakes it here).
 */
export interface SpotCritter {
  /** The find id: `critter-<place>-<zone>` (critterSpots in src/core/activities/finds/everywhere.ts). */
  id: string;
  placeId: string;
  at: Pt;
}

/**
 * One for every place with a signpost and no HOME_PLAYS critters, picked to suit the place: the
 * Christmas mouse by the cabin, a bookworm caterpillar by the toy blocks, an owlet over the Writing
 * bookcase, the shop mouse in the market meadow. Each stands on painted ground in view of the place's
 * junction, off the trails and clear of signs, games, houses and things (tests/unit/critters.test.ts).
 */
export const SPOT_CRITTERS: readonly SpotCritter[] = [
  { id: 'critter-christmas-main', placeId: 'christmas', at: { x: 420, y: 650 } },
  { id: 'critter-hanukkah-main', placeId: 'hanukkah', at: { x: 1040, y: 170 } },
  { id: 'critter-kwanzaa-harvest-yard', placeId: 'kwanzaa', at: { x: 1300, y: 590 } },
  { id: 'critter-letters-word-tree', placeId: 'letters', at: { x: -10, y: 1095 } },
  { id: 'critter-writing-little-letters', placeId: 'writing', at: { x: -655, y: 335 } },
  { id: 'critter-numbers-shape-shop', placeId: 'numbers', at: { x: 900, y: 1095 } },
  { id: 'critter-woods-main', placeId: 'woods', at: { x: 965, y: -450 } },
  { id: 'critter-calm-main', placeId: 'calm', at: { x: -880, y: 90 } },
];

/** The junction the guide walks to to find a place's map critter: the place's own (its signpost's). */
export function spotCritterNode(c: SpotCritter): TrailNode {
  const spot = HOME_SPOTS.find((s) => s.placeId === c.placeId);
  return spot ? spotNode(spot) : HOME_START;
}

export function homePlay(placeId: string): HomePlay | undefined {
  return HOME_PLAYS.find((p) => p.placeId === placeId);
}

/** Is this place played on the home map (lantern look), with no screen of its own? */
export const playedAtHome = (placeId: string): boolean => homePlay(placeId) !== undefined;

/**
 * Where the guide stops to find a place's critter: whichever of the place's
 * junction and game standing spots is nearest to it, so the critter is in
 * view when it hops into the sticker book.
 */
export function critterStop(play: HomePlay, index: number): Pt {
  const critter = play.critters[index];
  const node = TRAIL_NODES[play.node];
  if (!critter) return node;
  const far = (p: Pt): number => Math.hypot(p.x - critter.x, p.y - critter.y);
  return play.games.map((g) => g.stand).reduce((best, p) => (far(p) < far(best) ? p : best), node as Pt);
}

/**
 * Where the guide goes for a signpost: to the place's play junction when its
 * games stand on the map (which may be down the trail from its signpost), else
 * to the signpost itself.
 */
export function spotNode(spot: HomeSpot): TrailNode {
  return (spot.placeId ? homePlay(spot.placeId)?.node : undefined) ?? spot.id;
}

/** Where a building's exit moment plays (painting pixels): its door, or the spot's node when it has none. */
export function exitDoor(spot: HomeSpot): Pt {
  return spot.door ?? TRAIL_NODES[spotNode(spot)];
}

/**
 * The painted houses (centre and size in painting pixels). Tapping one is the same as tapping its sign.
 * `windows` are the middles of the painted window panes, which glow amber at dusk (PANT-2651).
 */
export const HOME_HOUSES: readonly (Pt & { id: TrailNode; width: number; height: number; windows: readonly Pt[] })[] = [
  { id: 'christmas', x: 400, y: 330, width: 250, height: 210, windows: [{ x: 330, y: 307 }, { x: 425, y: 378 }, { x: 493, y: 362 }] },
  { id: 'hanukkah', x: 750, y: 205, width: 210, height: 170, windows: [{ x: 746, y: 203 }, { x: 697, y: 262 }, { x: 795, y: 262 }] },
  { id: 'kwanzaa', x: 1145, y: 368, width: 250, height: 210, windows: [{ x: 1045, y: 385 }, { x: 1170, y: 438 }, { x: 1213, y: 424 }] },
  // The lower cottage on the farm tile (painting pixels of the world, not the tile).
  { id: 'house', x: 2520, y: 1288, width: 200, height: 160, windows: [{ x: 2533, y: 1338 }] },
];

/** Where the guide stands on a fresh launch. */
export const HOME_START: TrailNode = 'plaza';

export function findSpot(id: string): HomeSpot | undefined {
  return HOME_SPOTS.find((s) => s.id === id);
}

export function spotForPlace(placeId: string): HomeSpot | undefined {
  return HOME_SPOTS.find((s) => s.placeId === placeId);
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Secret trails (plan `docs/plan/pentatonic-toys-twilight-secret-trails.md` §4.3, PANT-2652): edges
 * that are not in `TRAIL_EDGES` and only join the trails once a child has found them. The way
 * finding takes the set of found edges (`edgeKey`s); with none, it behaves as if they were not there,
 * and a junction only these edges reach is never walked to, rested at, or landed on.
 */
export const HIDDEN_EDGES: readonly (readonly [TrailNode, TrailNode])[] = [
  ['southWestBend', 'postsLow'],
  ['postsLow', 'postsHigh'],
  ['postsHigh', 'sledHill'],
];

/** The found hidden edges, as `edgeKey`s. */
export type OpenEdges = ReadonlySet<string>;

/** One name for an edge, whichever way round it is written. */
export function edgeKey(a: TrailNode, b: TrailNode): string {
  return a < b ? `${a}~${b}` : `${b}~${a}`;
}

export const NO_HIDDEN: OpenEdges = new Set<string>();
export const ALL_HIDDEN: OpenEdges = new Set(HIDDEN_EDGES.map(([a, b]) => edgeKey(a, b)));

const OPEN_NODES = new Set<TrailNode>(TRAIL_EDGES.flat());

/** Whether the guide may go to this junction: on the open trails, or at the end of a found edge. */
export function nodeOpen(node: TrailNode, open: OpenEdges = NO_HIDDEN): boolean {
  return OPEN_NODES.has(node) || HIDDEN_EDGES.some(([a, b]) => (a === node || b === node) && open.has(edgeKey(a, b)));
}

/** The trail edges a child can walk now: the open ones plus the hidden ones found. */
export function walkableEdges(open: OpenEdges = NO_HIDDEN): readonly (readonly [TrailNode, TrailNode])[] {
  return open.size === 0 ? TRAIL_EDGES : [...TRAIL_EDGES, ...HIDDEN_EDGES.filter(([a, b]) => open.has(edgeKey(a, b)))];
}

export function nearestNode(p: Pt, open: OpenEdges = NO_HIDDEN): TrailNode {
  let best: TrailNode = HOME_START;
  for (const id of Object.keys(TRAIL_NODES) as TrailNode[]) {
    if (!nodeOpen(id, open)) continue;
    if (dist(p, TRAIL_NODES[id]) < dist(p, TRAIL_NODES[best])) best = id;
  }
  return best;
}

/**
 * The junction to remember for a guide that has come to rest: standing by one
 * of a place's games it is that game's junction (`gameNode`: the nearest one may
 * be a bend down the trail, with half the games off screen), otherwise the nearest.
 */
export function restNode(p: Pt, open: OpenEdges = NO_HIDDEN): TrailNode {
  for (const play of HOME_PLAYS) {
    const game = play.games.find((g) => dist(p, g.stand) < 4);
    if (game) return gameNode(play, game);
  }
  return nearestNode(p, open);
}

function neighbours(node: TrailNode, open: OpenEdges): TrailNode[] {
  return walkableEdges(open).flatMap(([a, b]) => (a === node ? [b] : b === node ? [a] : []));
}

/** The shortest way along the trails between two junctions, both ends included. Hidden edges count only once found. */
export function trailBetween(from: TrailNode, to: TrailNode, openEdges: OpenEdges = NO_HIDDEN): TrailNode[] {
  const cost = new Map<TrailNode, number>([[from, 0]]);
  const via = new Map<TrailNode, TrailNode>();
  const open = new Set<TrailNode>([from]);
  while (open.size > 0) {
    let here: TrailNode | undefined;
    for (const n of open) if (here === undefined || cost.get(n)! < cost.get(here)!) here = n;
    if (here === undefined || here === to) break;
    open.delete(here);
    for (const next of neighbours(here, openEdges)) {
      const c = cost.get(here)! + dist(TRAIL_NODES[here], TRAIL_NODES[next]);
      if (c < (cost.get(next) ?? Infinity)) {
        cost.set(next, c);
        via.set(next, here);
        open.add(next);
      }
    }
  }
  const path: TrailNode[] = [to];
  while (path[0] !== from) {
    const prev = via.get(path[0]!);
    if (prev === undefined) return [from];
    path.unshift(prev);
  }
  return path;
}

/**
 * The nearest walkable point of the trails to anywhere on the map (map
 * pixels): the guide is flown to the finger and released, then glides down
 * and lands here, on the trail itself rather than the nearest junction.
 */
export function nearestTrailPoint(p: Pt, open: OpenEdges = NO_HIDDEN): Pt {
  let best: Pt = TRAIL_NODES[HOME_START];
  let bestD = dist(p, best);
  for (const [a, b] of walkableEdges(open)) {
    const A = TRAIL_NODES[a];
    const B = TRAIL_NODES[b];
    const len2 = (B.x - A.x) ** 2 + (B.y - A.y) ** 2;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - A.x) * (B.x - A.x) + (p.y - A.y) * (B.y - A.y)) / len2));
    const q = { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t };
    const d = dist(p, q);
    if (d < bestD) {
      best = q;
      bestD = d;
    }
  }
  return best;
}

/**
 * The points to walk through to reach a junction from wherever the guide is
 * standing (it may have been carried off the trail). The first junction is
 * skipped when walking to it would mean doubling back.
 */
export function walkTo(from: Pt, to: TrailNode, open: OpenEdges = NO_HIDDEN): Pt[] {
  const path = trailBetween(nearestNode(from, open), to, open).map((n) => TRAIL_NODES[n]);
  if (path.length >= 2 && dist(from, path[1]!) <= dist(path[0]!, path[1]!)) path.shift();
  return path;
}
