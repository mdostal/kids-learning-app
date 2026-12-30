/**
 * The painted ground a trail never crosses: the outlines (painting px) of what the home map's world
 * tiles paint standing up, as they look on screen. A walk drawn across one would put the guide on a
 * roof, in a pine's crown, on a log or in the lake, since the painting has no depth to hide it behind.
 *
 * Founder, 2026-12-20: "most of the paths along the path", along the paths he drew in Dev Mode
 * (content/devmap/exports/2026-12-20-paths.json); the review of that bake asked that no trail cross a
 * building or the dense pine stand west of the plaza. tests/unit/paintedGround.test.ts keeps every
 * trail edge (the hidden lantern-post trail too) and every junction off these outlines.
 *
 * Outlines are traced by eye from `npm run devmap:picture` crops with a 100 px grid, a little inside
 * each silhouette, so a trail that skirts one is fine and one through it is not. Pine trees drawn as
 * sprites (`DEFAULT_VILLAGE_TREES`) fade when the guide walks behind them and are not listed.
 *
 * Pure data (no Phaser).
 */

import type { Pt } from './homeMap';

export type PaintedKind = 'building' | 'pines' | 'log' | 'rocks' | 'water';

export interface PaintedBlocker {
  readonly id: string;
  readonly kind: PaintedKind;
  readonly about: string;
  /** Its outline on the painting, clockwise or not (painting px). */
  readonly outline: readonly Pt[];
}

