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
import { BEACH_HUTS, boxRound } from './beachHuts';
import { PIER_THINGS } from './islandPaint';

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

/**
 * How much the painting squashes the ground from front to back: a circle lying on the snow is painted as
 * an ellipse this many times as tall as it is wide. Worked out from the plaza, the one round thing painted
 * flat on the ground: an ellipse fitted to the ten points of its ring of footprints (`PLAZA_RING`) is
 * 0.555 as tall as wide, their bounding box 0.564, and the ring measured on the painting itself 0.556.
 * tests/unit/groundTurn.test.ts checks it against the ring. A thing turned on the ground in Dev Mode is
 * drawn with it (`groundTurn` in devMapOps.ts).
 */
export const GROUND_RATIO = 0.56;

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
  // Center town (0, 0): Ramble Hollow plaza and three Holiday cabins. The plaza is the painted ring
  // of footprints round the snowy middle (the founder's "big decagon type shape", 12-20): ten points on
  // it, walked round the ring, and the paths join it where they arrive. Nothing crosses the middle.
  // `plaza`, where the guide starts, is the ring's north point, where the Hanukkah path comes in: the
  // one spot on the ring with all three holiday signs in view.
  plaza: { x: 752, y: 369 },
  plazaNE: { x: 900, y: 396 },
  plazaE: { x: 987, y: 490 },
  plazaSE: { x: 940, y: 585 },
  plazaSSE: { x: 855, y: 612 },
  plazaS: { x: 765, y: 621 },
  plazaSSW: { x: 680, y: 616 },
  plazaSW: { x: 594, y: 603 },
  plazaW: { x: 540, y: 495 },
  plazaNW: { x: 603, y: 404 },
  hanukkah: { x: 745, y: 322 },
  christmas: { x: 510, y: 462 },
  kwanzaa: { x: 1032, y: 486 },
  sledHill: { x: 248, y: 540 },
  pineGate: { x: 560, y: 152 },
  shoreBend: { x: 1030, y: 606 },

  // North town (0, -1), (-1, -1), (1, -1): Whisper Woods & scenic pine overlooks.
  northTrail: { x: 560, y: -155 },
  woods: { x: 680, y: -415 },
  nwPines: { x: 130, y: -435 },
  nwClearing: { x: -445, y: -300 },
  neOverlook: { x: 1128, y: -277 },
  neCoast: { x: 1920, y: -260 },

  // West town (-1, 0): Doodle Path (Writing) & Cloud Meadow (Calm).
  westGate: { x: -175, y: 545 },
  writing: { x: -606, y: 688 },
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
  postsLow: { x: 20, y: 700 },
  postsHigh: { x: 90, y: 560 },
  letters: { x: -370, y: 1019 },
  // In front of the book house, a step off the end of the west path (ow-02).
  sounds: { x: -1318, y: 1150 },
  // On the Letters path below the red letter box (ow-02).
  mail: { x: -75, y: 1026 },
  swMeadow: { x: -930, y: 872 },
  numbers: { x: 562, y: 1148 },
  maker: { x: 845, y: 1260 },
  marketMid: { x: 1265, y: 970 },

  // South-east town (1, 1): Market, Farm Garden & Dress-up House.
  meadowTurn: { x: 1660, y: 920 },
  meadowPath: { x: 1770, y: 1090 },
  market: { x: 1440, y: 1040 },
  farm: { x: 2030, y: 1170 },
  // The lower cottage on the farm tile: the Dress-up House (PANT-2141).
  house: { x: 2395, y: 1345 },

  // The north-east coast's stops: the rhyme basket and the treasure map.
  rhymeBasketStop: { x: 1681, y: 55 },
  treasureMapStop: { x: 2371, y: -464 },

  // The west shore of the north beach lake (content/devmap/exports/2026-12-19-proposals.json, npm run devmap:apply).
  westShore1: { x: 1965, y: 470 }, westShore2: { x: 1922, y: 385 }, westShore3: { x: 1872, y: 262 }, westShore4: { x: 1795, y: 165 },
  westShore5: { x: 1725, y: 95 },

  // Where the woods trail bends round the xylophone (content/devmap/exports/2026-12-20-tidy.json).
  woodsBend: { x: 780, y: -285 },

  // Stops from Dev Mode export content/devmap/exports/2026-12-29-south.json (npm run devmap:apply).
  words: { x: -440, y: 1850 }, bellStop: { x: -536, y: 1470 }, shapes: { x: 600, y: 2008 }, duckStop: { x: 1070, y: 1815 },

  // Stops from Dev Mode export content/devmap/exports/2026-12-30-west.json (npm run devmap:apply).
  bridgeRoad: { x: -1455, y: 1031 }, lakeRoad: { x: -1440, y: -224 }, painting: { x: -2165, y: 1290 }, bridgeFoot: { x: -2070, y: 1228 },
  orchardTable: { x: -1888, y: 2106 }, lakeDeck: { x: -1555, y: -413 }, lakeShore: { x: -1690, y: -440 },

  // Stops from Dev Mode export content/devmap/exports/2026-12-31-orchard.json (npm run devmap:apply).
  orchardApples: { x: -2240, y: 2108 },

  // Stops from Dev Mode export content/devmap/exports/2027-01-01-coast.json (npm run devmap:apply).
  coastRock: { x: 3320, y: 900 }, coastStones: { x: 3600, y: 1270 }, sandbar: { x: 4420, y: 1055 }, huts: { x: 4905, y: 1105 },
  hutsEnd: { x: 4850, y: 690 }, oasis: { x: 4000, y: -255 }, oasisPalm: { x: 4560, y: -555 }, breadOvens: { x: 4850, y: -195 },
  duneEnd: { x: 5150, y: 125 }, southBank: { x: 4330, y: 1575 }, starfishSand: { x: 3590, y: 1640 }, barnView: { x: 4490, y: 1670 },

  // Stops from Dev Mode export content/devmap/exports/2027-01-02-islands.json (npm run devmap:apply).
  hillTop: { x: 5488, y: 347 }, beachWay: { x: 6090, y: 930 }, pier: { x: 6157, y: 985 }, stage: { x: 6640, y: 765 },
  skipStones: { x: 7060, y: 665 }, islandOne: { x: 8040, y: 540 }, islandHouses: { x: 8690, y: 545 }, southTip: { x: 8800, y: 790 },
  islandTwo: { x: 9110, y: -70 }, islandWest: { x: 8480, y: -240 }, hamlet: { x: 7420, y: -500 }, bayRocks: { x: 6780, y: -470 },
  bay: { x: 5900, y: -250 }, lemonTrees: { x: 6265, y: 1900 },

  // Walk points along the drawn paths (Dev Mode exports in content/devmap/exports/ (2026-12-19.json, 2026-12-19-proposals.json, 2026-12-20-fixes.json, 2026-12-20-paths.json, 2026-12-20-tidy.json, 2026-12-20-follow.json, 2026-12-22-treasures.json, 2026-12-22-bridge-north.json, 2026-12-29-south.json, 2026-12-30-west.json, 2026-12-31-orchard.json, 2027-01-01-coast.json, 2027-01-02-islands.json), npm run devmap:apply; each export says who drew it): fitted to the strokes, knots merged, thinned.
  s1p2: { x: -330, y: 977 }, s1p4: { x: -231, y: 1002 }, s1p6: { x: -131, y: 1025 }, s1p8: { x: -29, y: 1027 },
  s1p9: { x: 22, y: 1021 }, s1p11: { x: 113, y: 976 }, s1p13: { x: 200, y: 922 }, s1p14: { x: 293, y: 880 },
  s1p16: { x: 387, y: 840 }, s1p17: { x: 440, y: 800 }, s1p18: { x: 445, y: 728 }, s3p2: { x: -816, y: 843 },
  s3p5: { x: -671, y: 833 }, s3p10: { x: -422, y: 935 }, s4p0: { x: -310, y: 834 }, s4p2: { x: -403, y: 880 },
  s4p5: { x: -526, y: 969 }, s4p7: { x: -601, y: 1039 }, s5p2: { x: -650, y: 738 }, s6p3: { x: -866, y: 706 },
  s7p2: { x: -997, y: 865 }, s7p5: { x: -1098, y: 826 }, s8p2: { x: -1080, y: 903 }, s9p0: { x: -1148, y: 912 },
  s9p2: { x: -1256, y: 1006 }, s9p4: { x: -1360, y: 1028 }, s10p0: { x: 1097, y: 631 }, s10p2: { x: 1190, y: 662 },
  s10p5: { x: 1329, y: 709 }, s10p6: { x: 1385, y: 740 }, s10p8: { x: 1457, y: 781 }, s11p0: { x: 1567, y: 908 },
  s11p2: { x: 1563, y: 1005 }, s11p3: { x: 1534, y: 1034 }, s11p6: { x: 1343, y: 1075 }, s11p9: { x: 1208, y: 1132 },
  s12p2: { x: 1672, y: 1028 }, s12p6: { x: 1916, y: 1115 }, s13p3: { x: 1691, y: 768 }, s13p4: { x: 1790, y: 726 },
  s14p0: { x: -88, y: -606 }, s14p2: { x: -5, y: -550 }, s14p4: { x: 82, y: -499 }, s14p5: { x: 157, y: -401 },
  s14p7: { x: 85, y: -334 }, s14p9: { x: 10, y: -268 }, s14p11: { x: -69, y: -207 }, s14p13: { x: -150, y: -110 },
  s14p15: { x: -215, y: -40 }, s14p17: { x: -255, y: 40 }, s14p19: { x: -264, y: 126 }, s14p20: { x: -290, y: 250 },
  s15p1: { x: 107, y: -273 }, s15p3: { x: 195, y: -222 }, s15p5: { x: 291, y: -190 }, s15p7: { x: 392, y: -182 },
  s15p9: { x: 494, y: -177 }, s15p10: { x: 595, y: -171 }, s15p12: { x: 697, y: -179 }, s15p14: { x: 799, y: -179 },
  s15p16: { x: 900, y: -185 }, s15p18: { x: 1001, y: -200 }, s17p0: { x: 849, y: 390 }, s17p2: { x: 978, y: 314 },
  s17p4: { x: 1054, y: 250 }, s17p6: { x: 1113, y: 170 }, s17p8: { x: 1184, y: 100 }, s17p10: { x: 1269, y: 47 },
  s17p12: { x: 1349, y: -10 }, s17p14: { x: 1400, y: -96 }, s18p0: { x: 1442, y: -127 }, s18p3: { x: 1577, y: -176 },
  s18p5: { x: 1668, y: -211 }, s18p8: { x: 1810, y: -244 }, s19p0: { x: 1242, y: -349 }, s19p2: { x: 1335, y: -329 },
  s19p4: { x: 1438, y: -326 }, s19p5: { x: 1490, y: -324 }, s19p7: { x: 1592, y: -312 }, s19p9: { x: 1693, y: -268 },
  s19p10: { x: 1746, y: -312 }, s19p12: { x: 1849, y: -307 }, s19p13: { x: 1898, y: -293 }, s20p0: { x: 1618, y: 58 },
  s20p2: { x: 1522, y: 45 }, s20p9: { x: 1460, y: 30 }, s20p10: { x: 1388, y: -4 }, s21p2: { x: 1690, y: 172 },
  s22p1: { x: 2138, y: 1203 }, s22p3: { x: 2236, y: 1232 }, s22p5: { x: 2337, y: 1243 }, s23p0: { x: 2425, y: 1236 },
  s23p1: { x: 2459, y: 1194 }, s23p3: { x: 2525, y: 1124 }, s24p2: { x: 1051, y: 1132 }, s24p4: { x: 951, y: 1125 },
  s24p6: { x: 852, y: 1114 }, s25p0: { x: 933, y: 1011 }, s25p2: { x: 843, y: 1072 }, s26p0: { x: 628, y: 1048 },
  s26p4: { x: 777, y: 1175 }, s27p0: { x: 818, y: 974 }, s27p2: { x: 828, y: 1089 }, s28p0: { x: 634, y: 1295 },
  s28p2: { x: 686, y: 1201 }, s29p0: { x: 805, y: 1304 }, s30p0: { x: 979, y: 1226 }, s30p3: { x: 849, y: 1172 },
  s31p0: { x: 539, y: 1099 }, s31p2: { x: 637, y: 1119 }, s32p0: { x: 523, y: 1215 }, s32p2: { x: 618, y: 1170 },
  s32p3: { x: 681, y: 1176 }, s33p3: { x: -222, y: 398 }, s33p6: { x: -113, y: 443 }, s33p9: { x: 30, y: 470 },
  s33p11: { x: 123, y: 481 }, s34p12: { x: -558, y: 867 }, s35p0: { x: -730, y: 833 }, s35p2: { x: -725, y: 740 },
  s35p5: { x: -738, y: 600 }, s35p8: { x: -725, y: 450 }, s35p10: { x: -750, y: 356 }, s35p12: { x: -752, y: 258 },
  s36p0: { x: -1370, y: -188 }, s36p2: { x: -1302, y: -115 }, s36p5: { x: -1187, y: -22 }, s36p7: { x: -1116, y: 48 },
  s36p9: { x: -1045, y: 117 }, s36p10: { x: -957, y: 162 }, s36p12: { x: -861, y: 189 }, s36p17: { x: -614, y: 209 },
  s36p19: { x: -515, y: 205 }, s36p21: { x: -417, y: 193 }, s36p23: { x: -269, y: 172 }, s37p6: { x: 582, y: 1058 },
  s37p8: { x: 669, y: 1098 }, s38p1: { x: -568, y: 1076 }, s38p2: { x: -557, y: 1123 }, s38p5: { x: -554, y: 1272 },
  s38p7: { x: -555, y: 1371 }, s38p10: { x: -496, y: 1557 }, s38p12: { x: -441, y: 1639 }, s38p14: { x: -399, y: 1729 },
  s38p19: { x: -320, y: 1961 }, s38p21: { x: -308, y: 2060 }, s40p0: { x: 1153, y: 1125 }, s40p2: { x: 1151, y: 1226 },
  s40p4: { x: 1169, y: 1327 }, s40p6: { x: 1181, y: 1429 }, s40p8: { x: 1187, y: 1530 }, s40p9: { x: 1183, y: 1581 },
  s40p11: { x: 1154, y: 1679 }, s40p13: { x: 1100, y: 1766 }, s40p15: { x: 1043, y: 1907 }, s40p16: { x: 1037, y: 1958 },
  s41p2: { x: 938, y: 2053 }, s41p4: { x: 840, y: 2046 }, s41p7: { x: 696, y: 2027 }, s42p2: { x: 1117, y: 2115 },
  s42p4: { x: 1212, y: 2140 }, s42p6: { x: 1310, y: 2155 }, s42p8: { x: 1409, y: 2155 }, s42p10: { x: 1507, y: 2140 },
  s42p13: { x: 1654, y: 2120 }, s42p15: { x: 1753, y: 2112 }, s42p17: { x: 1852, y: 2109 }, s42p19: { x: 1951, y: 2106 },
  s42p22: { x: 2100, y: 2108 }, s43p2: { x: -1603, y: 1034 }, s43p4: { x: -1701, y: 1035 }, s43p6: { x: -1798, y: 1052 },
  s43p9: { x: -1934, y: 1109 }, s43p11: { x: -2012, y: 1168 }, s43p15: { x: -2246, y: 1346 }, s43p18: { x: -2350, y: 1450 },
  s44p0: { x: -2062, y: 1276 }, s44p2: { x: -1984, y: 1330 }, s44p4: { x: -1935, y: 1415 }, s44p6: { x: -1872, y: 1483 },
  s44p8: { x: -1837, y: 1575 }, s44p10: { x: -1793, y: 1663 }, s44p13: { x: -1748, y: 1804 }, s44p14: { x: -1742, y: 1852 },
  s44p17: { x: -1799, y: 1988 }, s45p1: { x: -1488, y: -307 }, s46p0: { x: -1730, y: -409 }, s46p2: { x: -1820, y: -365 },
  s46p5: { x: -1916, y: -250 }, s46p7: { x: -1964, y: -163 }, s46p10: { x: -2019, y: -24 }, s46p12: { x: -2085, y: 52 },
  s46p13: { x: -2118, y: 90 }, s46p15: { x: -2173, y: 175 }, s46p17: { x: -2206, y: 270 }, s46p19: { x: -2234, y: 366 },
  s46p21: { x: -2223, y: 464 }, s46p24: { x: -2156, y: 598 }, s46p27: { x: -2219, y: 734 }, s46p30: { x: -2310, y: 853 },
  s46p32: { x: -2326, y: 948 }, s46p34: { x: -2272, y: 1033 }, s46p37: { x: -2161, y: 1131 }, s46p39: { x: -2117, y: 1218 },
  s47p1: { x: -1989, y: 2103 }, s47p3: { x: -2089, y: 2101 }, s47p4: { x: -2139, y: 2104 }, s48p0: { x: 2274, y: 617 },
  s48p2: { x: 2351, y: 682 }, s48p4: { x: 2446, y: 712 }, s48p5: { x: 2493, y: 731 }, s48p7: { x: 2586, y: 766 },
  s48p9: { x: 2686, y: 770 }, s48p11: { x: 2787, y: 774 }, s48p13: { x: 2886, y: 754 }, s48p15: { x: 2984, y: 735 },
  s48p16: { x: 3035, y: 735 }, s48p18: { x: 3134, y: 748 }, s48p20: { x: 3234, y: 765 }, s48p22: { x: 3308, y: 827 },
  s48p24: { x: 3255, y: 1009 }, s48p26: { x: 3218, y: 1102 }, s48p28: { x: 3211, y: 1202 }, s48p29: { x: 3234, y: 1247 },
  s48p32: { x: 3360, y: 1327 }, s48p34: { x: 3457, y: 1319 }, s48p35: { x: 3506, y: 1306 }, s49p1: { x: 3700, y: 1258 },
  s49p4: { x: 3835, y: 1202 }, s49p6: { x: 3935, y: 1195 }, s49p8: { x: 4020, y: 1141 }, s49p10: { x: 4105, y: 1088 },
  s49p12: { x: 4198, y: 1051 }, s49p14: { x: 4298, y: 1042 }, s49p17: { x: 4543, y: 1088 }, s49p19: { x: 4640, y: 1084 },
  s49p22: { x: 4763, y: 1146 }, s49p24: { x: 4863, y: 1131 }, s50p2: { x: 4916, y: 960 }, s50p5: { x: 4918, y: 814 },
  s51p1: { x: 2471, y: -458 }, s51p2: { x: 2522, y: -455 }, s51p4: { x: 2622, y: -448 }, s51p5: { x: 2672, y: -441 },
  s51p7: { x: 2771, y: -428 }, s51p8: { x: 2821, y: -421 }, s51p10: { x: 2921, y: -410 }, s51p12: { x: 3021, y: -410 },
  s51p13: { x: 3072, y: -410 }, s51p15: { x: 3172, y: -410 }, s51p16: { x: 3222, y: -409 }, s51p18: { x: 3318, y: -378 },
  s51p20: { x: 3410, y: -338 }, s51p22: { x: 3503, y: -299 }, s51p24: { x: 3600, y: -275 }, s51p26: { x: 3700, y: -262 },
  s51p28: { x: 3800, y: -250 }, s51p30: { x: 3900, y: -262 }, s52p1: { x: 4095, y: -288 }, s52p3: { x: 4173, y: -351 },
  s52p4: { x: 4212, y: -383 }, s52p6: { x: 4289, y: -447 }, s52p7: { x: 4328, y: -480 }, s52p10: { x: 4474, y: -504 },
  s53p1: { x: 4100, y: -248 }, s53p2: { x: 4151, y: -245 }, s53p4: { x: 4251, y: -238 }, s53p6: { x: 4351, y: -231 },
  s53p7: { x: 4401, y: -228 }, s53p9: { x: 4502, y: -227 }, s53p11: { x: 4602, y: -227 }, s53p13: { x: 4703, y: -226 },
  s53p15: { x: 4802, y: -211 }, s54p2: { x: 4815, y: -53 }, s54p3: { x: 4848, y: -21 }, s54p6: { x: 4986, y: 26 },
  s54p8: { x: 5078, y: 61 }, s55p0: { x: 4847, y: 1173 }, s55p2: { x: 4800, y: 1260 }, s55p4: { x: 4753, y: 1347 },
  s55p6: { x: 4693, y: 1425 }, s55p9: { x: 4578, y: 1517 }, s55p12: { x: 4440, y: 1566 }, s55p15: { x: 4245, y: 1560 },
  s55p17: { x: 4147, y: 1546 }, s55p18: { x: 4098, y: 1541 }, s55p20: { x: 4000, y: 1531 }, s55p23: { x: 3852, y: 1530 },
  s55p26: { x: 3707, y: 1555 }, s57p1: { x: 5233, y: 182 }, s57p3: { x: 5323, y: 227 }, s57p5: { x: 5404, y: 287 },
  s57p8: { x: 5483, y: 438 }, s57p10: { x: 5519, y: 533 }, s57p12: { x: 5569, y: 621 }, s57p14: { x: 5605, y: 716 },
  s57p16: { x: 5631, y: 812 }, s57p17: { x: 5662, y: 852 }, s57p18: { x: 5706, y: 873 }, s57p20: { x: 5805, y: 862 },
  s57p22: { x: 5905, y: 860 }, s57p24: { x: 5996, y: 898 }, s59p1: { x: 6140, y: 847 }, s59p3: { x: 6215, y: 790 },
  s59p6: { x: 6356, y: 761 }, s59p9: { x: 6498, y: 785 }, s60p0: { x: 6691, y: 769 }, s60p2: { x: 6793, y: 768 },
  s60p3: { x: 6843, y: 766 }, s60p4: { x: 6894, y: 762 }, s60p5: { x: 6945, y: 754 }, s60p7: { x: 7034, y: 709 },
  s61p0: { x: 7109, y: 649 }, s61p2: { x: 7210, y: 652 }, s61p4: { x: 7312, y: 659 }, s61p5: { x: 7363, y: 657 },
  s61p7: { x: 7462, y: 643 }, s61p9: { x: 7561, y: 666 }, s61p11: { x: 7657, y: 635 }, s61p13: { x: 7755, y: 641 },
  s61p15: { x: 7847, y: 599 }, s61p16: { x: 7891, y: 574 }, s61p18: { x: 7989, y: 546 }, s62p1: { x: 8140, y: 525 },
  s62p3: { x: 8240, y: 519 }, s62p5: { x: 8341, y: 514 }, s62p7: { x: 8442, y: 506 }, s62p9: { x: 8541, y: 523 },
  s62p10: { x: 8590, y: 533 }, s63p2: { x: 8744, y: 666 }, s64p0: { x: 8712, y: 499 }, s64p2: { x: 8720, y: 397 },
  s64p3: { x: 8725, y: 346 }, s64p4: { x: 8754, y: 306 }, s64p6: { x: 8831, y: 261 }, s64p8: { x: 8909, y: 207 },
  s64p10: { x: 8983, y: 149 }, s64p11: { x: 8996, y: 113 }, s64p12: { x: 9041, y: 90 }, s64p14: { x: 9121, y: 29 },
  s65p0: { x: 9124, y: -117 }, s65p1: { x: 9106, y: -163 }, s65p3: { x: 9023, y: -214 }, s65p6: { x: 8876, y: -236 },
  s65p8: { x: 8777, y: -233 }, s65p10: { x: 8678, y: -238 }, s65p12: { x: 8579, y: -243 }, s66p1: { x: 8381, y: -242 },
  s66p3: { x: 8287, y: -255 }, s66p6: { x: 8140, y: -260 }, s66p9: { x: 8011, y: -321 }, s66p11: { x: 7920, y: -352 },
  s66p13: { x: 7823, y: -372 }, s66p16: { x: 7698, y: -452 }, s66p19: { x: 7565, y: -517 }, s66p20: { x: 7516, y: -524 },
  s67p0: { x: 7390, y: -462 }, s67p2: { x: 7298, y: -440 }, s67p4: { x: 7201, y: -442 }, s67p7: { x: 7060, y: -477 },
  s67p10: { x: 6919, y: -509 }, s68p0: { x: 6730, y: -462 }, s68p2: { x: 6630, y: -455 }, s68p4: { x: 6528, y: -455 },
  s68p6: { x: 6427, y: -455 }, s68p7: { x: 6377, y: -452 }, s68p9: { x: 6278, y: -435 }, s68p11: { x: 6184, y: -397 },
  s68p13: { x: 6094, y: -352 }, s68p15: { x: 6003, y: -307 }, s68p19: { x: 5786, y: -178 }, s68p20: { x: 5741, y: -155 },
  s68p22: { x: 5650, y: -110 }, s68p23: { x: 5605, y: -87 }, s68p25: { x: 5517, y: -37 }, s68p26: { x: 5474, y: -11 },
  s68p27: { x: 5430, y: 15 }, s68p28: { x: 5387, y: 41 }, s68p30: { x: 5295, y: 82 }, s68p31: { x: 5248, y: 102 },
  s69p1: { x: 6171, y: 1083 }, s69p3: { x: 6247, y: 1145 }, s69p5: { x: 6330, y: 1203 }, s69p7: { x: 6368, y: 1294 },
  s69p9: { x: 6355, y: 1394 }, s69p11: { x: 6302, y: 1480 }, s69p13: { x: 6240, y: 1561 }, s69p15: { x: 6206, y: 1655 },
  s69p16: { x: 6211, y: 1706 }, s69p18: { x: 6242, y: 1801 }, x1n0: { x: -469, y: 901 }, x4n1: { x: 762, y: 1133 },
  x4n8: { x: -748, y: 183 }, x9n0: { x: -345, y: 1830 }, x9n1: { x: 1035, y: 2060 },
} as const satisfies Record<string, Pt>;

