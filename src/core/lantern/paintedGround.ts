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

import { BEACH_HUTS } from './beachHuts';
import { PIER_THINGS, WHITE_HOUSES } from './islandPaint';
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
  // The west (ow-10), traced from the sharp tiles of column -2.
  {
    id: 'west-lake',
    kind: 'water',
    about: 'The frozen lake north of the orchard; he goes on the ice only to spin.',
    outline: [{ x: -2100, y: -582 }, { x: -2050, y: -635 }, { x: -1950, y: -700 }, { x: -1850, y: -728 }, { x: -1740, y: -764 }, { x: -1375, y: -764 }, { x: -1322, y: -720 }, { x: -1322, y: -680 }, { x: -1350, y: -632 }, { x: -1420, y: -604 }, { x: -1530, y: -562 }, { x: -1600, y: -522 }, { x: -1665, y: -490 }, { x: -1715, y: -478 }, { x: -1740, y: -462 }, { x: -1800, y: -456 }, { x: -1950, y: -464 }, { x: -2010, y: -480 }, { x: -2040, y: -512 }],
  },
  {
    id: 'west-deck',
    kind: 'building',
    about: 'The deck by the frozen lake, with its rails, cushions and crates.',
    outline: [{ x: -1424, y: -725 }, { x: -1396, y: -725 }, { x: -1385, y: -610 }, { x: -1190, y: -690 }, { x: -1155, y: -690 }, { x: -1155, y: -764 }, { x: -1140, y: -764 }, { x: -1135, y: -720 }, { x: -985, y: -655 }, { x: -975, y: -610 }, { x: -955, y: -600 }, { x: -955, y: -580 }, { x: -968, y: -530 }, { x: -988, y: -530 }, { x: -994, y: -560 }, { x: -1210, y: -458 }, { x: -1212, y: -420 }, { x: -1232, y: -420 }, { x: -1240, y: -458 }, { x: -1350, y: -515 }, { x: -1355, y: -478 }, { x: -1395, y: -476 }, { x: -1405, y: -505 }, { x: -1435, y: -505 }, { x: -1448, y: -540 }, { x: -1418, y: -560 }],
  },
  {
    id: 'west-spruces',
    kind: 'pines',
    about: 'The three snowy spruces west of the frozen lake.',
    outline: [{ x: -2585, y: -470 }, { x: -2590, y: -570 }, { x: -2560, y: -680 }, { x: -2500, y: -764 }, { x: -2425, y: -764 }, { x: -2390, y: -690 }, { x: -2320, y: -590 }, { x: -2295, y: -520 }, { x: -2325, y: -480 }, { x: -2440, y: -480 }, { x: -2470, y: -445 }, { x: -2540, y: -440 }],
  },
  {
    id: 'orchard-stream',
    kind: 'water',
    about: 'The river above the orchard, west of the two big stones he crosses on.',
    outline: [{ x: -2748, y: 478 }, { x: -2748, y: 415 }, { x: -2640, y: 385 }, { x: -2540, y: 355 }, { x: -2450, y: 345 }, { x: -2300, y: 340 }, { x: -2300, y: 412 }, { x: -2480, y: 418 }, { x: -2600, y: 445 }],
  },
  {
    id: 'mill-river',
    kind: 'water',
    about: 'The river round the mill, from the two big stones down to the north side of the stone bridge.',
    outline: [{ x: -2160, y: 345 }, { x: -2050, y: 362 }, { x: -1950, y: 398 }, { x: -1870, y: 440 }, { x: -1810, y: 505 }, { x: -1700, y: 640 }, { x: -1620, y: 728 }, { x: -1560, y: 752 }, { x: -1550, y: 800 }, { x: -1580, y: 865 }, { x: -1650, y: 930 }, { x: -1690, y: 968 }, { x: -1770, y: 985 }, { x: -1860, y: 1002 }, { x: -1950, y: 1048 }, { x: -2040, y: 1102 }, { x: -2110, y: 1072 }, { x: -2190, y: 1015 }, { x: -2222, y: 960 }, { x: -2225, y: 880 }, { x: -2195, y: 825 }, { x: -2130, y: 775 }, { x: -2060, y: 735 }, { x: -2015, y: 670 }, { x: -1998, y: 600 }, { x: -2008, y: 530 }, { x: -2050, y: 475 }, { x: -2110, y: 440 }, { x: -2170, y: 420 }],
  },
  {
    id: 'mill',
    kind: 'building',
    about: 'The water mill and its wheel.',
    outline: [{ x: -2030, y: 668 }, { x: -1995, y: 615 }, { x: -1765, y: 475 }, { x: -1748, y: 490 }, { x: -1688, y: 615 }, { x: -1628, y: 675 }, { x: -1632, y: 740 }, { x: -1662, y: 810 }, { x: -1712, y: 870 }, { x: -1765, y: 895 }, { x: -1862, y: 910 }, { x: -1990, y: 835 }, { x: -2018, y: 770 }, { x: -2000, y: 690 }],
  },
  {
    id: 'mill-boulder',
    kind: 'rocks',
    about: 'The boulder beside the mill.',
    outline: [{ x: -1690, y: 605 }, { x: -1665, y: 583 }, { x: -1620, y: 585 }, { x: -1608, y: 610 }, { x: -1640, y: 642 }, { x: -1680, y: 632 }],
  },
  {
    id: 'meadow-boulder',
    kind: 'rocks',
    about: 'The boulder on the meadow north of the mill.',
    outline: [{ x: -1858, y: 398 }, { x: -1830, y: 377 }, { x: -1800, y: 392 }, { x: -1800, y: 408 }, { x: -1835, y: 424 }],
  },
  {
    id: 'river-south',
    kind: 'water',
    about: 'The river below the stone bridge, down to the second bridge.',
    outline: [{ x: -1850, y: 1215 }, { x: -1770, y: 1165 }, { x: -1715, y: 1160 }, { x: -1650, y: 1235 }, { x: -1580, y: 1320 }, { x: -1535, y: 1400 }, { x: -1520, y: 1470 }, { x: -1540, y: 1560 }, { x: -1532, y: 1645 }, { x: -1470, y: 1705 }, { x: -1420, y: 1790 }, { x: -1425, y: 1840 }, { x: -1470, y: 1920 }, { x: -1540, y: 1985 }, { x: -1590, y: 2070 }, { x: -1602, y: 2140 }, { x: -1700, y: 2190 }, { x: -1812, y: 2240 }, { x: -1822, y: 2190 }, { x: -1822, y: 2110 }, { x: -1790, y: 2030 }, { x: -1720, y: 1955 }, { x: -1650, y: 1890 }, { x: -1628, y: 1820 }, { x: -1650, y: 1755 }, { x: -1720, y: 1700 }, { x: -1762, y: 1640 }, { x: -1756, y: 1560 }, { x: -1748, y: 1500 }, { x: -1790, y: 1410 }, { x: -1850, y: 1330 }, { x: -1895, y: 1265 }],
  },
  {
    id: 'second-bridge',
    kind: 'rocks',
    about: 'The second stone bridge, which leads to land that is not open.',
    outline: [{ x: -1885, y: 2300 }, { x: -1810, y: 2240 }, { x: -1700, y: 2165 }, { x: -1560, y: 2135 }, { x: -1460, y: 2130 }, { x: -1448, y: 2170 }, { x: -1365, y: 2205 }, { x: -1370, y: 2230 }, { x: -1460, y: 2250 }, { x: -1500, y: 2300 }],
  },
  {
    id: 'bridge-boulders',
    kind: 'rocks',
    about: 'The three boulders east of the stone bridge.',
    outline: [{ x: -1655, y: 1140 }, { x: -1620, y: 1112 }, { x: -1570, y: 1115 }, { x: -1520, y: 1130 }, { x: -1505, y: 1155 }, { x: -1512, y: 1195 }, { x: -1545, y: 1212 }, { x: -1620, y: 1198 }, { x: -1652, y: 1175 }],
  },
  {
    id: 'second-bridge-boulders',
    kind: 'rocks',
    about: 'The boulders by the second bridge.',
    outline: [{ x: -1560, y: 2070 }, { x: -1540, y: 2010 }, { x: -1490, y: 2000 }, { x: -1460, y: 2030 }, { x: -1490, y: 2090 }, { x: -1520, y: 2100 }],
  },
  {
    id: 'easel',
    kind: 'building',
    about: 'The easel with its big sheet.',
    outline: [{ x: -2654, y: 1275 }, { x: -2610, y: 1240 }, { x: -2600, y: 1212 }, { x: -2540, y: 1184 }, { x: -2462, y: 1180 }, { x: -2420, y: 1293 }, { x: -2450, y: 1312 }, { x: -2435, y: 1386 }, { x: -2452, y: 1390 }, { x: -2475, y: 1360 }, { x: -2545, y: 1410 }, { x: -2545, y: 1445 }, { x: -2560, y: 1445 }, { x: -2575, y: 1372 }, { x: -2608, y: 1390 }],
  },
  {
    id: 'paint-case',
    kind: 'building',
    about: 'The open case of paints beside the easel.',
    outline: [{ x: -2420, y: 1322 }, { x: -2345, y: 1294 }, { x: -2335, y: 1340 }, { x: -2315, y: 1368 }, { x: -2380, y: 1396 }, { x: -2408, y: 1370 }],
  },
  {
    id: 'paint-table',
    kind: 'building',
    about: 'The table with the paint bottles.',
    outline: [{ x: -2392, y: 1150 }, { x: -2335, y: 1110 }, { x: -2240, y: 1098 }, { x: -2222, y: 1185 }, { x: -2224, y: 1220 }, { x: -2240, y: 1218 }, { x: -2246, y: 1190 }, { x: -2362, y: 1210 }, { x: -2360, y: 1248 }, { x: -2372, y: 1248 }, { x: -2390, y: 1200 }],
  },
  {
    id: 'desk',
    kind: 'building',
    about: 'The writing desk with the book and the paper, and its stool.',
    outline: [{ x: -2212, y: 1408 }, { x: -2095, y: 1312 }, { x: -2070, y: 1305 }, { x: -2018, y: 1348 }, { x: -2025, y: 1395 }, { x: -1995, y: 1405 }, { x: -1992, y: 1465 }, { x: -2035, y: 1470 }, { x: -2060, y: 1430 }, { x: -2142, y: 1450 }, { x: -2148, y: 1488 }, { x: -2160, y: 1484 }, { x: -2195, y: 1445 }],
  },
  {
    id: 'orchard-bench',
    kind: 'building',
    about: 'The bench beside the stone path.',
    outline: [{ x: -2340, y: 730 }, { x: -2255, y: 652 }, { x: -2240, y: 690 }, { x: -2320, y: 752 }],
  },
  {
    id: 'orchard-table',
    kind: 'building',
    about: 'The table under the apple trees, with fruit on it.',
    outline: [{ x: -2108, y: 2160 }, { x: -2085, y: 2140 }, { x: -1995, y: 2145 }, { x: -1990, y: 2122 }, { x: -1976, y: 2122 }, { x: -1962, y: 2145 }, { x: -1958, y: 2235 }, { x: -1970, y: 2235 }, { x: -1980, y: 2205 }, { x: -2085, y: 2215 }, { x: -2085, y: 2255 }, { x: -2098, y: 2250 }],
  },
  {
    id: 'orchard-north',
    kind: 'pines',
    about: 'The apple trees above the easel, crowns and trunks.',
    outline: [{ x: -2748, y: 380 }, { x: -2690, y: 285 }, { x: -2600, y: 290 }, { x: -2565, y: 350 }, { x: -2500, y: 340 }, { x: -2460, y: 275 }, { x: -2360, y: 270 }, { x: -2305, y: 350 }, { x: -2315, y: 410 }, { x: -2380, y: 450 }, { x: -2350, y: 505 }, { x: -2370, y: 540 }, { x: -2360, y: 590 }, { x: -2385, y: 650 }, { x: -2410, y: 720 }, { x: -2440, y: 720 }, { x: -2490, y: 760 }, { x: -2485, y: 850 }, { x: -2540, y: 920 }, { x: -2530, y: 990 }, { x: -2565, y: 995 }, { x: -2595, y: 960 }, { x: -2595, y: 1040 }, { x: -2650, y: 1120 }, { x: -2645, y: 1170 }, { x: -2680, y: 1175 }, { x: -2748, y: 1110 }],
  },
  {
    id: 'orchard-rows',
    kind: 'pines',
    about: 'The rows of apple trees below the desk, crowns and trunks.',
    outline: [{ x: -2700, y: 1515 }, { x: -2630, y: 1510 }, { x: -2580, y: 1600 }, { x: -2520, y: 1650 }, { x: -2430, y: 1640 }, { x: -2445, y: 1560 }, { x: -2400, y: 1490 }, { x: -2330, y: 1485 }, { x: -2280, y: 1560 }, { x: -2215, y: 1590 }, { x: -2170, y: 1545 }, { x: -2090, y: 1545 }, { x: -2045, y: 1620 }, { x: -1995, y: 1610 }, { x: -1960, y: 1575 }, { x: -1880, y: 1575 }, { x: -1832, y: 1640 }, { x: -1835, y: 1700 }, { x: -1880, y: 1755 }, { x: -1872, y: 1825 }, { x: -1905, y: 1828 }, { x: -1950, y: 1840 }, { x: -1955, y: 1950 }, { x: -2000, y: 2010 }, { x: -1998, y: 2080 }, { x: -2035, y: 2082 }, { x: -2050, y: 2015 }, { x: -2140, y: 1970 }, { x: -2190, y: 1980 }, { x: -2280, y: 1980 }, { x: -2270, y: 2040 }, { x: -2330, y: 2095 }, { x: -2320, y: 2155 }, { x: -2355, y: 2155 }, { x: -2370, y: 2085 }, { x: -2500, y: 2060 }, { x: -2660, y: 2060 }, { x: -2660, y: 2110 }, { x: -2710, y: 2190 }, { x: -2710, y: 2280 }, { x: -2748, y: 2280 }, { x: -2748, y: 1560 }],
  },
  // The coast (ow-18), traced from the tiles of columns 2 and 3.
  {
    id: 'coast-sea',
    kind: 'water',
    about: 'The sea north of the stepping stones, from the north beach down to the sandbar.',
    outline: [{ x: 2717, y: -200 }, { x: 2860, y: -185 }, { x: 3000, y: -135 }, { x: 3200, y: -115 }, { x: 3330, y: -75 }, { x: 3450, y: 8 }, { x: 3700, y: 28 }, { x: 3900, y: 0 }, { x: 4300, y: 8 }, { x: 4600, y: 12 }, { x: 4750, y: 60 }, { x: 4880, y: 165 }, { x: 4740, y: 300 }, { x: 4720, y: 600 }, { x: 4725, y: 700 }, { x: 4760, y: 800 }, { x: 4825, y: 900 }, { x: 4862, y: 980 }, { x: 4845, y: 1045 }, { x: 4780, y: 1085 }, { x: 4710, y: 1050 }, { x: 4630, y: 1030 }, { x: 4550, y: 1035 }, { x: 4505, y: 1005 }, { x: 4500, y: 960 }, { x: 4400, y: 890 }, { x: 4200, y: 885 }, { x: 4000, y: 960 }, { x: 3905, y: 1060 }, { x: 3900, y: 1120 }, { x: 3840, y: 1140 }, { x: 3760, y: 1150 }, { x: 3680, y: 1205 }, { x: 3590, y: 1210 }, { x: 3490, y: 1265 }, { x: 3440, y: 1240 }, { x: 3330, y: 1120 }, { x: 3330, y: 1050 }, { x: 3385, y: 940 }, { x: 3385, y: 860 }, { x: 3335, y: 775 }, { x: 3200, y: 700 }, { x: 3000, y: 650 }, { x: 2880, y: 615 }, { x: 2717, y: 560 }],
  },
  {
    id: 'coast-bay',
    kind: 'water',
    about: 'The water south of the stepping stones, and the river down to the stone bridge.',
    outline: [{ x: 3440, y: 1400 }, { x: 3530, y: 1350 }, { x: 3610, y: 1320 }, { x: 3740, y: 1305 }, { x: 3840, y: 1255 }, { x: 3940, y: 1245 }, { x: 3995, y: 1205 }, { x: 4100, y: 1195 }, { x: 4200, y: 1195 }, { x: 4400, y: 1185 }, { x: 4470, y: 1110 }, { x: 4560, y: 1128 }, { x: 4640, y: 1125 }, { x: 4690, y: 1190 }, { x: 4785, y: 1192 }, { x: 4760, y: 1275 }, { x: 4690, y: 1345 }, { x: 4600, y: 1395 }, { x: 4500, y: 1420 }, { x: 4250, y: 1462 }, { x: 4050, y: 1450 }, { x: 3900, y: 1438 }, { x: 3700, y: 1478 }, { x: 3550, y: 1498 }, { x: 3440, y: 1560 }, { x: 3400, y: 1620 }, { x: 3420, y: 1700 }, { x: 3455, y: 1800 }, { x: 3430, y: 1900 }, { x: 3330, y: 2010 }, { x: 3200, y: 2055 }, { x: 3040, y: 2160 }, { x: 2900, y: 2170 }, { x: 2800, y: 2110 }, { x: 2960, y: 2060 }, { x: 3150, y: 1960 }, { x: 3240, y: 1870 }, { x: 3258, y: 1780 }, { x: 3220, y: 1680 }, { x: 3200, y: 1600 }, { x: 3240, y: 1480 }, { x: 3340, y: 1410 }],
  },
  {
    id: 'lighthouse',
    kind: 'building',
    about: 'The lighthouse, the rock it stands on and the cliff down to the huts.',
    outline: [{ x: 4700, y: -205 }, { x: 4750, y: -140 }, { x: 4745, y: -60 }, { x: 4725, y: 100 }, { x: 4725, y: 165 }, { x: 4880, y: 160 }, { x: 4960, y: 155 }, { x: 5050, y: 170 }, { x: 5160, y: 215 }, { x: 5225, y: 290 }, { x: 5240, y: 420 }, { x: 5380, y: 400 }, { x: 5440, y: 520 }, { x: 5504, y: 560 }, { x: 5504, y: 690 }, { x: 5440, y: 720 }, { x: 5300, y: 640 }, { x: 5190, y: 560 }, { x: 5040, y: 565 }, { x: 4900, y: 580 }, { x: 4800, y: 590 }, { x: 4700, y: 625 }, { x: 4560, y: 560 }, { x: 4480, y: 470 }, { x: 4310, y: 420 }, { x: 4340, y: 320 }, { x: 4440, y: 250 }, { x: 4480, y: 200 }, { x: 4560, y: 170 }, { x: 4590, y: 0 }, { x: 4620, y: -140 }],
  },
  {
    id: 'pier',
    kind: 'building',
    about: 'The wooden pier by the lighthouse.',
    outline: [{ x: 4120, y: 420 }, { x: 4480, y: 370 }, { x: 4500, y: 430 }, { x: 4330, y: 540 }, { x: 4200, y: 540 }],
  },
  {
    id: 'rocks-north-beach',
    kind: 'rocks',
    about: 'The boulders of the north beach, east of the lake.',
    outline: [{ x: 2742, y: -345 }, { x: 2860, y: -320 }, { x: 2930, y: -310 }, { x: 2985, y: -250 }, { x: 2965, y: -205 }, { x: 2860, y: -205 }, { x: 2742, y: -225 }],
  },
  {
    id: 'rocks-warm-beach',
    kind: 'rocks',
    about: 'The boulders on the warm beach, above the path.',
    outline: [{ x: 2744, y: 568 }, { x: 2780, y: 620 }, { x: 2900, y: 640 }, { x: 2885, y: 690 }, { x: 2800, y: 735 }, { x: 2744, y: 738 }],
  },
  {
    id: 'beach-pool',
    kind: 'water',
    about: 'The little pool on the warm beach and the driftwood round it.',
    outline: [{ x: 3015, y: 905 }, { x: 3060, y: 860 }, { x: 3160, y: 840 }, { x: 3170, y: 790 }, { x: 3240, y: 900 }, { x: 3180, y: 935 }, { x: 3100, y: 955 }, { x: 3030, y: 935 }],
  },
  {
    id: 'driftwood',
    kind: 'log',
    about: 'The big driftwood on the warm beach.',
    outline: [{ x: 2895, y: 985 }, { x: 3000, y: 965 }, { x: 3060, y: 1000 }, { x: 3160, y: 970 }, { x: 3172, y: 990 }, { x: 3080, y: 1045 }, { x: 3065, y: 1160 }, { x: 2990, y: 1090 }],
  },
  {
    id: 'sandbar-post-box',
    kind: 'building',
    about: 'The red post box on the sandbar.',
    outline: [{ x: 3935, y: 985 }, { x: 3985, y: 985 }, { x: 3985, y: 1065 }, { x: 3935, y: 1065 }],
  },
  {
    id: 'rocks-south-bank',
    kind: 'rocks',
    about: 'The boulders on the south bank.',
    outline: [{ x: 4255, y: 1455 }, { x: 4330, y: 1430 }, { x: 4380, y: 1375 }, { x: 4450, y: 1370 }, { x: 4505, y: 1420 }, { x: 4555, y: 1455 }, { x: 4555, y: 1498 }, { x: 4490, y: 1502 }, { x: 4460, y: 1530 }, { x: 4400, y: 1525 }, { x: 4390, y: 1495 }, { x: 4290, y: 1485 }],
  },
  {
    id: 'barn',
    kind: 'building',
    about: 'The sewing barn with the patchwork roof.',
    outline: [{ x: 4240, y: 1900 }, { x: 4380, y: 1770 }, { x: 4540, y: 1780 }, { x: 4640, y: 1650 }, { x: 4790, y: 1615 }, { x: 4880, y: 1720 }, { x: 4920, y: 1860 }, { x: 4890, y: 2000 }, { x: 4860, y: 2060 }, { x: 4700, y: 2230 }, { x: 4560, y: 2180 }, { x: 4380, y: 2060 }, { x: 4260, y: 2000 }],
  },
  {
    id: 'thread-fence',
    kind: 'building',
    about: 'The fence of thread spools left of the barn.',
    outline: [{ x: 3380, y: 2160 }, { x: 3540, y: 2020 }, { x: 3720, y: 1930 }, { x: 3880, y: 1830 }, { x: 4080, y: 1750 }, { x: 4330, y: 1710 }, { x: 4380, y: 1770 }, { x: 4130, y: 1880 }, { x: 3920, y: 1970 }, { x: 3760, y: 2060 }, { x: 3580, y: 2160 }, { x: 3450, y: 2290 }],
  },
  {
    id: 'thread-fence-east',
    kind: 'building',
    about: 'The fence of thread spools right of the barn.',
    outline: [{ x: 4930, y: 1830 }, { x: 5020, y: 1825 }, { x: 5220, y: 1940 }, { x: 5430, y: 2070 }, { x: 5440, y: 2200 }, { x: 5350, y: 2200 }, { x: 5160, y: 2070 }, { x: 4930, y: 1960 }],
  },
  {
    id: 'oasis-pool',
    kind: 'water',
    about: 'The pool of the oasis, with its stones and the two wooden animals.',
    outline: [{ x: 3545, y: -470 }, { x: 3640, y: -545 }, { x: 3780, y: -560 }, { x: 3915, y: -525 }, { x: 3995, y: -450 }, { x: 3960, y: -340 }, { x: 3900, y: -330 }, { x: 3870, y: -390 }, { x: 3750, y: -385 }, { x: 3620, y: -400 }],
  },
  {
    id: 'oasis-palms-west',
    kind: 'pines',
    about: 'The palms left of the oasis pool.',
    outline: [{ x: 3430, y: -768 }, { x: 3640, y: -768 }, { x: 3600, y: -560 }, { x: 3570, y: -440 }, { x: 3500, y: -440 }, { x: 3440, y: -620 }],
  },
  {
    id: 'oasis-palms-east',
    kind: 'pines',
    about: 'The palms right of the oasis pool.',
    outline: [{ x: 3930, y: -768 }, { x: 4140, y: -768 }, { x: 4130, y: -640 }, { x: 4070, y: -560 }, { x: 4065, y: -420 }, { x: 3995, y: -420 }, { x: 3980, y: -560 }],
  },
  {
    id: 'cloth-line',
    kind: 'building',
    about: 'The cloth line by the lighthouse, with its two posts.',
    outline: [{ x: 4372, y: -475 }, { x: 4395, y: -475 }, { x: 4420, y: -430 }, { x: 4740, y: -375 }, { x: 4765, y: -395 }, { x: 4760, y: -255 }, { x: 4640, y: -275 }, { x: 4500, y: -305 }, { x: 4385, y: -320 }],
  },
  {
    id: 'clay-ovens',
    kind: 'building',
    about: 'The three clay ovens.',
    outline: [{ x: 4895, y: -320 }, { x: 4930, y: -390 }, { x: 4970, y: -415 }, { x: 5020, y: -410 }, { x: 5080, y: -325 }, { x: 5150, y: -300 }, { x: 5210, y: -230 }, { x: 5260, y: -190 }, { x: 5290, y: -90 }, { x: 5240, y: -60 }, { x: 5120, y: -75 }, { x: 5080, y: -150 }, { x: 4980, y: -180 }, { x: 4910, y: -250 }],
  },
  {
    id: 'mesa-east',
    kind: 'rocks',
    about: 'The red rocks above the ovens.',
    outline: [{ x: 4810, y: -768 }, { x: 4840, y: -600 }, { x: 4900, y: -545 }, { x: 5080, y: -500 }, { x: 5130, y: -410 }, { x: 5200, y: -440 }, { x: 5310, y: -450 }, { x: 5504, y: -440 }, { x: 5504, y: -768 }],
  },
  {
    id: 'beach-crate',
    kind: 'building',
    about: 'The wooden crate below the purple hut.',
    outline: [{ x: 5112, y: 1400 }, { x: 5180, y: 1355 }, { x: 5232, y: 1372 }, { x: 5225, y: 1450 }, { x: 5165, y: 1480 }, { x: 5115, y: 1455 }],
  },
  // The five huts and the deck chair: the same outlines that open their games.
  ...Object.entries(BEACH_HUTS).map(([game, outline]): PaintedBlocker => ({ id: `hut-${game}`, kind: 'building', about: `The beach hut (or chair) of ${game}.`, outline })),
  // The islands (ow-22), traced from the tiles of columns 4 to 6. Between the three seas lie the two rows of stepping stones.
  {
    id: 'islands-bay',
    kind: 'water',
    about: 'The bay inside the ring of stones.',
    outline: [{ x: 5560, y: 130 }, { x: 5565, y: 30 }, { x: 5650, y: -40 }, { x: 5750, y: -100 }, { x: 5900, y: -140 }, { x: 5990, y: -210 }, { x: 6100, y: -260 }, { x: 6200, y: -310 }, { x: 6290, y: -370 }, { x: 6450, y: -410 }, { x: 6700, y: -425 }, { x: 6900, y: -405 }, { x: 6960, y: -330 }, { x: 7090, y: -275 }, { x: 7200, y: -320 }, { x: 7440, y: -325 }, { x: 7600, y: -330 }, { x: 7780, y: -330 }, { x: 7900, y: -300 }, { x: 8000, y: -265 }, { x: 8100, y: -205 }, { x: 8250, y: -200 }, { x: 8400, y: -195 }, { x: 8475, y: -205 }, { x: 8560, y: -170 }, { x: 8700, y: -140 }, { x: 8850, y: -90 }, { x: 8905, y: -30 }, { x: 8900, y: 50 }, { x: 8870, y: 90 }, { x: 8850, y: 170 }, { x: 8770, y: 230 }, { x: 8690, y: 280 }, { x: 8560, y: 225 }, { x: 8440, y: 285 }, { x: 8330, y: 275 }, { x: 8150, y: 280 }, { x: 8000, y: 320 }, { x: 7900, y: 380 }, { x: 7870, y: 450 }, { x: 7870, y: 520 }, { x: 7800, y: 560 }, { x: 7700, y: 580 }, { x: 7560, y: 600 }, { x: 7450, y: 580 }, { x: 7300, y: 590 }, { x: 7200, y: 580 }, { x: 7150, y: 560 }, { x: 7125, y: 540 }, { x: 7080, y: 490 }, { x: 7020, y: 450 }, { x: 6900, y: 400 }, { x: 6700, y: 340 }, { x: 6560, y: 300 }, { x: 6440, y: 300 }, { x: 6330, y: 300 }, { x: 6270, y: 210 }, { x: 6180, y: 180 }, { x: 6060, y: 180 }, { x: 5900, y: 185 }, { x: 5880, y: 155 }, { x: 5780, y: 150 }, { x: 5690, y: 190 }, { x: 5600, y: 170 }],
  },
  {
    id: 'islands-sea-south',
    kind: 'water',
    about: 'The sea south of the first stones and of the first island, with the pier, the rowing boat, the sailing boat and the red roofs on the far side.',
    outline: [{ x: 7210, y: 710 }, { x: 7170, y: 740 }, { x: 7100, y: 800 }, { x: 7060, y: 860 }, { x: 6960, y: 930 }, { x: 6900, y: 900 }, { x: 6800, y: 870 }, { x: 6680, y: 862 }, { x: 6600, y: 878 }, { x: 6480, y: 908 }, { x: 6410, y: 945 }, { x: 6385, y: 1010 }, { x: 6388, y: 1070 }, { x: 6405, y: 1110 }, { x: 6445, y: 1150 }, { x: 6480, y: 1185 }, { x: 6560, y: 1190 }, { x: 6665, y: 1290 }, { x: 6640, y: 1330 }, { x: 6600, y: 1390 }, { x: 6480, y: 1440 }, { x: 6420, y: 1480 }, { x: 6395, y: 1530 }, { x: 6430, y: 1600 }, { x: 6430, y: 1680 }, { x: 6460, y: 1740 }, { x: 6450, y: 1830 }, { x: 6400, y: 1845 }, { x: 6385, y: 1920 }, { x: 6405, y: 1990 }, { x: 6450, y: 2060 }, { x: 6560, y: 2130 }, { x: 6680, y: 2170 }, { x: 6860, y: 2165 }, { x: 7120, y: 2110 }, { x: 7160, y: 2304 }, { x: 9632, y: 2304 }, { x: 9632, y: 600 }, { x: 9170, y: 600 }, { x: 9130, y: 720 }, { x: 9000, y: 800 }, { x: 8900, y: 830 }, { x: 8790, y: 848 }, { x: 8700, y: 828 }, { x: 8620, y: 795 }, { x: 8560, y: 725 }, { x: 8470, y: 665 }, { x: 8330, y: 645 }, { x: 8200, y: 655 }, { x: 8100, y: 635 }, { x: 7980, y: 605 }, { x: 7900, y: 615 }, { x: 7860, y: 665 }, { x: 7760, y: 700 }, { x: 7650, y: 700 }, { x: 7560, y: 730 }, { x: 7450, y: 705 }, { x: 7300, y: 720 }],
  },
  {
    id: 'islands-sea-outer',
    kind: 'water',
    about: 'The sea beyond the two islands, up to the far shore.',
    outline: [{ x: 9632, y: -768 }, { x: 9400, y: -740 }, { x: 9200, y: -660 }, { x: 8900, y: -650 }, { x: 8500, y: -650 }, { x: 8200, y: -680 }, { x: 8000, y: -640 }, { x: 7960, y: -560 }, { x: 7900, y: -470 }, { x: 7870, y: -425 }, { x: 7960, y: -400 }, { x: 8060, y: -380 }, { x: 8150, y: -330 }, { x: 8250, y: -320 }, { x: 8380, y: -300 }, { x: 8460, y: -285 }, { x: 8560, y: -330 }, { x: 8700, y: -360 }, { x: 8900, y: -412 }, { x: 9060, y: -412 }, { x: 9290, y: -430 }, { x: 9380, y: -370 }, { x: 9480, y: -300 }, { x: 9540, y: -220 }, { x: 9530, y: -130 }, { x: 9480, y: -60 }, { x: 9410, y: 30 }, { x: 9290, y: 60 }, { x: 9200, y: 110 }, { x: 9130, y: 125 }, { x: 9060, y: 145 }, { x: 9020, y: 195 }, { x: 8960, y: 245 }, { x: 8930, y: 290 }, { x: 8960, y: 330 }, { x: 9040, y: 400 }, { x: 9130, y: 480 }, { x: 9170, y: 600 }, { x: 9632, y: 600 }],
  },
  {
    id: 'stage',
    kind: 'building',
    about: 'The round stone stage on the beach, with its seats.',
    outline: [{ x: 6580, y: 600 }, { x: 6590, y: 550 }, { x: 6640, y: 510 }, { x: 6720, y: 485 }, { x: 6800, y: 480 }, { x: 6880, y: 495 }, { x: 6950, y: 530 }, { x: 6990, y: 570 }, { x: 6998, y: 620 }, { x: 6985, y: 680 }, { x: 6940, y: 715 }, { x: 6870, y: 735 }, { x: 6780, y: 735 }, { x: 6735, y: 720 }, { x: 6740, y: 680 }, { x: 6670, y: 685 }, { x: 6630, y: 670 }, { x: 6590, y: 650 }],
  },
  {
    id: 'rock-stage',
    kind: 'rocks',
    about: 'The boulder below the stage.',
    outline: [{ x: 6770, y: 815 }, { x: 6785, y: 790 }, { x: 6815, y: 781 }, { x: 6845, y: 795 }, { x: 6855, y: 825 }, { x: 6830, y: 842 }, { x: 6785, y: 835 }],
  },
  {
    id: 'rocks-stage',
    kind: 'rocks',
    about: 'The boulders at the water beside it.',
    outline: [{ x: 6855, y: 860 }, { x: 6880, y: 820 }, { x: 6930, y: 808 }, { x: 6985, y: 820 }, { x: 7040, y: 830 }, { x: 7060, y: 870 }, { x: 7040, y: 920 }, { x: 6960, y: 925 }, { x: 6890, y: 915 }, { x: 6870, y: 880 }],
  },
  {
    id: 'rocks-buoy',
    kind: 'rocks',
    about: 'The boulders on the sand by the buoy.',
    outline: [{ x: 6405, y: 1230 }, { x: 6420, y: 1195 }, { x: 6460, y: 1185 }, { x: 6510, y: 1200 }, { x: 6520, y: 1225 }, { x: 6570, y: 1212 }, { x: 6610, y: 1235 }, { x: 6660, y: 1300 }, { x: 6600, y: 1305 }, { x: 6560, y: 1300 }, { x: 6490, y: 1305 }, { x: 6450, y: 1290 }],
  },
  {
    id: 'rocks-lemon-path',
    kind: 'rocks',
    about: 'The boulders along the path to the lemon trees.',
    outline: [{ x: 6275, y: 1560 }, { x: 6290, y: 1525 }, { x: 6330, y: 1520 }, { x: 6380, y: 1550 }, { x: 6385, y: 1600 }, { x: 6420, y: 1690 }, { x: 6500, y: 1700 }, { x: 6520, y: 1750 }, { x: 6460, y: 1800 }, { x: 6410, y: 1840 }, { x: 6360, y: 1810 }, { x: 6370, y: 1775 }, { x: 6340, y: 1745 }, { x: 6290, y: 1730 }, { x: 6262, y: 1650 }, { x: 6275, y: 1605 }],
  },
  {
    id: 'rocks-hill',
    kind: 'rocks',
    about: 'The boulders on the hill, above the path.',
    outline: [{ x: 5570, y: 440 }, { x: 5600, y: 340 }, { x: 5680, y: 335 }, { x: 5760, y: 380 }, { x: 5790, y: 440 }, { x: 5740, y: 480 }, { x: 5640, y: 480 }],
  },
  {
    id: 'rocks-hamlet',
    kind: 'rocks',
    about: 'The boulders at the water below the hamlet.',
    outline: [{ x: 6905, y: -410 }, { x: 6930, y: -455 }, { x: 6965, y: -440 }, { x: 6990, y: -410 }, { x: 7090, y: -418 }, { x: 7115, y: -405 }, { x: 7135, y: -350 }, { x: 7090, y: -315 }, { x: 6985, y: -335 }, { x: 6950, y: -360 }],
  },
  {
    id: 'olives-hill',
    kind: 'pines',
    about: 'The olive trees on the hill, between the path and the houses.',
    outline: [{ x: 5665, y: 690 }, { x: 5660, y: 600 }, { x: 5690, y: 540 }, { x: 5780, y: 420 }, { x: 5900, y: 350 }, { x: 6000, y: 360 }, { x: 6130, y: 375 }, { x: 6140, y: 440 }, { x: 6100, y: 485 }, { x: 6000, y: 530 }, { x: 5960, y: 580 }, { x: 5950, y: 640 }, { x: 5980, y: 700 }, { x: 5950, y: 795 }, { x: 5860, y: 805 }, { x: 5720, y: 800 }, { x: 5680, y: 760 }],
  },
  {
    id: 'lemon-grove',
    kind: 'pines',
    about: 'The rows of lemon trees, crowns and trunks.',
    outline: [{ x: 5650, y: 1650 }, { x: 5740, y: 1640 }, { x: 5830, y: 1590 }, { x: 5900, y: 1620 }, { x: 6050, y: 1630 }, { x: 6100, y: 1700 }, { x: 6180, y: 1730 }, { x: 6178, y: 1800 }, { x: 6125, y: 1850 }, { x: 6125, y: 2000 }, { x: 6145, y: 2080 }, { x: 6205, y: 2035 }, { x: 6265, y: 2035 }, { x: 6295, y: 2100 }, { x: 6245, y: 2150 }, { x: 6245, y: 2303 }, { x: 5600, y: 2303 }, { x: 5600, y: 1900 }],
  },
  // The things at the pier that stand on the sand, and the white houses. The flat stones of the last game are walked on.
  ...(['number-line', 'hungry-fish'] as const).map((game): PaintedBlocker => ({ id: `pier-${game}`, kind: 'building', about: `The toy of ${game} at the pier.`, outline: PIER_THINGS[game] })),
  ...Object.entries(WHITE_HOUSES).map(([id, outline]): PaintedBlocker => ({ id, kind: 'building', about: `The white house ${id}.`, outline })),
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