export const PAINTED_BLOCKERS: readonly PaintedBlocker[] = [
  {
    id: 'books-north-west',
    kind: 'building',
    about: 'The big books leaning on each other west of the Writing shelf, with their doors (tile c-1r0).',
    outline: [{ x: -1326, y: 464 }, { x: -1205, y: 421 }, { x: -1055, y: 307 }, { x: -905, y: 286 }, { x: -747, y: 629 }, { x: -776, y: 657 }, { x: -833, y: 690 }, { x: -897, y: 690 }, { x: -983, y: 707 }, { x: -1033, y: 743 }, { x: -1069, y: 800 }, { x: -1126, y: 807 }, { x: -1326, y: 771 }],
  },
  {
    id: 'writing-desk',
    kind: 'building',
    about: 'The little writing desk by the red book.',
    outline: [{ x: -1359, y: 797 }, { x: -1277, y: 786 }, { x: -1206, y: 827 }, { x: -1212, y: 909 }, { x: -1300, y: 915 }, { x: -1359, y: 880 }],
  },
  {
    id: 'writing-shelf',
    kind: 'building',
    about: 'The Writing bookshelf.',
    outline: [{ x: -705, y: 407 }, { x: -676, y: 379 }, { x: -440, y: 407 }, { x: -447, y: 629 }, { x: -519, y: 657 }, { x: -690, y: 636 }],
  },
  {
    id: 'writing-lamp',
    kind: 'building',
    about: 'The red lamp post at the left side of the Writing shelf.',
    outline: [{ x: -724, y: 600 }, { x: -700, y: 596 }, { x: -698, y: 668 }, { x: -722, y: 670 }],
  },
  {
    id: 'west-shop',
    kind: 'building',
    about: 'The shop with the red and white awning west of the Sled Hill.',
    outline: [{ x: -422, y: 557 }, { x: -390, y: 479 }, { x: -312, y: 471 }, { x: -90, y: 614 }, { x: -119, y: 800 }, { x: -247, y: 857 }, { x: -390, y: 786 }, { x: -430, y: 631 }],
  },
  {
    id: 'postbox',
    kind: 'building',
    about: 'The red postbox by the shop.',
    outline: [{ x: -179, y: 757 }, { x: -100, y: 757 }, { x: -100, y: 921 }, { x: -179, y: 921 }],
  },
  {
    id: 'house-and-books-south-west',
    kind: 'building',
    about: 'The cottage and the two big books south of the meadow path.',
    outline: [{ x: -1205, y: 1100 }, { x: -1126, y: 936 }, { x: -1005, y: 879 }, { x: -905, y: 929 }, { x: -676, y: 929 }, { x: -576, y: 1100 }, { x: -576, y: 1200 }, { x: -1205, y: 1200 }],
  },
  {
    id: 'letter-blocks',
    kind: 'building',
    about: 'The three letter blocks.',
    outline: [{ x: -516, y: 1198 }, { x: -434, y: 1057 }, { x: -293, y: 1034 }, { x: -199, y: 1133 }, { x: -199, y: 1292 }, { x: -516, y: 1292 }],
  },
  {
    id: 'log-north-west',
    kind: 'log',
    about: 'The mossy fallen log north-west of the pines.',
    outline: [{ x: -426, y: -557 }, { x: -375, y: -594 }, { x: -122, y: -529 }, { x: -57, y: -471 }, { x: -72, y: -427 }, { x: -137, y: -391 }, { x: -426, y: -485 }],
  },
  {
    id: 'totem',
    kind: 'log',
    about: 'The carved owl post below the fallen log.',
    outline: [{ x: -367, y: -441 }, { x: -317, y: -463 }, { x: -302, y: -405 }, { x: -309, y: -268 }, { x: -353, y: -268 }, { x: -367, y: -362 }],
  },
  {
    id: 'hollow-log',
    kind: 'log',
    about: 'The hollow log by the Whisper Woods sign.',
    outline: [{ x: 285, y: -470 }, { x: 365, y: -543 }, { x: 510, y: -601 }, { x: 567, y: -557 }, { x: 553, y: -485 }, { x: 365, y: -376 }, { x: 293, y: -398 }],
  },
  {
    id: 'pines-west',
    kind: 'pines',
    about: 'The dense pine stand west of the plaza: its western clump.',
    outline: [{ x: -215, y: -2 }, { x: -121, y: -103 }, { x: -34, y: -193 }, { x: 53, y: -89 }, { x: 110, y: -96 }, { x: 168, y: -45 }, { x: 212, y: 27 }, { x: 226, y: 99 }, { x: 255, y: 215 }, { x: 168, y: 273 }, { x: 125, y: 360 }, { x: -92, y: 367 }, { x: -179, y: 287 }, { x: -215, y: 157 }],
  },
  {
    id: 'pines-east',
    kind: 'pines',
    about: 'The dense pine stand west of the plaza: its eastern clump.',
    outline: [{ x: 190, y: -79 }, { x: 233, y: -159 }, { x: 306, y: -115 }, { x: 364, y: -101 }, { x: 436, y: -101 }, { x: 494, y: -50 }, { x: 566, y: -14 }, { x: 609, y: 94 }, { x: 566, y: 123 }, { x: 450, y: 167 }, { x: 364, y: 159 }, { x: 306, y: 109 }, { x: 262, y: 36 }],
  },
  {
    id: 'pines-north-east',
    kind: 'pines',
    about: 'The tall pines east of the Whisper Woods sign.',
    outline: [{ x: 631, y: -692 }, { x: 898, y: -692 }, { x: 898, y: -475 }, { x: 775, y: -461 }, { x: 674, y: -490 }, { x: 631, y: -605 }],
  },
  {
    id: 'cabin-christmas',
    kind: 'building',
    about: 'The Christmas cabin.',
    outline: [{ x: 275, y: 305 }, { x: 343, y: 226 }, { x: 434, y: 213 }, { x: 526, y: 292 }, { x: 532, y: 390 }, { x: 473, y: 448 }, { x: 382, y: 442 }, { x: 284, y: 370 }],
  },
  {
    id: 'cabin-hanukkah',
    kind: 'building',
    about: 'The Hanukkah cabin.',
    outline: [{ x: 645, y: 165 }, { x: 717, y: 107 }, { x: 804, y: 114 }, { x: 855, y: 179 }, { x: 855, y: 266 }, { x: 804, y: 309 }, { x: 674, y: 309 }, { x: 645, y: 251 }],
  },
  {
    id: 'cabin-kwanzaa',
    kind: 'building',
    about: 'The Kwanzaa cabin.',
    outline: [{ x: 1007, y: 359 }, { x: 1092, y: 288 }, { x: 1170, y: 255 }, { x: 1268, y: 333 }, { x: 1274, y: 392 }, { x: 1170, y: 477 }, { x: 1092, y: 483 }, { x: 1013, y: 425 }],
  },
  {
    id: 'firs-east-of-kwanzaa',
    kind: 'pines',
    about: 'The two snowy firs east of the Kwanzaa cabin.',
    outline: [{ x: 1262, y: 522 }, { x: 1315, y: 378 }, { x: 1354, y: 365 }, { x: 1432, y: 378 }, { x: 1478, y: 522 }, { x: 1445, y: 574 }, { x: 1288, y: 574 }],
  },
  {
    id: 'firs-above-market',
    kind: 'pines',
    about: 'The two snowy firs above the market.',
    outline: [{ x: 846, y: 774 }, { x: 925, y: 610 }, { x: 1029, y: 663 }, { x: 1081, y: 800 }, { x: 1029, y: 832 }, { x: 873, y: 826 }],
  },
  {
    id: 'stall-red',
    kind: 'building',
    about: 'The red-striped market stall and its crates.',
    outline: [{ x: 505, y: 830 }, { x: 650, y: 830 }, { x: 700, y: 950 }, { x: 700, y: 995 }, { x: 630, y: 1035 }, { x: 580, y: 1035 }, { x: 550, y: 1000 }, { x: 515, y: 970 }, { x: 505, y: 920 }],
  },
  {
    id: 'stall-green',
    kind: 'building',
    about: 'The green-striped market stall.',
    outline: [{ x: 710, y: 815 }, { x: 860, y: 815 }, { x: 860, y: 930 }, { x: 720, y: 935 }],
  },
  {
    id: 'market-shop',
    kind: 'building',
    about: 'The wooden market shop.',
    outline: [{ x: 875, y: 850 }, { x: 970, y: 780 }, { x: 1105, y: 865 }, { x: 1100, y: 980 }, { x: 1030, y: 1010 }, { x: 900, y: 970 }],
  },
  {
    id: 'stall-blue',
    kind: 'building',
    about: 'The blue-striped market stall and its crates.',
    outline: [{ x: 340, y: 1020 }, { x: 440, y: 930 }, { x: 495, y: 950 }, { x: 550, y: 1035 }, { x: 555, y: 1065 }, { x: 500, y: 1140 }, { x: 350, y: 1110 }, { x: 335, y: 1040 }],
  },
  {
    id: 'stall-yellow',
    kind: 'building',
    about: 'The yellow-striped market stall.',
    outline: [{ x: 305, y: 1120 }, { x: 400, y: 1085 }, { x: 460, y: 1170 }, { x: 465, y: 1250 }, { x: 415, y: 1300 }, { x: 310, y: 1210 }],
  },
  {
    id: 'lake',
    kind: 'water',
    about: 'The north beach lake.',
    outline: [{ x: 1792, y: 36 }, { x: 1865, y: -89 }, { x: 2011, y: -204 }, { x: 2324, y: -246 }, { x: 2717, y: -246 }, { x: 2717, y: 486 }, { x: 2429, y: 444 }, { x: 2157, y: 371 }, { x: 1948, y: 287 }, { x: 1865, y: 224 }],
  },
  {
    id: 'pond-west',
    kind: 'water',
    about: 'The rock pool west of the lake.',
    outline: [{ x: 1652, y: 247 }, { x: 1735, y: 236 }, { x: 1840, y: 278 }, { x: 1881, y: 351 }, { x: 1798, y: 372 }, { x: 1672, y: 320 }],
  },
  {
    id: 'pond-south-east',
    kind: 'water',
    about: 'The rock pool south-east of the lake.',
    outline: [{ x: 2374, y: 589 }, { x: 2551, y: 568 }, { x: 2593, y: 652 }, { x: 2426, y: 662 }],
  },
  {
    id: 'rocks-lake-west',
    kind: 'rocks',
    about: 'The boulders on the lake shore by the rock pool.',
    outline: [{ x: 1894, y: 178 }, { x: 1978, y: 147 }, { x: 2051, y: 178 }, { x: 2082, y: 262 }, { x: 1978, y: 251 }, { x: 1894, y: 231 }],
  },
  {
    id: 'rocks-lake-south-west',
    kind: 'rocks',
    about: 'The boulders south of the rock pool.',
    outline: [{ x: 1718, y: 358 }, { x: 1802, y: 348 }, { x: 1927, y: 431 }, { x: 1937, y: 494 }, { x: 1843, y: 483 }, { x: 1728, y: 400 }],
  },
  {
    id: 'rocks-lake-north-east',
    kind: 'rocks',
    about: 'The boulders north-east of the lake.',
    outline: [{ x: 2464, y: -408 }, { x: 2600, y: -428 }, { x: 2742, y: -334 }, { x: 2742, y: -230 }, { x: 2600, y: -240 }, { x: 2475, y: -345 }],
  },
  {
    id: 'rocks-lake-south-east',
    kind: 'rocks',
    about: 'The boulders by the south-east rock pool.',
    outline: [{ x: 2540, y: 526 }, { x: 2665, y: 516 }, { x: 2744, y: 568 }, { x: 2744, y: 714 }, { x: 2602, y: 704 }, { x: 2540, y: 652 }],
  },
  {
    id: 'sandstone',
    kind: 'rocks',
    about: 'The sandstone block on the beach.',
    outline: [{ x: 1319, y: 90 }, { x: 1445, y: 48 }, { x: 1549, y: 69 }, { x: 1559, y: 205 }, { x: 1361, y: 205 }],
  },
  {
    id: 'cliffs-north-east',
    kind: 'rocks',
    about: 'The sandstone cliffs north of the arch.',
    outline: [{ x: 1008, y: -117 }, { x: 1175, y: -107 }, { x: 1227, y: -34 }, { x: 1216, y: 81 }, { x: 1008, y: 92 }],
  },
  {
    id: 'farmhouse-upper',
    kind: 'building',
    about: 'The upper farm cottage.',
    outline: [{ x: 2425, y: 1008 }, { x: 2542, y: 900 }, { x: 2617, y: 900 }, { x: 2733, y: 1058 }, { x: 2683, y: 1142 }, { x: 2617, y: 1142 }, { x: 2550, y: 1117 }, { x: 2425, y: 1092 }],
  },
  {
    id: 'farmhouse-lower',
    kind: 'building',
    about: 'The Dress-up House (the lower farm cottage) and its barrels.',
    outline: [{ x: 2450, y: 1267 }, { x: 2517, y: 1183 }, { x: 2650, y: 1129 }, { x: 2725, y: 1225 }, { x: 2683, y: 1425 }, { x: 2525, y: 1417 }, { x: 2446, y: 1342 }],
  },
  {
    id: 'garden-beds',
    kind: 'building',
    about: 'The fenced vegetable beds.',
    outline: [{ x: 2075, y: 1032 }, { x: 2242, y: 917 }, { x: 2388, y: 1001 }, { x: 2242, y: 1136 }, { x: 2075, y: 1074 }],
  },
  // The south row (ow-04), traced from the same kind of crops.
  {
    id: 'schoolhouse',
    kind: 'building',
    about: 'The schoolhouse and its bell tower.',
    outline: [{ x: -1040, y: 1600 }, { x: -905, y: 1520 }, { x: -855, y: 1610 }, { x: -770, y: 1595 }, { x: -630, y: 1810 }, { x: -660, y: 1990 }, { x: -880, y: 2120 }, { x: -1140, y: 2020 }, { x: -1175, y: 1820 }, { x: -1040, y: 1730 }],
  },
  {
    id: 'school-blackboards',
    kind: 'building',
    about: 'The two blackboards by the school path.',
    outline: [{ x: -600, y: 1915 }, { x: -505, y: 1960 }, { x: -480, y: 1970 }, { x: -375, y: 2020 }, { x: -380, y: 2100 }, { x: -480, y: 2060 }, { x: -600, y: 1990 }],
  },
  {
    id: 'school-desks',
    kind: 'building',
    about: 'The desks and chairs on the school grass.',
    outline: [{ x: -670, y: 2060 }, { x: -590, y: 2005 }, { x: -515, y: 2060 }, { x: -420, y: 2135 }, { x: -400, y: 2260 }, { x: -740, y: 2290 }, { x: -860, y: 2170 }, { x: -760, y: 2115 }],
  },
  {
    id: 'school-well',
    kind: 'building',
    about: 'The well by the school path.',
    outline: [{ x: -255, y: 1930 }, { x: -225, y: 1885 }, { x: -95, y: 1935 }, { x: -75, y: 2030 }, { x: -105, y: 2090 }, { x: -150, y: 2105 }, { x: -245, y: 2075 }],
  },
  {
    id: 'boulders-south-west',
    kind: 'rocks',
    about: 'The boulders below the well.',
    outline: [{ x: -225, y: 2190 }, { x: -160, y: 2180 }, { x: -55, y: 2200 }, { x: -55, y: 2260 }, { x: -110, y: 2290 }, { x: -215, y: 2290 }],
  },
  {
    id: 'farm-shop',
    kind: 'building',
    about: 'The farm shop with the striped awning, its hay bale and its box.',
    outline: [{ x: 175, y: 1735 }, { x: 285, y: 1520 }, { x: 410, y: 1530 }, { x: 470, y: 1520 }, { x: 545, y: 1520 }, { x: 560, y: 1590 }, { x: 700, y: 1690 }, { x: 690, y: 1870 }, { x: 600, y: 1890 }, { x: 520, y: 1960 }, { x: 430, y: 2010 }, { x: 330, y: 2005 }, { x: 180, y: 1940 }, { x: 205, y: 1770 }],
  },
  {
    id: 'farm-shop-hay',
    kind: 'building',
    about: 'The hay bales by the shop door.',
    outline: [{ x: 675, y: 1850 }, { x: 740, y: 1810 }, { x: 785, y: 1860 }, { x: 735, y: 1895 }, { x: 705, y: 1930 }, { x: 670, y: 1910 }],
  },
  {
    id: 'farm-shop-fence',
    kind: 'building',
    about: 'The fence south of the farm shop.',
    outline: [{ x: 105, y: 1900 }, { x: 150, y: 1960 }, { x: 265, y: 2040 }, { x: 440, y: 2045 }, { x: 440, y: 2085 }, { x: 280, y: 2090 }, { x: 150, y: 2005 }],
  },
  {
    id: 'haystack-left',
    kind: 'building',
    about: 'The left haystack.',
    outline: [{ x: 720, y: 1685 }, { x: 720, y: 1600 }, { x: 760, y: 1555 }, { x: 820, y: 1600 }, { x: 835, y: 1690 }, { x: 770, y: 1710 }],
  },
  {
    id: 'haystack-middle',
    kind: 'building',
    about: 'The middle haystack.',
    outline: [{ x: 835, y: 1770 }, { x: 845, y: 1690 }, { x: 880, y: 1635 }, { x: 940, y: 1690 }, { x: 965, y: 1770 }, { x: 890, y: 1785 }],
  },
  {
    id: 'haystack-right',
    kind: 'building',
    about: 'The right haystack.',
    outline: [{ x: 925, y: 1690 }, { x: 930, y: 1580 }, { x: 985, y: 1510 }, { x: 1055, y: 1580 }, { x: 1085, y: 1690 }, { x: 1000, y: 1695 }],
  },
  {
    id: 'duck-pond',
    kind: 'water',
    about: 'The duck pond.',
    outline: [{ x: 1130, y: 1860 }, { x: 1190, y: 1730 }, { x: 1320, y: 1715 }, { x: 1500, y: 1740 }, { x: 1620, y: 1740 }, { x: 1720, y: 1715 }, { x: 1900, y: 1720 }, { x: 1955, y: 1800 }, { x: 1930, y: 1880 }, { x: 1820, y: 1960 }, { x: 1650, y: 2030 }, { x: 1430, y: 2075 }, { x: 1320, y: 2060 }, { x: 1310, y: 1990 }, { x: 1170, y: 1960 }],
  },
  {
    id: 'pond-boulders',
    kind: 'rocks',
    about: 'The boulders on the north shore of the duck pond.',
    outline: [{ x: 1435, y: 1680 }, { x: 1490, y: 1580 }, { x: 1570, y: 1560 }, { x: 1625, y: 1610 }, { x: 1620, y: 1690 }, { x: 1590, y: 1740 }, { x: 1510, y: 1740 }],
  },
  {
    id: 'stone-bridge',
    kind: 'rocks',
    about: 'The west end of the stone bridge, which leads off the open land.',
    outline: [{ x: 2460, y: 2195 }, { x: 2560, y: 2100 }, { x: 2750, y: 2130 }, { x: 2750, y: 2290 }, { x: 2590, y: 2290 }, { x: 2470, y: 2230 }],
  },
  {
    id: 'orchard-south',
    kind: 'pines',
    about: 'The flowering bushes on the slope east of the pond.',
    outline: [{ x: 2230, y: 1610 }, { x: 2370, y: 1510 }, { x: 2740, y: 1510 }, { x: 2740, y: 1870 }, { x: 2620, y: 1890 }, { x: 2600, y: 1730 }, { x: 2440, y: 1780 }, { x: 2420, y: 1690 }, { x: 2260, y: 1720 }],
  },
];