export type TrailNode = keyof typeof TRAIL_NODES;

/** Junctions a released version saved under a name the map no longer has, and the junction that stands there now. */
const RENAMED_NODES: Readonly<Record<string, TrailNode>> = {
  // 1.1.6: the end of the path by the Maker Barn; the shop's path was drawn through it (ow-04).
  s11p10: 's40p0',
};

/** A saved junction id, if the map still has it, maybe under a new name (saved ids outlive map changes). */
export function trailNode(id: string | undefined): TrailNode | undefined {
  if (id !== undefined && Object.hasOwn(RENAMED_NODES, id)) return RENAMED_NODES[id];
  return id !== undefined && Object.hasOwn(TRAIL_NODES, id) ? (id as TrailNode) : undefined;
}

/**
 * The plaza ring, walked round in order from plazaNE back to `plaza` (its north point). Its last step,
 * plaza to plazaNE, is two trail steps through `s17p0`, where his north-east path (stroke 4) starts on the ring.
 */
export const PLAZA_RING: readonly TrailNode[] = ['plazaNE', 'plazaE', 'plazaSE', 'plazaSSE', 'plazaS', 'plazaSSW', 'plazaSW', 'plazaW', 'plazaNW', 'plaza'];

export const TRAIL_EDGES: readonly (readonly [TrailNode, TrailNode])[] = [
  ...PLAZA_RING.slice(1).map((node, i) => [PLAZA_RING[i]!, node] as const),
  // Holiday cabins in Ramble Hollow (0, 0).
  ['plaza', 'hanukkah'],
  ['plazaW', 'christmas'],
  ['plazaNW', 'christmas'],
  ['plazaE', 'kwanzaa'],
  // North Whisper Woods & outer pine loop ((0,-1), (-1,-1), (1,-1)).
  ['plazaNW', 'pineGate'],
  // West Sled Hill & West Town (-1, 0).
  ['sledHill', 'westGate'],
  // East Shell Shore Coast (1, 0).
  ['plazaSE', 'shoreBend'],
  ['beachPath', 'coast'],
  ['coast', 'sands'],
  // South-east Meadow, Market, Farm & Dress-up House (1, 1).
  ['coastGate', 'meadowTurn'],
  ['meadowTurn', 'meadowPath'],
  ['market', 'marketMid'],
  // South & South-west Yards ((0, 1) and (-1, 1)).
  // The north-east coast's stops.
  ['neCoast', 'treasureMapStop'],
  // Builder proposals (content/devmap/exports/2026-12-19-proposals.json): the west shore walk.
  ['coast', 'westShore1'], ['westShore1', 'westShore2'], ['westShore2', 'westShore3'], ['westShore3', 'westShore4'],
  ['westShore4', 'westShore5'], ['westShore5', 'rhymeBasketStop'],
  // The woods trail bends round the xylophone, not through it (content/devmap/exports/2026-12-20-tidy.json).
  ['northTrail', 'woodsBend'], ['woodsBend', 'woods'],
  // Trails between junctions from Dev Mode export content/devmap/exports/2026-12-20-follow.json (npm run devmap:apply).
  // Trails between junctions from Dev Mode export content/devmap/exports/2026-12-22-bridge-north.json (npm run devmap:apply).
  ['plazaW', 'sledHill'],
  // Trails between junctions from Dev Mode export content/devmap/exports/2026-12-30-west.json (npm run devmap:apply).
  ['bridgeFoot', 'painting'], ['lakeDeck', 'lakeShore'],
  // Trails between junctions from Dev Mode export content/devmap/exports/2027-01-02-islands.json (npm run devmap:apply).
  ['beachWay', 'pier'],
  // Trails along the drawn paths (Dev Mode exports in content/devmap/exports/ (2026-12-19.json, 2026-12-19-proposals.json, 2026-12-20-fixes.json, 2026-12-20-paths.json, 2026-12-20-tidy.json, 2026-12-20-follow.json, 2026-12-22-treasures.json, 2026-12-22-bridge-north.json, 2026-12-29-south.json, 2026-12-30-west.json, 2026-12-31-orchard.json, 2027-01-01-coast.json, 2027-01-02-islands.json), npm run devmap:apply; each export says who drew it).
  ['s1p2', 's1p4'], ['s1p2', 's3p10'], ['s1p2', 'letters'], ['s1p4', 's1p6'], ['s1p6', 'mail'],
  ['s1p8', 's1p9'], ['s1p8', 'mail'], ['s1p9', 's1p11'], ['s1p11', 's1p13'], ['s1p13', 'southWestBend'],
  ['s1p14', 's1p16'], ['s1p14', 'southWestBend'], ['s1p16', 's1p17'], ['s1p17', 's1p18'], ['s1p18', 'plazaSW'],
  ['s3p2', 's6p3'], ['s3p2', 's35p0'], ['s3p2', 'swMeadow'], ['s3p5', 's5p2'], ['s3p5', 's34p12'],
  ['s3p5', 's35p0'], ['s3p10', 'x1n0'], ['s4p0', 's4p2'], ['s4p2', 'x1n0'], ['s4p5', 's4p7'],
  ['s4p5', 'x1n0'], ['s4p7', 's38p1'], ['s5p2', 'writing'], ['s7p2', 's7p5'], ['s7p2', 's8p2'],
  ['s7p2', 'swMeadow'], ['s8p2', 's9p0'], ['s9p0', 's9p2'], ['s9p2', 's9p4'], ['s9p4', 'bridgeRoad'],
  ['s9p4', 'sounds'], ['s10p0', 's10p2'], ['s10p0', 'shoreBend'], ['s10p2', 's10p5'], ['s10p5', 's10p6'],
  ['s10p6', 's10p8'], ['s10p8', 'shore'], ['s11p0', 's11p2'], ['s11p0', 'shore'], ['s11p2', 's11p3'],
  ['s11p2', 's12p2'], ['s11p3', 'market'], ['s11p6', 's11p9'], ['s11p6', 'market'], ['s11p9', 's40p0'],
  ['s12p2', 'meadowPath'], ['s12p6', 'farm'], ['s12p6', 'meadowPath'], ['s13p3', 'coastGate'], ['s13p3', 'shore'],
  ['s13p4', 'beachPath'], ['s13p4', 'coastGate'], ['s14p0', 's14p2'], ['s14p2', 's14p4'], ['s14p4', 'nwPines'],
  ['s14p5', 's14p7'], ['s14p5', 'nwPines'], ['s14p7', 's14p9'], ['s14p7', 's15p1'], ['s14p9', 's14p11'],
  ['s14p11', 's14p13'], ['s14p13', 's14p15'], ['s14p15', 's14p17'], ['s14p15', 'nwClearing'], ['s14p17', 's14p19'],
  ['s14p19', 's36p23'], ['s14p19', 'westMeadow'], ['s14p20', 's33p3'], ['s14p20', 'westMeadow'], ['s15p1', 's15p3'],
  ['s15p3', 's15p5'], ['s15p5', 's15p7'], ['s15p7', 's15p9'], ['s15p9', 'northTrail'], ['s15p10', 's15p12'],
  ['s15p10', 'northTrail'], ['s15p12', 's15p14'], ['s15p14', 's15p16'], ['s15p16', 's15p18'], ['s15p18', 'neOverlook'],
  ['s17p0', 'plaza'], ['s17p0', 'plazaNE'], ['s17p2', 's17p4'], ['s17p2', 'plazaNE'], ['s17p4', 's17p6'],
  ['s17p6', 's17p8'], ['s17p8', 's17p10'], ['s17p10', 's17p12'], ['s17p12', 's17p14'], ['s17p12', 's20p10'],
  ['s17p14', 's18p0'], ['s18p0', 's18p3'], ['s18p3', 's18p5'], ['s18p5', 's18p8'], ['s18p8', 'neCoast'],
  ['s19p0', 's19p2'], ['s19p0', 'neOverlook'], ['s19p2', 's19p4'], ['s19p4', 's19p5'], ['s19p5', 's19p7'],
  ['s19p7', 's19p9'], ['s19p9', 's19p10'], ['s19p10', 's19p12'], ['s19p12', 's19p13'], ['s19p13', 'neCoast'],
  ['s20p0', 's20p2'], ['s20p0', 's21p2'], ['s20p0', 'rhymeBasketStop'], ['s20p2', 's20p9'], ['s20p9', 's20p10'],
  ['s21p2', 'westShore4'], ['s22p1', 's22p3'], ['s22p1', 'farm'], ['s22p3', 's22p5'], ['s22p5', 's23p0'],
  ['s23p0', 's23p1'], ['s23p0', 'house'], ['s23p1', 's23p3'], ['s24p2', 's24p4'], ['s24p2', 's40p0'],
  ['s24p4', 's24p6'], ['s24p6', 'x4n1'], ['s25p0', 's25p2'], ['s25p2', 'x4n1'], ['s26p0', 's37p6'],
  ['s26p0', 'x4n1'], ['s26p4', 's29p0'], ['s26p4', 'x4n1'], ['s27p0', 's27p2'], ['s27p2', 'x4n1'],
  ['s28p0', 's28p2'], ['s28p2', 'x4n1'], ['s29p0', 'maker'], ['s30p0', 's30p3'], ['s30p3', 'x4n1'],
  ['s31p0', 's31p2'], ['s31p0', 'numbers'], ['s31p2', 'x4n1'], ['s32p0', 's32p2'], ['s32p0', 'numbers'],
  ['s32p2', 's32p3'], ['s32p3', 'x4n1'], ['s33p3', 's33p6'], ['s33p6', 's33p9'], ['s33p9', 's33p11'],
  ['s33p11', 'sledHill'], ['s34p12', 'x1n0'], ['s35p0', 's35p2'], ['s35p2', 's35p5'], ['s35p5', 's35p8'],
  ['s35p8', 's35p10'], ['s35p10', 's35p12'], ['s35p12', 'x4n8'], ['s36p0', 's36p2'], ['s36p0', 'lakeRoad'],
  ['s36p2', 's36p5'], ['s36p5', 's36p7'], ['s36p7', 's36p9'], ['s36p9', 'calm'], ['s36p10', 's36p12'],
  ['s36p10', 'calm'], ['s36p12', 'x4n8'], ['s36p17', 's36p19'], ['s36p17', 'x4n8'], ['s36p19', 's36p21'],
  ['s36p21', 'westMeadow'], ['s36p23', 'westMeadow'], ['s37p6', 's37p8'], ['s37p8', 'x4n1'], ['s38p1', 's38p2'],
  ['s38p2', 's38p5'], ['s38p5', 's38p7'], ['s38p7', 'bellStop'], ['s38p10', 's38p12'], ['s38p10', 'bellStop'],
  ['s38p12', 's38p14'], ['s38p14', 'x9n0'], ['s38p19', 's38p21'], ['s38p19', 'x9n0'], ['s40p0', 's40p2'],
  ['s40p2', 's40p4'], ['s40p4', 's40p6'], ['s40p6', 's40p8'], ['s40p8', 's40p9'], ['s40p9', 's40p11'],
  ['s40p11', 's40p13'], ['s40p13', 'duckStop'], ['s40p15', 's40p16'], ['s40p15', 'duckStop'], ['s40p16', 'x9n1'],
  ['s41p2', 's41p4'], ['s41p2', 'x9n1'], ['s41p4', 's41p7'], ['s41p7', 'shapes'], ['s42p2', 's42p4'],
  ['s42p2', 'x9n1'], ['s42p4', 's42p6'], ['s42p6', 's42p8'], ['s42p8', 's42p10'], ['s42p10', 's42p13'],
  ['s42p13', 's42p15'], ['s42p15', 's42p17'], ['s42p17', 's42p19'], ['s42p19', 's42p22'], ['s43p2', 's43p4'],
  ['s43p2', 'bridgeRoad'], ['s43p4', 's43p6'], ['s43p6', 's43p9'], ['s43p9', 's43p11'], ['s43p11', 'bridgeFoot'],
  ['s43p15', 's43p18'], ['s43p15', 'painting'], ['s44p0', 's44p2'], ['s44p0', 'bridgeFoot'], ['s44p2', 's44p4'],
  ['s44p4', 's44p6'], ['s44p6', 's44p8'], ['s44p8', 's44p10'], ['s44p10', 's44p13'], ['s44p13', 's44p14'],
  ['s44p14', 's44p17'], ['s44p17', 'orchardTable'], ['s45p1', 'lakeDeck'], ['s45p1', 'lakeRoad'], ['s46p0', 's46p2'],
  ['s46p0', 'lakeShore'], ['s46p2', 's46p5'], ['s46p5', 's46p7'], ['s46p7', 's46p10'], ['s46p10', 's46p12'],
  ['s46p12', 's46p13'], ['s46p13', 's46p15'], ['s46p15', 's46p17'], ['s46p17', 's46p19'], ['s46p19', 's46p21'],
  ['s46p21', 's46p24'], ['s46p24', 's46p27'], ['s46p27', 's46p30'], ['s46p30', 's46p32'], ['s46p32', 's46p34'],
  ['s46p34', 's46p37'], ['s46p37', 's46p39'], ['s46p39', 'bridgeFoot'], ['s47p1', 's47p3'], ['s47p1', 'orchardTable'],
  ['s47p3', 's47p4'], ['s47p4', 'orchardApples'], ['s48p0', 's48p2'], ['s48p0', 'sands'], ['s48p2', 's48p4'],
  ['s48p4', 's48p5'], ['s48p5', 's48p7'], ['s48p7', 's48p9'], ['s48p9', 's48p11'], ['s48p11', 's48p13'],
  ['s48p13', 's48p15'], ['s48p15', 's48p16'], ['s48p16', 's48p18'], ['s48p18', 's48p20'], ['s48p20', 's48p22'],
  ['s48p22', 'coastRock'], ['s48p24', 's48p26'], ['s48p24', 'coastRock'], ['s48p26', 's48p28'], ['s48p28', 's48p29'],
  ['s48p29', 's48p32'], ['s48p32', 's48p34'], ['s48p34', 's48p35'], ['s48p35', 'coastStones'], ['s49p1', 's49p4'],
  ['s49p1', 'coastStones'], ['s49p4', 's49p6'], ['s49p6', 's49p8'], ['s49p8', 's49p10'], ['s49p10', 's49p12'],
  ['s49p12', 's49p14'], ['s49p14', 'sandbar'], ['s49p17', 's49p19'], ['s49p17', 'sandbar'], ['s49p19', 's49p22'],
  ['s49p22', 's49p24'], ['s49p24', 'huts'], ['s50p2', 's50p5'], ['s50p2', 'huts'], ['s50p5', 'hutsEnd'],
  ['s51p1', 's51p2'], ['s51p1', 'treasureMapStop'], ['s51p2', 's51p4'], ['s51p4', 's51p5'], ['s51p5', 's51p7'],
  ['s51p7', 's51p8'], ['s51p8', 's51p10'], ['s51p10', 's51p12'], ['s51p12', 's51p13'], ['s51p13', 's51p15'],
  ['s51p15', 's51p16'], ['s51p16', 's51p18'], ['s51p18', 's51p20'], ['s51p20', 's51p22'], ['s51p22', 's51p24'],
  ['s51p24', 's51p26'], ['s51p26', 's51p28'], ['s51p28', 's51p30'], ['s51p30', 'oasis'], ['s52p1', 's52p3'],
  ['s52p1', 'oasis'], ['s52p3', 's52p4'], ['s52p4', 's52p6'], ['s52p6', 's52p7'], ['s52p7', 's52p10'],
  ['s52p10', 'oasisPalm'], ['s53p1', 's53p2'], ['s53p1', 'oasis'], ['s53p2', 's53p4'], ['s53p4', 's53p6'],
  ['s53p6', 's53p7'], ['s53p7', 's53p9'], ['s53p9', 's53p11'], ['s53p11', 's53p13'], ['s53p13', 's53p15'],
  ['s53p15', 'breadOvens'], ['s54p2', 's54p3'], ['s54p2', 'breadOvens'], ['s54p3', 's54p6'], ['s54p6', 's54p8'],
  ['s54p8', 'duneEnd'], ['s55p0', 's55p2'], ['s55p0', 'huts'], ['s55p2', 's55p4'], ['s55p4', 's55p6'],
  ['s55p6', 's55p9'], ['s55p9', 's55p12'], ['s55p12', 'barnView'], ['s55p12', 'southBank'], ['s55p15', 's55p17'],
  ['s55p15', 'southBank'], ['s55p17', 's55p18'], ['s55p18', 's55p20'], ['s55p20', 's55p23'], ['s55p23', 's55p26'],
  ['s55p26', 'starfishSand'], ['s57p1', 's57p3'], ['s57p1', 'duneEnd'], ['s57p3', 's57p5'], ['s57p5', 'hillTop'],
  ['s57p8', 's57p10'], ['s57p8', 'hillTop'], ['s57p10', 's57p12'], ['s57p12', 's57p14'], ['s57p14', 's57p16'],
  ['s57p16', 's57p17'], ['s57p17', 's57p18'], ['s57p18', 's57p20'], ['s57p20', 's57p22'], ['s57p22', 's57p24'],
  ['s57p24', 'beachWay'], ['s59p1', 's59p3'], ['s59p1', 'beachWay'], ['s59p3', 's59p6'], ['s59p6', 's59p9'],
  ['s59p9', 'stage'], ['s60p0', 's60p2'], ['s60p0', 'stage'], ['s60p2', 's60p3'], ['s60p3', 's60p4'],
  ['s60p4', 's60p5'], ['s60p5', 's60p7'], ['s60p7', 'skipStones'], ['s61p0', 's61p2'], ['s61p0', 'skipStones'],
  ['s61p2', 's61p4'], ['s61p4', 's61p5'], ['s61p5', 's61p7'], ['s61p7', 's61p9'], ['s61p9', 's61p11'],
  ['s61p11', 's61p13'], ['s61p13', 's61p15'], ['s61p15', 's61p16'], ['s61p16', 's61p18'], ['s61p18', 'islandOne'],
  ['s62p1', 's62p3'], ['s62p1', 'islandOne'], ['s62p3', 's62p5'], ['s62p5', 's62p7'], ['s62p7', 's62p9'],
  ['s62p9', 's62p10'], ['s62p10', 'islandHouses'], ['s63p2', 'islandHouses'], ['s63p2', 'southTip'], ['s64p0', 's64p2'],
  ['s64p0', 'islandHouses'], ['s64p2', 's64p3'], ['s64p3', 's64p4'], ['s64p4', 's64p6'], ['s64p6', 's64p8'],
  ['s64p8', 's64p10'], ['s64p10', 's64p11'], ['s64p11', 's64p12'], ['s64p12', 's64p14'], ['s64p14', 'islandTwo'],
  ['s65p0', 's65p1'], ['s65p0', 'islandTwo'], ['s65p1', 's65p3'], ['s65p3', 's65p6'], ['s65p6', 's65p8'],
  ['s65p8', 's65p10'], ['s65p10', 's65p12'], ['s65p12', 'islandWest'], ['s66p1', 's66p3'], ['s66p1', 'islandWest'],
  ['s66p3', 's66p6'], ['s66p6', 's66p9'], ['s66p9', 's66p11'], ['s66p11', 's66p13'], ['s66p13', 's66p16'],
  ['s66p16', 's66p19'], ['s66p19', 's66p20'], ['s66p20', 'hamlet'], ['s67p0', 's67p2'], ['s67p0', 'hamlet'],
  ['s67p2', 's67p4'], ['s67p4', 's67p7'], ['s67p7', 's67p10'], ['s67p10', 'bayRocks'], ['s68p0', 's68p2'],
  ['s68p0', 'bayRocks'], ['s68p2', 's68p4'], ['s68p4', 's68p6'], ['s68p6', 's68p7'], ['s68p7', 's68p9'],
  ['s68p9', 's68p11'], ['s68p11', 's68p13'], ['s68p13', 's68p15'], ['s68p15', 'bay'], ['s68p19', 's68p20'],
  ['s68p19', 'bay'], ['s68p20', 's68p22'], ['s68p22', 's68p23'], ['s68p23', 's68p25'], ['s68p25', 's68p26'],
  ['s68p26', 's68p27'], ['s68p27', 's68p28'], ['s68p28', 's68p30'], ['s68p30', 's68p31'], ['s68p31', 'duneEnd'],
  ['s69p1', 's69p3'], ['s69p1', 'pier'], ['s69p3', 's69p5'], ['s69p5', 's69p7'], ['s69p7', 's69p9'],
  ['s69p9', 's69p11'], ['s69p11', 's69p13'], ['s69p13', 's69p15'], ['s69p15', 's69p16'], ['s69p16', 's69p18'],
  ['s69p18', 'lemonTrees'], ['x9n0', 'words'],
];

export interface HomeSpot {
  /** Sign art file (public/assets/lantern/signs/<id>.webp) and the node the guide stands on. */
  id: TrailNode;
  /** The place in `places.ts` this sign leads to; omitted for a painted `room` and for a sign with `doors`. */
  placeId?: string;
  /** The room the sign opens: the one by its building. Every sign of a place has one. */
  zoneId?: string;
  /**
   * All the rooms behind this sign, in the order they stand side by side (`zonesOf` in worlds.ts): `zoneId` and
   * the ones reached from it by archways. Each room of a place is behind exactly one sign; between two rooms
   * with different signs the archway leads outside (`archway` in src/core/navigation.ts).
   */
  zoneIds?: readonly string[];
  /** What a child learns behind this sign, when that is not the whole place's label (`skill` in places.ts). */
  skill?: string;
  /** The sign's name on the picture map, when it is not the whole place's (`placeCaption` in places.ts). */
  name?: string;
  /** A painted room that is not a learning place (the Dress-up House). Opens with the same card. */
  room?: boolean;
  /**
   * An open-air sign (ow-10): no room behind it. The games of other places that stand beside it on the map, as
   * '<place>/<game>'; each is in HOME_DOORS. A sign has a room or doors, never both.
   */
  doors?: readonly string[];
  /** The short word shown with the sign's picture on the "go in?" card, after a tap. */
  word: string;
  /** Where the signpost's foot stands. */
  sign: Pt;
  /** Its skill label stands under the foot, not over the board: where the signs of its games and the guide are right above it. */
  labelUnder?: boolean;
  /**
   * The foot of the building's front door, where its exit moment plays (PANT-2666).
   * Only spots with a painted building have one; the others use the spot's node.
   */
  door?: Pt;
}