/** True when `p` is inside `outline` (even-odd rule). */
export function insideOutline(p: Pt, outline: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i]!;
    const b = outline[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** How a straight step from `a` to `b` meets `outline`: the share of the step inside it (sampled every few px). */
export function shareInside(a: Pt, b: Pt, outline: readonly Pt[], stepPx = 4): number {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / stepPx));
  let inside = 0;
  for (let i = 0; i <= n; i++) {
    if (insideOutline({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }, outline)) inside++;
  }
  return inside / (n + 1);
}

export interface Blocked {
  readonly edge: string;
  readonly blocker: string;
  /** How much of the step lies inside the outline (0..1). */
  readonly share: number;
}

/**
 * Every trail step that runs across painted ground it should not, and every junction standing on it
 * (`edge` is then the junction's id and `share` 1). Edges are pairs of `nodes` ids.
 */
export function blockedSteps(
  nodes: Readonly<Record<string, Pt>>,
  edges: readonly (readonly [string, string])[],
  blockers: readonly PaintedBlocker[] = PAINTED_BLOCKERS,
): Blocked[] {
  const out: Blocked[] = [];
  for (const [id, p] of Object.entries(nodes)) {
    for (const b of blockers) if (insideOutline(p, b.outline)) out.push({ edge: id, blocker: b.id, share: 1 });
  }
  for (const [u, v] of edges) {
    const a = nodes[u];
    const c = nodes[v];
    if (!a || !c) continue;
    for (const b of blockers) {
      const share = shareInside(a, c, b.outline);
      if (share > 0) out.push({ edge: `${u}-${v}`, blocker: b.id, share: Math.round(share * 100) / 100 });
    }
  }
  return out;
}