export const HOME_SPOTS: readonly HomeSpot[] = [
  // Center town (0, 0): Holiday cabin signposts tucked right beside each cottage yard, clear of doors & lanterns.
  { id: 'christmas', placeId: 'christmas', zoneId: 'main', zoneIds: ['main', 'gingerbread-lane', 'snow-yard'], word: 'Christmas', sign: { x: 350, y: 487 }, door: { x: 460, y: 410 } },
  { id: 'hanukkah', placeId: 'hanukkah', zoneId: 'main', zoneIds: ['main', 'window-street'], word: 'Hanukkah', sign: { x: 879, y: 342 }, door: { x: 746, y: 284 } },
  { id: 'kwanzaa', placeId: 'kwanzaa', zoneId: 'main', zoneIds: ['main', 'harvest-yard'], word: 'Kwanzaa', sign: { x: 1163, y: 600 }, door: { x: 1076, y: 452 } },
  // The towns round the village, 3 tiles wide and 4 high (order preserved for stable skill-label reporting). A place's first sign
  // here is the one used when only the place is known (`spotFor`).
  { id: 'letters', placeId: 'letters', zoneId: 'sprout-patch', zoneIds: ['sprout-patch', 'block-bridge'], skill: 'Letters', word: 'Letters', sign: { x: -460, y: 1140 } },
  // The book house (ow-02): the Reading Cabin has a sign of its own, in the snow by the front of the house.
  { id: 'sounds', placeId: 'letters', zoneId: 'main', zoneIds: ['main'], skill: 'Sounds and reading', name: 'Reading Cabin', word: 'Sounds', sign: { x: -1210, y: 1230 } },
  // The schoolhouse (ow-04): the Word Tree library. Picture Pond is through its archway only for a child locked in there: its games are at Word Beach (`movedOut`). No path of stones leads
  // round to the school's door, so the sign stands on the grass by its wall, next to the painted path.
  { id: 'words', placeId: 'letters', zoneId: 'word-tree', zoneIds: ['picture-pond', 'word-tree'], skill: 'Words and spelling', name: 'Word Tree', word: 'Words', sign: { x: -570, y: 1860 } },
  { id: 'writing', placeId: 'writing', zoneId: 'main', zoneIds: ['main', 'little-letters'], word: 'Writing', sign: { x: -600, y: 760 } },
  // The red letter box (ow-02): the Paper Porch, with Loop Lane through its archway.
  { id: 'mail', placeId: 'writing', zoneId: 'paper-porch', zoneIds: ['loop-lane', 'paper-porch'], skill: 'Joined writing and cards', name: 'Paper Porch', word: 'Mail', sign: { x: -65, y: 917 } },
  { id: 'numbers', placeId: 'numbers', zoneId: 'main', zoneIds: ['main', 'hop-dock'], word: 'Counting', sign: { x: 636, y: 1217 } },
  // The farm shop (ow-04): the Shape Shop. Number Pier is through its archway only for a child locked in there: its games are at the pier (`movedOut`).
  { id: 'shapes', placeId: 'numbers', zoneId: 'shape-shop', zoneIds: ['number-pier', 'shape-shop'], skill: 'Shapes', name: 'Shape Shop', word: 'Shapes', sign: { x: 745, y: 1985 }, door: { x: 558, y: 1950 } },
  { id: 'woods', placeId: 'woods', zoneId: 'main', zoneIds: ['main', 'firefly-glen'], word: 'Woods', sign: { x: 600, y: -520 } },
  { id: 'shore', placeId: 'shore', zoneId: 'main', zoneIds: ['main', 'tide-rocks'], word: 'Shore', sign: { x: 2148, y: 515 } },
  { id: 'maker', placeId: 'maker', zoneId: 'main', zoneIds: ['main'], word: 'Making', sign: { x: 1212, y: 1072 } },
  { id: 'calm', placeId: 'calm', zoneId: 'main', zoneIds: ['main', 'music-pond'], word: 'Clouds', sign: { x: -1126, y: 232 } },
  { id: 'house', room: true, word: 'House', sign: { x: 2335, y: 1358 }, door: { x: 2526, y: 1376 } },
  // The painting orchard (ow-10): on the grass by the west foot of the stone bridge, the river behind it.
  { id: 'painting', doors: ['calm/free-draw', 'calm/coloring', 'calm/dot-to-dot'], skill: 'Drawing and painting', name: 'Painting', word: 'Painting', sign: { x: -2115, y: 1120 } },
  // Word Beach (ow-18): on the sand where the stepping stones come ashore, the five huts behind it.
  { id: 'huts', doors: ['letters/first-sound', 'letters/rhyme-time', 'letters/picture-word', 'letters/blend-it', 'letters/missing-letter', 'letters/syllable-clap'], skill: 'Hearing and building words', name: 'Word Beach', word: 'Word Beach', sign: { x: 5010, y: 1200 }, labelUnder: true },
  // Number Pier (ow-22): on the sand before the pier, above the felt fish.
  { id: 'pier', doors: ['numbers/number-line', 'numbers/order-numbers', 'numbers/missing-number', 'numbers/hungry-fish', 'numbers/skip-count'], skill: 'Number order and counting on', name: 'Number Pier', word: 'Number Pier', sign: { x: 6281, y: 925 }, labelUnder: true },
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
    critters: [{ x: 1960, y: 568 }, { x: 2560, y: 672 }],
  },
];

/**
 * A door on the map (ow-10, "second door"): a game of a place with rooms of its own that stands on the map. Its
 * star, level and sticker are those of `placeId`, and the place keeps its rooms (it is not `playedAtHome`). Since
 * ow-14 the door is the only way in for a child who can walk there: see `livesAtDoor`.
 * With no `node` of its own it is played from its sign's junction (the HOME_SPOTS sign that lists it in `doors`).
 */
export interface HomeDoor extends HomeGame {
  placeId: string;
  /** The painted thing that opens the game as well: centre and size in painting px. The easel's is its sheet. With an `outline`, only what is inside it. */
  thing: Pt & { width: number; height: number; outline?: readonly Pt[] };
}

const hut = (game: keyof typeof BEACH_HUTS): HomeDoor['thing'] => ({ ...boxRound(BEACH_HUTS[game]), outline: BEACH_HUTS[game] });
const atPier = (game: keyof typeof PIER_THINGS): HomeDoor['thing'] => ({ ...boxRound(PIER_THINGS[game]), outline: PIER_THINGS[game] });

/** The painting orchard's three, the six at the huts of Word Beach, and the five at Number Pier. Each round sign stands on open grass beside its thing, the guide beside the sign. */
export const HOME_DOORS: readonly HomeDoor[] = [
  // Below the easel, where the stone path ends. He stands to the right, so the sheet stays in view.
  { placeId: 'calm', activityId: 'free-draw', at: { x: -2485, y: 1486 }, stand: { x: -2390, y: 1442 }, thing: { x: -2538, y: 1286, width: 236, height: 212 } },
  // In front of the table with the paint bottles.
  { placeId: 'calm', activityId: 'coloring', at: { x: -2275, y: 1288 }, stand: { x: -2190, y: 1246 }, thing: { x: -2310, y: 1167, width: 176, height: 146 } },
  // On the grass between the path and the left end of the desk.
  { placeId: 'calm', activityId: 'dot-to-dot', at: { x: -2264, y: 1469 }, stand: { x: -2374, y: 1426 }, thing: { x: -2115, y: 1397, width: 200, height: 176 } },
  // Word Beach (ow-18): the six word games of Picture Pond, the ones for the youngest nearest the way in.
  // Each round sign stands at the foot of its own hut's steps (ow-20: the frog stood before the green door).
  // The purple hut, nearest the deck chair.
  { placeId: 'letters', activityId: 'first-sound', at: { x: 5185, y: 1306 }, stand: { x: 5175, y: 1252 }, thing: hut('first-sound') },
  // The green hut.
  { placeId: 'letters', activityId: 'rhyme-time', at: { x: 5170, y: 1160 }, stand: { x: 5165, y: 1106 }, thing: hut('rhyme-time') },
  // The hut with the blue stripes.
  { placeId: 'letters', activityId: 'picture-word', at: { x: 5085, y: 996 }, stand: { x: 5080, y: 942 }, thing: hut('picture-word') },
  // The yellow hut.
  { placeId: 'letters', activityId: 'blend-it', at: { x: 4960, y: 916 }, stand: { x: 4955, y: 862 }, thing: hut('blend-it') },
  // The pink hut at the far end, out of view of the sign: a junction of its own.
  { placeId: 'letters', activityId: 'missing-letter', at: { x: 4850, y: 795 }, stand: { x: 4850, y: 740 }, node: 'hutsEnd', thing: hut('missing-letter') },
  // The striped deck chair.
  { placeId: 'letters', activityId: 'syllable-clap', at: { x: 4845, y: 1340 }, stand: { x: 4845, y: 1285 }, thing: hut('syllable-clap') },
  // Number Pier (ow-22): the five games of the room Number Pier. The first four are in view of the sign.
  // The frog on the pier's first post.
  { placeId: 'numbers', activityId: 'number-line', at: { x: 6412, y: 855 }, stand: { x: 6412, y: 801 }, thing: atPier('number-line') },
  // The seal on the pier; its round sign is on the sand behind.
  { placeId: 'numbers', activityId: 'order-numbers', at: { x: 6560, y: 838 }, stand: { x: 6560, y: 784 }, thing: atPier('order-numbers') },
  // The buoy; its round sign is on the sand before it.
  { placeId: 'numbers', activityId: 'missing-number', at: { x: 6405, y: 1150 }, stand: { x: 6295, y: 1170 }, thing: atPier('missing-number') },
  // The felt fish on the sand.
  { placeId: 'numbers', activityId: 'hungry-fish', at: { x: 6095, y: 1045 }, stand: { x: 6095, y: 991 }, thing: atPier('hungry-fish') },
  // The flat stones behind the stage, where the way to the islands begins: a junction of its own. The sign stands before them on
  // the sand: behind them it lay under the lock and the sound button for a child at the stage (the walk of ow-24).
  { placeId: 'numbers', activityId: 'skip-count', at: { x: 7060, y: 766 }, stand: { x: 6962, y: 762 }, node: 'skipStones', thing: atPier('skip-count') },
];

/** The second door of a game, if it has one. */
export function findDoor(placeId: string, activityId: string): HomeDoor | undefined {
  return HOME_DOORS.find((d) => d.placeId === placeId && d.activityId === activityId);
}

/**
 * Who is looking for a game (ow-14): in which look, and whether a grown-up has locked the child in
 * (src/core/areaLock.ts; any lock, since a locked child has no map to walk on).
 */
export interface Visitor {
  /** The painted look, which has the home map. The flat look has no map and no doors. */
  painted: boolean;
  locked: boolean;
}

/**
 * Where a game lives (ow-14, founder 2027-01-01: "one place per kind of learning"). THE ONE RULE:
 * a game with a door on the map lives at its door, and only there. Its sign is not in a room of its
 * place, the place's card and count do not list it, and every way to start it leads to its door.
 *
 * Two children cannot reach a door, so for them the game stays in its room, as before:
 * - in the flat look there is no map;
 * - a child a grown-up has locked to a place, a room or a game cannot walk out to the orchard.
 *
 * Returns the door the game lives at for this child, or nothing when it is in its room. Every reader of
 * a place's games asks through this (`roomGames` and the rest of src/core/lantern/signRooms.ts, and
 * `Navigator.openActivity`); main.ts says who is looking (`visitor` in src/services.ts). The game keeps
 * its id and its place's id either way, so stars, levels, stickers and saved pictures do not move.
 */
export function livesAtDoor(placeId: string, activityId: string, who: Visitor): HomeDoor | undefined {
  return who.painted && !who.locked ? findDoor(placeId, activityId) : undefined;
}

/** The open-air sign a second door stands by. */
export function doorSpot(door: HomeDoor): HomeSpot | undefined {
  const key = `${door.placeId}/${door.activityId}`;
  return HOME_SPOTS.find((s) => s.doors?.includes(key));
}

/** The junction a second door is played from: its own, or that of the sign it stands by. */
export function doorNode(door: HomeDoor): TrailNode {
  return door.node ?? doorSpot(door)?.id ?? HOME_START;
}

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
  /**
   * The junction the guide walks to to see it, when the place's own (its signpost's) is out of view:
   * the founder put the Christmas mouse down by the south-west path, below the cabin's view, and the
   * Kwanzaa yard's critter out by the shore (12-20).
   */
  node?: TrailNode;
}

/**
 * One for every place with a signpost and no HOME_PLAYS critters (and one for a room that moved out to the map), picked to suit the place: the
 * Christmas mouse by the cabin, a bookworm caterpillar by the toy blocks, an owlet over the Writing
 * bookcase, the shop mouse in the market meadow. Each stands on painted ground in view of the place's
 * junction, off the trails and clear of signs, games, houses and things (tests/unit/critters.test.ts).
 */
export const SPOT_CRITTERS: readonly SpotCritter[] = [
  { id: 'critter-christmas-main', placeId: 'christmas', at: { x: 396, y: 748 }, node: 'plazaSW' },
  { id: 'critter-hanukkah-main', placeId: 'hanukkah', at: { x: 1040, y: 170 } },
  { id: 'critter-kwanzaa-harvest-yard', placeId: 'kwanzaa', at: { x: 1556, y: 698 }, node: 'shore' },
  { id: 'critter-letters-word-tree', placeId: 'letters', at: { x: -215, y: 1790 } },
  { id: 'critter-writing-little-letters', placeId: 'writing', at: { x: -622, y: 500 } },
  { id: 'critter-numbers-shape-shop', placeId: 'numbers', at: { x: 933, y: 1069 }, node: 'numbers' },
  { id: 'critter-woods-main', placeId: 'woods', at: { x: 965, y: -450 } },
  { id: 'critter-calm-main', placeId: 'calm', at: { x: -880, y: 90 } },
  // Picture Pond's (ow-18): its games stand at Word Beach, and so does its critter, on the sand below the deck chair.
  { id: 'critter-letters-picture-pond', placeId: 'letters', at: { x: 4850, y: 1455 }, node: 's55p6' },
  // Number Pier's (ow-22): on the sand below the round sign of the fish.
  { id: 'critter-numbers-number-pier', placeId: 'numbers', at: { x: 6016, y: 1064 }, node: 'pier' },
  // On the islands (ow-23): two more of the Numbers place. The lizard suns itself on the sand of the first, the owlet sits on the grass of the second.
  { id: 'critter-numbers-hop-dock', placeId: 'numbers', at: { x: 8560, y: 645 }, node: 'islandHouses' },
  { id: 'critter-numbers-main', placeId: 'numbers', at: { x: 9250, y: -30 }, node: 'islandTwo' },
];

/** The junction the guide walks to to find a place's map critter: that of the sign its own room is behind. */
export function spotCritterNode(c: SpotCritter): TrailNode {
  if (c.node) return c.node;
  const spot = spotFor(c.placeId, c.id.slice(`critter-${c.placeId}-`.length));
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

/** A signpost as drawn on the home map (screen px): the foot of its post, half its width and its height. */
export interface SignBox {
  x: number;
  y: number;
  half: number;
  height: number;
}

/** The guide's body on the home map (screen px at HOME_GUIDE_SCALE): half its width and its height from the feet. */
export const GUIDE_BODY = { half: 70, height: 200 } as const;

/** How much of the guide's width a sign may overlap before it counts as hiding the guide (screen px). */
const SIGN_OVERLAP = 12;

/**
 * Is a guide standing at `p` (screen px, its feet) hidden behind `sign`? The sign is drawn over the
 * guide when its foot is lower on the screen (it stands in front), and it hides the guide when its
 * board reaches up over the guide's feet and the two overlap side by side.
 */
export function behindSign(p: Pt, sign: SignBox): boolean {
  const dy = sign.y - p.y;
  if (dy <= 0 || dy >= sign.height) return false;
  return Math.abs(sign.x - p.x) < sign.half + GUIDE_BODY.half - SIGN_OVERLAP;
}

/**
 * Where the guide stands at `p` (screen px) in full view of the child: `p` itself when no signpost
 * hides it, else just beside the sign that does. Verify 12-20: back out of the Writing cabin the guide
 * stood right behind the Writing sign (its junction is a step above the post), and the Counting,
 * Letters and House junctions half hide it the same way. Of the two sides, the one with the less
 * painted ground under the guide's feet (`crowd`, lower is better) wins, then the side the guide
 * already leans to; a side another sign hides is never used, and with none free the guide stays put.
 */
export function clearOfSigns(p: Pt, signs: readonly SignBox[], crowd: (q: Pt) => number = () => 0): Pt {
  const hiding = signs.find((s) => behindSign(p, s));
  if (!hiding) return p;
  const toward = p.x <= hiding.x ? -1 : 1;
  const sides = [toward, -toward]
    .map((side) => ({ x: hiding.x + side * (hiding.half + GUIDE_BODY.half), y: p.y }))
    .filter((q) => !signs.some((s) => behindSign(q, s)));
  if (sides.length === 0) return p;
  return sides.reduce((best, q) => (crowd(q) < crowd(best) ? q : best));
}

/**
 * The painted houses that are tapped like their signs (centre and size in painting pixels). Tapping one is the same as tapping its sign.
 * `windows` are the middles of the painted window panes, which glow amber at dusk (PANT-2651).
 * A building that stands at a slant has two boxes, one above the other, so that its door is covered to its foot.
 * `doorstep: false`: no lamplight on the ground and no glow at the door; those are made for a door that faces us.
 */
export const HOME_HOUSES: readonly (Pt & { id: TrailNode; width: number; height: number; windows: readonly Pt[]; doorstep?: false })[] = [
  { id: 'christmas', x: 400, y: 330, width: 250, height: 210, windows: [{ x: 330, y: 307 }, { x: 425, y: 378 }, { x: 493, y: 362 }] },
  { id: 'hanukkah', x: 750, y: 205, width: 210, height: 170, windows: [{ x: 746, y: 203 }, { x: 697, y: 262 }, { x: 795, y: 262 }] },
  { id: 'kwanzaa', x: 1145, y: 368, width: 250, height: 210, windows: [{ x: 1045, y: 385 }, { x: 1170, y: 438 }, { x: 1213, y: 424 }] },
  // The lower cottage on the farm tile (painting pixels of the world, not the tile).
  { id: 'house', x: 2520, y: 1288, width: 200, height: 160, windows: [{ x: 2533, y: 1338 }] },
  // The farm shop and the schoolhouse (t-142). The school's box starts below the bell, which rings when it is tapped.
  // Beside the shop's sign only the lower box is narrower, so that a tap on the sign stays the sign's.
  { id: 'shapes', x: 468, y: 1768, width: 456, height: 136, windows: [{ x: 637, y: 1818 }], doorstep: false },
  { id: 'shapes', x: 450, y: 1903, width: 420, height: 138, windows: [{ x: 467, y: 1895 }], doorstep: false },
  { id: 'words', x: -902, y: 1895, width: 486, height: 200, windows: [{ x: -1103, y: 1935 }, { x: -714, y: 1930 }], doorstep: false },
  { id: 'words', x: -945, y: 2054, width: 400, height: 126, windows: [{ x: -955, y: 2022 }, { x: -848, y: 2014 }], doorstep: false },
];

/**
 * The other painted things that stand beside a sign (ow-15): a tap on one does what its sign does. They are not
 * houses: no lamplight, no window lit at dusk. HomeScene lays them below everything else that is tapped, so a toy,
 * a critter or a find on one keeps its own tap. Each has the outline of what is painted (painting px), not a box:
 * a box round a slanted house also takes the path beside it, and a child who taps the path wants to walk.
 */
export const SIGN_BUILDINGS: readonly { id: TrailNode; name: string; outline: readonly (readonly [number, number])[] }[] = [
  // The book house, and its two big books.
  { id: 'sounds', name: 'book-house', outline: [[-953, 895], [-911, 905], [-859, 959], [-906, 1081], [-906, 1239], [-989, 1283], [-1081, 1279], [-1166, 1224], [-1166, 1129], [-1206, 1119], [-1136, 1034], [-1133, 939], [-1071, 937], [-1026, 964]] },
  { id: 'sounds', name: 'its-books', outline: [[-818, 916], [-748, 927], [-671, 929], [-588, 1179], [-676, 1359], [-746, 1349], [-821, 1339], [-903, 1329], [-919, 1084]] },
  // The bookshelf, and the two pairs of big books with a little door. The way north runs between them.
  { id: 'writing', name: 'bookshelf', outline: [[-665, 379], [-439, 403], [-446, 499], [-471, 661], [-543, 651], [-666, 631], [-699, 454]] },
  { id: 'writing', name: 'green-and-purple', outline: [[-1051, 303], [-986, 294], [-961, 307], [-904, 283], [-819, 397], [-765, 599], [-771, 631], [-803, 651], [-835, 665], [-843, 681], [-893, 681], [-916, 694], [-981, 704], [-1069, 674]] },
  { id: 'writing', name: 'red-and-yellow', outline: [[-1301, 459], [-1236, 444], [-1191, 413], [-1056, 509], [-986, 707], [-1041, 745], [-1073, 769], [-1073, 789], [-1126, 797], [-1146, 811], [-1201, 824], [-1326, 721]] },
  // The shop, and the letter box it stands by.
  { id: 'mail', name: 'letter-shop', outline: [[-320, 476], [-202, 560], [-167, 588], [-97, 633], [-117, 663], [-120, 768], [-240, 848], [-262, 818], [-312, 798], [-402, 766], [-426, 663], [-394, 548]] },
  { id: 'mail', name: 'letter-box', outline: [[-184, 760], [-152, 743], [-102, 760], [-96, 888], [-104, 924], [-180, 924], [-188, 898]] },
  // The red and the green block; the yellow one is a toy with a tap of its own.
  { id: 'letters', name: 'blocks', outline: [[-454, 1175], [-351, 1244], [-251, 1191], [-248, 1135], [-197, 1132], [-191, 1304], [-316, 1309], [-339, 1319], [-406, 1391], [-516, 1339], [-519, 1259]] },
  // The wooden shop of the market.
  { id: 'numbers', name: 'market-shop', outline: [[1020, 776], [1107, 862], [1090, 886], [1090, 930], [1110, 955], [1085, 988], [1040, 1012], [1036, 1030], [1000, 1030], [990, 1012], [900, 972], [892, 930], [874, 882], [940, 848]] },
  // The hollow log.
  { id: 'woods', name: 'hollow-log', outline: [[285, -475], [320, -492], [370, -510], [480, -578], [505, -610], [522, -610], [522, -590], [560, -555], [571, -525], [555, -490], [510, -460], [355, -364], [320, -385], [280, -412]] },
  // The whole of the Dress-up House, and the cottage that stands in the same yard.
  { id: 'house', name: 'dress-up-house', outline: [[2559, 1151], [2639, 1129], [2717, 1254], [2637, 1339], [2594, 1427], [2499, 1414], [2451, 1379], [2474, 1279], [2449, 1261]] },
  { id: 'house', name: 'yard-cottage', outline: [[2567, 899], [2647, 904], [2701, 1014], [2634, 1094], [2624, 1134], [2574, 1139], [2504, 1112], [2497, 1085], [2464, 1074], [2421, 1064], [2424, 1014], [2464, 999], [2549, 979]] },
  // The farm shop's own wooden sign, with nothing on it. It is small, so its outline is a little wide.
  { id: 'shapes', name: 'blank-sign', outline: [[844, 1866], [918, 1874], [918, 1936], [900, 1940], [902, 1984], [864, 1984], [862, 1940], [844, 1930]] },
];

/** Where the guide stands on a fresh launch. */
export const HOME_START: TrailNode = 'plaza';

export function findSpot(id: string): HomeSpot | undefined {
  return HOME_SPOTS.find((s) => s.id === id);
}

/** The sign a room is behind; the place's first sign when the room is not known (or is not one of its rooms). */
export function spotFor(placeId: string, zoneId?: string): HomeSpot | undefined {
  const own = HOME_SPOTS.filter((s) => s.placeId === placeId);
  return (zoneId === undefined ? undefined : own.find((s) => s.zoneIds?.includes(zoneId))) ?? own[0];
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
  const door = HOME_DOORS.find((d) => dist(p, d.stand) < 4);
  if (door) return doorNode(door);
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

/** How far a walk through `points` goes, starting at `from`. */
function walkLength(from: Pt, points: readonly Pt[]): number {
  let total = 0;
  let at = from;
  for (const p of points) {
    total += dist(at, p);
    at = p;
  }
  return total;
}

/**
 * The points to walk through to reach any spot by the trails (painting px), not only a junction:
 * along the trails to the trail point nearest the spot (through whichever end of its stretch is
 * shorter), then the last short step off the trail onto the spot. A walk that starts on the spot's
 * own stretch goes straight along it. So a friend or the guide sent to a thing beside the trail
 * walks there at walking pace, never across the painting (t-045: the sled from far away).
 */
export function walkToSpot(from: Pt, spot: Pt, open: OpenEdges = NO_HIDDEN): Pt[] {
  const q = nearestTrailPoint(spot, open);
  let edge: readonly [TrailNode, TrailNode] | null = null;
  let best = Infinity;
  for (const e of walkableEdges(open)) {
    const A = TRAIL_NODES[e[0]];
    const B = TRAIL_NODES[e[1]];
    // The stretch q lies on: q is on segment AB when the two parts add up to its length.
    const off = dist(A, q) + dist(q, B) - dist(A, B);
    if (off < best) {
      best = off;
      edge = e;
    }
  }
  const tail = dist(q, spot) > 1 ? [q, spot] : [spot];
  if (!edge) return tail;
  // Already on that stretch (or as close to the spot as the trail comes): walk straight along it.
  const along = nearestTrailPoint(from, open);
  const onStretch =
    dist(from, along) < 4 &&
    Math.abs(dist(TRAIL_NODES[edge[0]], along) + dist(along, TRAIL_NODES[edge[1]]) - dist(TRAIL_NODES[edge[0]], TRAIL_NODES[edge[1]])) < 1;
  if (onStretch) return tail;
  const ways = edge.map((end) => [...walkTo(from, end, open), ...tail]);
  return walkLength(from, ways[0]!) <= walkLength(from, ways[1]!) ? ways[0]! : ways[1]!;
}
