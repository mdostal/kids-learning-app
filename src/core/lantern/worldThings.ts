/**
 * Things in the Lantern home world that answer a tap (playtest check C8).
 *
 * Founder, 2026-12-05: "the entire common environment has to be interactive,
 * fun". Every interactive thing painted on the map is listed here with its tap
 * reaction, and `tests/unit/worldThings.test.ts` checks the list: each thing
 * stands on a tile a child can walk to, is in view from its trail junction,
 * and has touch areas big enough for a small finger. A browser test taps each one.
 *
 * Pure data and maths (no Phaser). Points are in the painting's own pixels,
 * like `homeMap.ts`.
 */

import type { ToyFoley } from './foleyToys';
import { boxRound } from './beachHuts';
import { COAST_THINGS } from './coastThings';
import { ISLAND_THINGS } from './islandThings';
import { deckLocal, ICICLE_SPOTS, PLANK_PITCH, PLANK_SPOTS } from './footbridge';
import { type Pt, type TrailNode } from './homeMap';
import type { PickMend } from './mendPatch';
import { PAINTED_BLOCKERS } from './paintedGround';
import SOUTH from './southThings.json' with { type: 'json' };

/**
 * What a tap does:
 * - `pick`: the part pops out of where it lies and grows back a little later (garden vegetables, fallen apples, the
 *   fruit of a basket). What it leaves behind: `WorldThing.leaves`.
 * - `shake`: the tree shivers from its foot and drops puffs of snow (snowy firs); a haystack drops straw, an olive tree olives (`WorldThing.drops`).
 * - `swing`: the lantern swings from its hook and glows brighter.
 * - `puff`: the chimney puffs a few rings of smoke.
 * - `peek`: the door swings open on a warm room, someone inside peeks out and blinks, and it shuts.
 * - `ride`: the guide hops onto the sled for a short, joyful ride down the snowy hill.
 * - `spin`: the guide does a spinning pirouette on the ice with sparkles (ice pond).
 * - `note`: the part plays its pentatonic note (a plank, an icicle or a log) and bounces (PANT-2651).
 *   It is never busy: the voice budget in foleyToys.ts keeps fast taps from piling up.
 * - `ring`: the school bell swings in its tower and rings (ow-04).
 * - `quack`: the duck bobs on the pond and quacks (ow-04).
 * - `turn`: the river pushes the mill wheel round: its spokes go round inside the rim, with small splashes (ow-12).
 * - `splash`: the water in the well splashes up, twice (ow-15).
 * - `knock`: a knock on a house he cannot walk to; its window lights up for a moment and the guide turns to look (ow-18).
 * - `beam`: the lighthouse's lamp lights up and its beam goes round once (ow-19).
 * - `dusk`: the sun-and-moon bell rings and the home map drifts into dusk, or back to day (PANT-2651).
 */
export type ThingTap = 'pick' | 'shake' | 'swing' | 'puff' | 'peek' | 'ride' | 'spin' | 'note' | 'ring' | 'quack' | 'turn' | 'splash' | 'knock' | 'beam' | 'dusk';

export const THING_TAPS: readonly ThingTap[] = ['pick', 'shake', 'swing', 'puff', 'peek', 'ride', 'spin', 'note', 'ring', 'quack', 'turn', 'splash', 'knock', 'beam', 'dusk'];

/** How long each kind of reaction lasts (ms); a part is not tapped again until it is over. A ride and a spin begin with a walk: they last until they are done, and so does a turn. */
export const TAP_MS: Record<Exclude<ThingTap, 'pick' | 'note'>, number> = {
  shake: 1100,
  swing: 2000,
  puff: 1800,
  peek: 2400,
  ride: 2600,
  spin: 2200,
  ring: 2400,
  quack: 1400,
  turn: 2800,
  splash: 1500,
  knock: 1800,
  beam: 2800,
  dusk: 1200,
};

/** One tappable part of a thing (a vegetable in the garden, one tree of a stand, a lantern, a door). */
export interface ThingPart {
  id: string;
  /** Middle of the part in the painting (a chimney: the top of its pot, where the smoke comes out). */
  at: Pt;
  /** Radius of the part in the painting: how much of the painting pops out with it, and of the soil left behind. */
  r: number;
  /**
   * The picture cut out of the painting that moves (centre and size): a whole tree for `shake`,
   * the lantern and its hook for `swing`, the door leaf for `peek`. It turns about its foot,
   * its top and its left edge. For `turn`: the oval inside the wheel's rim.
   */
  cut?: Pt & { width: number; height: number };
  /** A musical part's scale degree (0..7 of `PENTA`); a `note` part without one is not an instrument (the acorn basket). */
  note?: number;
  /** The surface sounds under a musical part's note. */
  foley?: readonly ToyFoley[];
  /**
   * It hangs from its thing and keeps its own shape (an icicle under the footbridge's beam). When the thing
   * is turned on the ground it is not turned and squashed with it: it hangs straight down from where the
   * turn put its `at`, and a tap reaches it there (`pickPlaced`).
   */
  hangs?: boolean;
  /** What a moving picture is cut out along, where it has more than snow round it (painting px). Without it the cut fades out at its edges. */
  outline?: readonly Pt[];
  /** What lights up, corner by corner, as it is painted: for `knock` the glass of the window, for the stage's seats (`note`) their row. */
  pane?: readonly Pt[];
  /** A picked part that leaves grass or an empty basket: what is mended while it is gone, and with what. */
  mend?: PickMend;
}

export interface WorldThing {
  id: string;
  tap: ThingTap;
  /** The trail junction the guide stands on to see the thing. */
  node: TrailNode;
  /** The touch area in the painting (centre and size). A tap anywhere in it reaches the nearest part. */
  area: Pt & { width: number; height: number };
  /** What of the area is the thing, where a box would take the ground beside it too (a big house on a slant). Painting px. */
  outline?: readonly Pt[];
  parts: readonly ThingPart[];
  /** Part of the painting, touched where it is painted: Dev Mode gives it no handle, which would only move where it is tapped. */
  painted?: true;
  /** What a `pick` leaves behind: the garden's soil, the grass beside an apple, or the basket with its fruit out of it. */
  leaves?: 'soil' | 'grass' | 'basket';
  /** What a `shake` lets fall, when it is not snow. */
  drops?: 'straw' | 'olives';
  /**
   * The painted house this thing is part of (a door, a chimney). A tap on it plays its reaction and
   * then does what a tap on the house does: the guide walks over and asks "go in?".
   */
  house?: TrailNode;
}

/** The world tile the farm garden is painted on: one east and one south of the village. */
export const GARDEN_TILE = { col: 1, row: 1 } as const;

/** A point on the farm tile (its own pixels) as a world point. */
const farm = (x: number, y: number): Pt => ({ x: 1376 * GARDEN_TILE.col + x, y: 768 * GARDEN_TILE.row + y });

/**
 * The farm garden by the meadow trail: two raised beds. The front bed has round
 * vegetables and carrots in rows, the back bed heads of lettuce. Each part sits
 * on a vegetable in the painting.
 */
export const GARDEN: WorldThing = {
  id: 'garden',
  tap: 'pick',
  leaves: 'soil',
  node: 'farm',
  area: { ...farm(855, 245), width: 300, height: 220 },
  parts: [
    { id: 'tomato', at: farm(782, 288), r: 15 },
    { id: 'beet', at: farm(818, 257), r: 16 },
    { id: 'turnip', at: farm(806, 301), r: 15 },
    { id: 'onion', at: farm(828, 287), r: 12 },
    { id: 'carrot', at: farm(845, 273), r: 13 },
    { id: 'cabbage', at: farm(850, 299), r: 14 },
    { id: 'squash', at: farm(834, 316), r: 14 },
    { id: 'pepper', at: farm(871, 282), r: 14 },
    { id: 'sprout', at: farm(899, 293), r: 14 },
    { id: 'kohlrabi', at: farm(879, 314), r: 14 },
    { id: 'pumpkin', at: farm(865, 330), r: 14 },
    { id: 'lettuce-1', at: farm(905, 205), r: 17 },
    { id: 'lettuce-2', at: farm(931, 188), r: 17 },
    { id: 'lettuce-3', at: farm(937, 245), r: 18 },
    { id: 'lettuce-4', at: farm(961, 218), r: 17 },
    { id: 'lettuce-5', at: farm(986, 210), r: 16 },
  ],
};

/** Snow-laden firs at the bottom-left of Ramble Hollow, beside Sled Hill. */
export const FIRS_WEST: WorldThing = {
  id: 'firs-west',
  tap: 'shake',
  node: 'sledHill',
  area: { x: 115, y: 705, width: 230, height: 126 },
  parts: [
    { id: 'fir-1', at: { x: 45, y: 700 }, r: 42, cut: { x: 45, y: 646, width: 96, height: 244 } },
    { id: 'fir-2', at: { x: 165, y: 705 }, r: 48, cut: { x: 168, y: 684, width: 140, height: 168 } },
  ],
};

/** The two snowy firs at the south edge of Ramble Hollow. */
export const FIRS_SOUTH: WorldThing = {
  id: 'firs-south',
  tap: 'shake',
  node: 'shoreBend',
  area: { x: 1012, y: 735, width: 166, height: 66 },
  parts: [
    { id: 'fir-1', at: { x: 950, y: 735 }, r: 30, cut: { x: 925, y: 683, width: 116, height: 170 } },
    { id: 'fir-2', at: { x: 1045, y: 735 }, r: 40, cut: { x: 1042, y: 714, width: 92, height: 108 } },
  ],
};

/** A snowy fir past the Kwanzaa house, where the village meets Shell Shore coast. */
export const FIRS_EAST: WorldThing = {
  id: 'firs-east',
  tap: 'shake',
  // The bend of the shore path the founder drew (2026-12-19), right below the firs.
  node: 's10p5',
  area: { x: 1440, y: 500, width: 76, height: 110 },
  parts: [{ id: 'fir-1', at: { x: 1436, y: 500 }, r: 36, cut: { x: 1437, y: 475, width: 96, height: 210 } }],
};

/** The two tall pines by the Whisper Woods sign (0, -1). */
export const FIRS_NORTH: WorldThing = {
  id: 'firs-north',
  tap: 'shake',
  node: 'woods',
  area: { x: 796, y: -572, width: 222, height: 230 },
  parts: [
    { id: 'pine-small', at: { x: 722, y: -540 }, r: 42, cut: { x: 722, y: -560, width: 124, height: 216 } },
    { id: 'pine-tall', at: { x: 845, y: -560 }, r: 52, cut: { x: 845, y: -580, width: 158, height: 252 } },
  ],
};

/** The snow-laden firs of the north-west clearing (-1, -1). */
export const FIRS_NW: WorldThing = {
  id: 'firs-nw',
  tap: 'shake',
  node: 'nwClearing',
  area: { x: -641, y: -286, width: 346, height: 420 },
  parts: [
    { id: 'fir-small', at: { x: -745, y: -230 }, r: 60, cut: { x: -745, y: -236, width: 176, height: 300 } },
    { id: 'fir-tall', at: { x: -585, y: -280 }, r: 80, cut: { x: -580, y: -286, width: 276, height: 460 } },
  ],
};

const outlineOf = (...points: (readonly [number, number])[]): Pt[] => points.map(([x, y]) => ({ x, y }));

/** The three haystacks by the farm shop (ow-15): each shivers for itself and sheds a little straw. */
export const HAYSTACKS: WorldThing = {
  id: 'haystacks',
  tap: 'shake',
  drops: 'straw',
  node: 's40p11',
  area: { x: 902, y: 1638, width: 380, height: 312 },
  parts: [
    {
      id: 'stack-west',
      at: { x: 782, y: 1640 },
      r: 60,
      cut: { x: 782, y: 1632, width: 148, height: 176 },
      outline: outlineOf([752, 1548], [766, 1546], [772, 1568], [800, 1578], [826, 1606], [828, 1620], [848, 1652], [852, 1690], [834, 1700], [800, 1714], [750, 1716], [718, 1702], [712, 1670], [720, 1648], [715, 1622], [722, 1594], [744, 1572]),
    },
    {
      id: 'stack-front',
      at: { x: 902, y: 1710 },
      r: 60,
      cut: { x: 902, y: 1706, width: 152, height: 180 },
      outline: outlineOf([876, 1622], [888, 1622], [890, 1640], [920, 1650], [944, 1682], [948, 1700], [964, 1728], [974, 1748], [960, 1772], [920, 1788], [870, 1790], [832, 1774], [830, 1742], [842, 1722], [834, 1694], [842, 1664], [872, 1642]),
    },
    {
      id: 'stack-tall',
      at: { x: 1010, y: 1600 },
      r: 76,
      cut: { x: 1006, y: 1594, width: 182, height: 224 },
      outline: outlineOf([976, 1486], [986, 1486], [990, 1508], [1030, 1526], [1058, 1560], [1060, 1582], [1084, 1620], [1092, 1654], [1066, 1684], [1040, 1700], [980, 1704], [956, 1700], [946, 1676], [918, 1650], [922, 1616], [930, 1598], [922, 1578], [936, 1538], [972, 1512]),
    },
  ],
};

/** The school's well (ow-15): a tap splashes up out of its dark mouth. */
export const WELL: WorldThing = {
  id: 'well',
  tap: 'splash',
  node: 's38p21',
  area: { x: -162, y: 1996, width: 200, height: 236 },
  parts: [{ id: 'water', at: { x: -172, y: 2034 }, r: 44 }],
};

/** An outline of the painted ground, by its id. */
const painted = (id: string): readonly Pt[] => PAINTED_BLOCKERS.find((b) => b.id === id)!.outline;

/** The tower of the lighthouse, up to the gallery where its lamp's own outline begins. */
const TOWER: readonly Pt[] = ([[4560, -14], [4605, -60], [4625, -40], [4670, -21], [4700, -17.5], [4730, -25], [4752.5, -45], [4752.5, 240], [4560, 240]] as const).map(([x, y]) => ({ x, y }));

/** The lighthouse (ow-18). Nobody can walk to it yet: it stands on its rock in the sea. The window nearest the tap lights up. Above it its lamp answers for itself (`LIGHTHOUSE_LAMP`). */
export const LIGHTHOUSE: WorldThing = {
  id: 'lighthouse',
  tap: 'knock',
  node: 's54p2',
  area: boxRound(TOWER),
  outline: TOWER,
  parts: [
    { id: 'upper-window', at: { x: 4640, y: 51 }, r: 20, pane: outlineOf([4627, 34], [4658, 41], [4652, 71], [4621, 63]) },
    { id: 'lower-window', at: { x: 4622, y: 165 }, r: 20, pane: outlineOf([4607, 149], [4639, 155], [4633, 183], [4603, 176]) },
  ],
};

/** The sewing barn (ow-18). Its path lies on land that is not open yet. */
export const SEWING_BARN: WorldThing = {
  id: 'sewing-barn',
  tap: 'knock',
  node: 'barnView',
  area: boxRound(painted('barn')),
  outline: painted('barn'),
  parts: [{ id: 'loft-window', at: { x: 4572, y: 1925 }, r: 34, pane: outlineOf([4549, 1893], [4603, 1916], [4592, 1958], [4540, 1933]) }],
};

/** The Christmas cabin's lanterns: one hanging from the porch roof, one standing on the step rail. */
export const PORCH_LANTERNS: WorldThing = {
  id: 'porch-lanterns',
  tap: 'swing',
  node: 'christmas',
  area: { x: 553, y: 372, width: 54, height: 90 },
  parts: [
    { id: 'hanging', at: { x: 535, y: 342 }, r: 12, cut: { x: 535, y: 337, width: 22, height: 34 } },
    { id: 'standing', at: { x: 550, y: 400 }, r: 12, cut: { x: 550, y: 399, width: 20, height: 28 } },
  ],
};

/** The Hanukkah house's chimney, poking out of the snow on its roof. */
export const HANUKKAH_CHIMNEY: WorldThing = {
  id: 'hanukkah-chimney',
  tap: 'puff',
  node: 'hanukkah',
  house: 'hanukkah',
  area: { x: 818, y: 140, width: 56, height: 56 },
  parts: [{ id: 'chimney', at: { x: 818, y: 134 }, r: 16 }],
};

/** The three holiday houses' front doors — full unclipped touch areas now that signposts stand well clear. */
export const DOORS: readonly WorldThing[] = [
  {
    id: 'christmas-door',
    tap: 'peek',
    node: 'christmas',
    house: 'christmas',
    area: { x: 460, y: 382, width: 56, height: 68 },
    parts: [{ id: 'door', at: { x: 460, y: 382 }, r: 16, cut: { x: 460, y: 388, width: 30, height: 56 } }],
  },
  {
    id: 'hanukkah-door',
    tap: 'peek',
    node: 'hanukkah',
    house: 'hanukkah',
    area: { x: 742, y: 262, width: 56, height: 56 },
    parts: [{ id: 'door', at: { x: 746, y: 267 }, r: 16, cut: { x: 746, y: 267, width: 30, height: 46 } }],
  },
  {
    id: 'kwanzaa-door',
    tap: 'peek',
    node: 'kwanzaa',
    house: 'kwanzaa',
    area: { x: 1077, y: 410, width: 56, height: 74 },
    parts: [{ id: 'door', at: { x: 1077, y: 400 }, r: 18, cut: { x: 1077, y: 421, width: 30, height: 78 } }],
  },
];

/**
 * The sled's path down Sled Hill (painting pixels): the crest where it rests, then the whole slope, right and
 * down, over the open snow where the chime bridge used to lie and on to the edge of the walking trail south
 * of it (the trail from s1p18 up to the plaza). The bridge is on the cabin lawn to the north since the 12-22
 * bake, well clear of the run. The founder drew the run on a 50 px grid (12-22): "the footbridge is not in the way",
 * "all the way down the hill, a little ridiculous", and from the old bottom at (372, 644) "down one more
 * block, right two blocks", so the sled "ends up just at the edge of the walking path".
 */
export const SLED_RIDE: readonly Pt[] = [
  { x: 100, y: 481 },
  { x: 236, y: 562 },
  { x: 372, y: 644 },
  { x: 422, y: 669 },
  { x: 472, y: 694 },
];

/**
 * The wooden sled at the crest of Sled Hill, west of the Christmas cabin (PANT-2047). It is a prop of
 * its own (src/core/lantern/sledRig.ts, src/scenes/lantern/sledProp.ts) that rests where the small
 * sled was painted on the map (that one is painted out), in the wedge between the two trails that
 * meet at Sled Hill: the trail from s33p9 passes behind its backrest and the west gate trail in front
 * of its runners. The area is the resting sled's box (SLED_REST_BOX).
 */
export const SLED: WorldThing = {
  id: 'sled',
  tap: 'ride',
  node: 'sledHill',
  area: { x: 100, y: 481, width: 176, height: 144 },
  parts: [{ id: 'sled', at: { x: 100, y: 481 }, r: 76 }],
};

/** The frozen pond in the middle of the village plaza: a tap makes the guide pirouette on the ice. */
export const ICE_POND: WorldThing = {
  id: 'ice-pond',
  tap: 'spin',
  node: 'plaza',
  // Set clear of the guide's starting spot (`plaza`, the ring's north point) so it never swallows a drag on the guide.
  area: { x: 675, y: 536, width: 128, height: 74 },
  parts: [{ id: 'ice', at: { x: 675, y: 536 }, r: 36 }],
};

/**
 * The Frosted Chime Footbridge (PANT-2651): one painted picture, a flat deck of six planks laid along the
 * trail the guide walks across (`footbridge.ts`). Since 12-22 that is the trail from Sled Hill to the west
 * of the plaza ring, across the Christmas cabin's lawn (until then, the trail to the ring's south-west);
 * the baked pose puts it there, turned on the ground. The planks rise C D E G A C from west to east, so
 * walking east (towards the plaza) plays up the scale and walking west down it; four icicles hang under
 * the front beam. The parts sit where the picture's planks and beam are, in the bridge as drawn.
 */
export const CHIME_BRIDGE: WorldThing = {
  id: 'chime-bridge',
  tap: 'note',
  node: 'sledHill',
  // The whole picture as drawn (its deck at `DECK.angle`) and the icicles under it. The baked pose moves, sizes
  // and turns it with the bridge (`inPlacedArea`).
  area: { x: 133, y: 560, width: 176, height: 122 },
  parts: [
    ...PLANK_SPOTS.map((at, deg): ThingPart => ({ id: `plank-${deg}`, at, r: 9, note: deg, foley: ['wood', 'snow'] })),
    ...[5, 6, 7, 6].map((deg, i): ThingPart => ({ id: `icicle-${i}`, at: ICICLE_SPOTS[i]!, r: 7, note: deg, foley: ['ice'], hangs: true })),
  ],
};

/** A plank's footprint on the deck (painting px): half its width along the deck, half its length across it. */
export const PLANK_HALF = { x: PLANK_PITCH / 2, y: 30 } as const;

/** The plank under a point on the bridge (the guide's feet), if any: measured along and across the deck, which follows its trail. */
export function plankAt(p: Pt, offset?: Pt): ThingPart | undefined {
  const at = deckLocal(offset ? { x: p.x - offset.x, y: p.y - offset.y } : p);
  return CHIME_BRIDGE.parts.find((q) => {
    if (!q.id.startsWith('plank-')) return false;
    const plank = deckLocal(q.at);
    return Math.abs(at.along - plank.along) <= PLANK_HALF.x && Math.abs(at.across - plank.across) <= PLANK_HALF.y;
  });
}

/** Where the beaver pops up on the east bank of the bridge to clap (in the bridge as drawn: it moves and turns with it). */
export const BEAVER_AT: Pt = { x: 232, y: 598 };

/**
 * The Acorn Xylophone in the Whisper Woods clearing, below the hollow log (PANT-2651).
 * Eight birch logs from the longest and lowest on the left to the shortest and highest
 * on the right (C5 up to E6), and an acorn basket above the high end: a tap on it rolls
 * an acorn down the logs.
 */
export const ACORN_XYLOPHONE: WorldThing = {
  id: 'acorn-xylophone',
  tap: 'note',
  node: 'woods',
  area: { x: 640, y: -325, width: 210, height: 100 },
  parts: [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((deg): ThingPart => ({ id: `log-${deg}`, at: { x: 558 + deg * 22, y: -318 }, r: 10, note: deg, foley: ['wood'] })),
    { id: 'basket', at: { x: 727, y: -356 }, r: 14 },
  ],
};

/** The acorn's falling run down the logs (scale degrees), the gap between notes (ms), and how many may roll at once. */
export const ACORN_RUN: readonly number[] = [7, 5, 4, 2, 0];
export const ACORN_GAP_MS = 140;
export const MAX_ACORNS = { rich: 3, lite: 1 } as const;

/** The Bedtime Twilight Dial: a sun-and-moon bell on a short post on the open snow east of the plaza (PANT-2651). */
export const DIAL_BELL: WorldThing = {
  id: 'dial-bell',
  tap: 'dusk',
  node: 'plazaNE',
  area: { x: 900, y: 458, width: 56, height: 70 },
  parts: [{ id: 'bell', at: { x: 900, y: 450 }, r: 20 }],
};

/** Where a picture cut out of the painted south (tools/lantern/south/build.py) belongs in the painting. */
const southCut = (frame: keyof typeof SOUTH.frames): Pt & { width: number; height: number } => {
  const f = SOUTH.frames[frame];
  return { ...f.at, width: f.width / SOUTH.pxPerPainting, height: f.height / SOUTH.pxPerPainting };
};

/** The bell in the schoolhouse's tower (ow-04), seen and tapped from the trail that comes down past it. */
export const SCHOOL_BELL: WorldThing = {
  id: 'school-bell',
  tap: 'ring',
  node: 'bellStop',
  area: { x: -945, y: 1651, width: 100, height: 116 },
  parts: [{ id: 'bell', at: { x: -955, y: 1651 }, r: 38, cut: southCut('bell') }],
};

/** The three wooden ducks on the pond (ow-04): each answers for itself, a tap between them reaches the nearest. */
export const POND_DUCKS: WorldThing = {
  id: 'pond-ducks',
  tap: 'quack',
  node: 'duckStop',
  area: { x: 1385, y: 1873, width: 214, height: 124 },
  parts: [
    { id: 'duck-brown', at: southCut('duck-brown'), r: 34, cut: southCut('duck-brown') },
    { id: 'duck-big', at: southCut('duck-big'), r: 40, cut: southCut('duck-big') },
    { id: 'duckling', at: southCut('duckling'), r: 28, cut: southCut('duckling') },
  ],
};

/** The frozen lake in the west (ow-10). The guide spins a step below the highest line he may walk on. */
export const FROZEN_LAKE: WorldThing = {
  id: 'frozen-lake',
  tap: 'spin',
  node: 'lakeShore',
  area: { x: -1760, y: -560, width: 280, height: 150 },
  parts: [{ id: 'ice', at: { x: -1760, y: -560 }, r: 36 }],
};

/**
 * The lantern on the deck by the lake (ow-10). It hangs near the top edge of the open land, so on the screen it always
 * shows between the top bar's buttons (HomeScene lets its touches through there), and the area goes on down below it.
 * The cut lies over two tiles.
 */
export const DECK_LANTERN: WorldThing = {
  id: 'deck-lantern',
  tap: 'swing',
  node: 'lakeDeck',
  area: { x: -1384, y: -665, width: 76, height: 118 },
  parts: [{ id: 'lantern', at: { x: -1374, y: -666 }, r: 20, cut: { x: -1374, y: -689, width: 50, height: 66 } }],
};

/** A point on the two tiles of the painting orchard (their own pixels, as measured) as a world point. */
const orchard = (row: 1 | 2, x: number, y: number): Pt => ({ x: -2752 + x, y: 768 * row + y });

const oval = (x: number, y: number, rx: number, ry: number): Pt[] =>
  Array.from({ length: 16 }, (_, i) => ({ x: x + rx * Math.cos((i * Math.PI) / 8), y: y + ry * Math.sin((i * Math.PI) / 8) }));

/** The apple by the trunk of the tree above the easel (ow-12). It lies in the sun, so its shadow goes with it. */
export const APPLE_TRUNK: WorldThing = {
  id: 'apple-trunk',
  tap: 'pick',
  leaves: 'grass',
  node: 's46p34',
  area: { x: -2492, y: 1018, width: 76, height: 76 },
  parts: [{ id: 'apple', at: orchard(1, 255, 250), r: 16, mend: { fruit: [oval(0, -1, 15.5, 13.5)], outline: oval(-13, 1, 39, 24), clean: { x: -3, y: 45 } } }],
};

/** The apple above the easel. Its shadow ends at the tree's crown, which stays as it is. */
export const APPLE_EASEL: WorldThing = {
  id: 'apple-easel',
  tap: 'pick',
  leaves: 'grass',
  node: 's46p34',
  area: { x: -2570, y: 1080, width: 76, height: 76 },
  parts: [
    {
      id: 'apple',
      at: orchard(1, 186, 310),
      r: 18,
      mend: {
        fruit: [oval(1.5, -0.5, 17.5, 15.5)],
        outline: outlineOf([-51, 6], [-40, 0], [-24, -5], [-20, -15], [-9, -22], [5, -22], [19, -15], [25, -4], [24, 10], [13, 20], [-2, 22], [-20, 25], [-38, 25], [-52, 21], [-57, 14]),
        clean: { x: -16, y: 43.5 },
      },
    },
  ],
};

/** The apple in the sun between two trees, up from the stop under the apple trees. */
export const APPLE_SUNNY: WorldThing = {
  id: 'apple-sunny',
  tap: 'pick',
  leaves: 'grass',
  node: 'orchardApples',
  area: { x: -2164, y: 2003, width: 76, height: 76 },
  parts: [{ id: 'apple', at: orchard(2, 588, 467), r: 12, mend: { fruit: [oval(0.5, -0.5, 11, 11)], outline: oval(-13, 1, 34, 22), clean: { x: -2, y: 38 } } }],
};

/** The apple in the shade under the tree with the yellow fruit. */
export const APPLE_SHADY: WorldThing = {
  id: 'apple-shady',
  tap: 'pick',
  leaves: 'grass',
  node: 'orchardApples',
  area: { x: -2654, y: 2004, width: 74, height: 76 },
  parts: [{ id: 'apple', at: orchard(2, 98, 470), r: 12, mend: { fruit: [oval(1.7, 0.3, 11.5, 10.5)], outline: oval(0, 0, 17, 16), clean: { x: -34, y: -6 } } }],
};

/** The dark apple in the shade between two trees, further up. */
export const APPLE_DARK: WorldThing = {
  id: 'apple-dark',
  tap: 'pick',
  leaves: 'grass',
  node: 'orchardApples',
  area: { x: -2657, y: 1833, width: 76, height: 76 },
  parts: [
    {
      id: 'apple',
      at: orchard(2, 94.5, 296.5),
      r: 14,
      mend: {
        fruit: [outlineOf([-14, 0.5], [-13, -4.5], [-8.5, -9], [-2.5, -12], [4.5, -12.5], [11, -11], [14.5, -7.5], [14.5, -2.5], [12, 3.5], [7.5, 8.5], [2.5, 12], [-2.5, 12.8], [-7.5, 10.8], [-12, 6.5])],
        outline: outlineOf([-17, 0.6], [-15.8, -5.5], [-10.6, -11.2], [-3.1, -14.9], [5.5, -15.3], [13.1, -13.1], [17.2, -8.9], [17.5, -3], [14.9, 4.3], [9.5, 10.7], [3.1, 14.9], [-3.1, 15.7], [-9.2, 13.3], [-14.6, 7.9]),
        clean: { x: -13, y: 28 },
      },
    },
  ],
};

/** Two apples close together at the west side of the orchard: a tap reaches the nearer one. */
export const APPLES_WEST: WorldThing = {
  id: 'apples-west',
  tap: 'pick',
  leaves: 'grass',
  node: 'orchardApples',
  area: { x: -2597, y: 2128, width: 105, height: 107 },
  parts: [
    {
      id: 'apple-1',
      at: orchard(2, 177, 568),
      r: 13,
      // At the end of a patch of sun, with a shadow of its own in it.
      mend: {
        fruit: [oval(1, -0.4, 12.3, 11.8)],
        outline: outlineOf([-41, 12], [-34, 2], [-24, -5], [-16, -9], [-12, -15], [0, -17], [12, -15], [17, -5], [17, 8], [8, 17], [-8, 18], [-26, 19]),
        clean: { x: 46, y: 15 },
      },
    },
    { id: 'apple-2', at: orchard(2, 132, 615), r: 13, mend: { fruit: [oval(1.5, 0, 12.5, 11)], outline: oval(0, 0, 18, 17), clean: { x: 36, y: 8 } } },
  ],
};

/** The apple just above the clay basket: its area ends where the basket's begins. */
export const APPLE_BASKET: WorldThing = {
  id: 'apple-basket',
  tap: 'pick',
  leaves: 'grass',
  node: 'orchardApples',
  area: { x: -2448, y: 2142, width: 80, height: 72 },
  parts: [{ id: 'apple', at: orchard(2, 302, 617), r: 12, mend: { fruit: [oval(2.1, 1.2, 11.4, 11)], outline: oval(0, 0, 17, 16), clean: { x: 0, y: -34 } } }],
};

/** The clay basket with two green fruits. They come out and its dark inside is left. */
export const CLAY_BASKET: WorldThing = {
  id: 'clay-basket',
  tap: 'pick',
  leaves: 'basket',
  node: 'orchardApples',
  area: { x: -2440, y: 2215, width: 80, height: 72 },
  parts: [
    {
      id: 'fruit',
      at: orchard(2, 309, 665),
      r: 16,
      mend: {
        fruit: [
          outlineOf([-4, -8.5], [-1, -6.5], [2.5, -4], [2, 0], [0, 4], [-3, 7.5], [-8, 9], [-11, 6], [-11.5, 1], [-10, -3], [-7, -7]),
          outlineOf([7, -4], [10, -3], [12, 1], [11.5, 5], [9, 8], [4, 8.5], [0, 7.5], [1, 3], [3, -1]),
        ],
        outline: outlineOf([-2, -11], [-6, -9.5], [-11, -3], [-13, 4], [-12, 8], [-9, 10], [-5, 9], [-1, 8.3], [4, 8.8], [10, 8.4], [13.5, 5], [13.5, -3], [10, -8], [6, -11]),
        clean: { x: 17.5, y: -3.5, width: 7, height: 11 },
      },
    },
  ],
};

/** The wooden basket with a yellow and a red fruit. */
export const WOODEN_BASKET: WorldThing = {
  id: 'wooden-basket',
  tap: 'pick',
  leaves: 'basket',
  node: 'orchardApples',
  area: { x: -2264, y: 2184, width: 80, height: 80 },
  parts: [
    {
      id: 'fruit',
      at: orchard(2, 485, 644),
      r: 18,
      mend: {
        fruit: [
          outlineOf([-12, -3], [-10.5, -7], [-7, -10], [-2, -11.7], [2, -12], [1.5, -9], [0, -5], [-0.5, -0.5], [-5, -1], [-9, 0.7], [-11.5, 0]),
          oval(7.3, 1.4, 5.9, 8.6),
        ],
        outline: outlineOf([3, -12], [-2, -12], [-7, -11], [-11, -8], [-13, -3], [-12, 1.5], [-6, 4.5], [-1, 7], [4, 9.7], [6, 10.3], [10, 9], [15, 5.5], [19.5, 1.5], [21, -3], [20.5, -7.5], [18, -11], [13, -12]),
        clean: { x: 18, y: -4, width: 4, height: 12 },
      },
    },
  ],
};

/** The basket of pears at the lower edge of the open land. The two fruits on top come out. */
export const PEAR_BASKET: WorldThing = {
  id: 'pear-basket',
  tap: 'pick',
  leaves: 'basket',
  node: 'orchardApples',
  area: { x: -2425, y: 2278, width: 80, height: 52 },
  parts: [
    {
      id: 'fruit',
      at: orchard(2, 328, 749),
      r: 17,
      mend: {
        fruit: [
          outlineOf([-18, 1], [-16, -4], [-12, -7], [-7, -9], [-2, -8.5], [-1, -6], [-4, -1], [-8, 4], [-10, 7.5], [-15, 6]),
          outlineOf([4, -11], [9, -8], [13, -3], [18, 3], [20, 8], [19, 13], [14, 17], [7, 17.5], [1, 15], [-2, 10], [-4.5, 5], [-2, 0], [0, -6]),
        ],
        outline: outlineOf([-20, 1], [-18, -5], [-13, -9], [-7, -11], [-1, -10.5], [4, -13], [10, -10], [15, -4], [20, 2], [22, 8], [21, 14], [15, 18], [6, 18.5], [-1, 16], [-4, 10], [-10, 9.5], [-16, 8]),
        clean: { x: 19.5, y: -4, width: 7, height: 12 },
      },
    },
  ],
};

/**
 * The water mill's wheel (ow-12, src/scenes/lantern/millWheel.ts). It lies over the join of two tiles. The touch area
 * is the wheel with its rim: only mill and river, so a tap on the bridge or the bank still walks the guide.
 */
export const MILL_WHEEL: WorldThing = {
  id: 'mill-wheel',
  tap: 'turn',
  node: 's43p4',
  area: { x: -1725, y: 794, width: 130, height: 144 },
  parts: [{ id: 'wheel', at: { x: -1725.5, y: 792.5 }, r: 60, cut: { x: -1725.5, y: 792.5, width: 114, height: 142 } }],
};

/** Every interactive thing on the home map. */
export const WORLD_THINGS: readonly WorldThing[] = [
  GARDEN,
  FIRS_WEST,
  FIRS_SOUTH,
  FIRS_EAST,
  FIRS_NORTH,
  FIRS_NW,
  HAYSTACKS,
  WELL,
  PORCH_LANTERNS,
  HANUKKAH_CHIMNEY,
  ICE_POND,
  ...DOORS,
  SLED,
  CHIME_BRIDGE,
  ACORN_XYLOPHONE,
  DIAL_BELL,
  SCHOOL_BELL,
  POND_DUCKS,
  FROZEN_LAKE,
  DECK_LANTERN,
  APPLE_TRUNK,
  APPLE_EASEL,
  APPLE_SUNNY,
  APPLE_SHADY,
  APPLE_DARK,
  APPLES_WEST,
  APPLE_BASKET,
  CLAY_BASKET,
  WOODEN_BASKET,
  PEAR_BASKET,
  MILL_WHEEL,
  LIGHTHOUSE,
  SEWING_BARN,
  ...COAST_THINGS,
  ...ISLAND_THINGS,
];

/** How long a picked part takes to grow back (ms). */
export const REGROW_MS = 6000;

/** How far from a tap (painting px) a part can still be reached: a finger is wider than a radish. */
export const PICK_REACH = 40;

/**
 * The part a tap at `p` reaches: the nearest one not already busy (picked, or still
 * moving), if it is within reach of the tap (a part growing back is skipped, so
 * tapping on picks its neighbours). Undefined for a tap on bare ground. A thing with an outline, and a house
 * that is knocked on, answers wherever it is touched, with the part nearest the tap.
 */
export function pickAt(thing: WorldThing, p: Pt, picked: ReadonlySet<string>, offset?: Pt): ThingPart | undefined {
  const px = offset ? p.x - offset.x : p.x;
  const py = offset ? p.y - offset.y : p.y;
  let best: ThingPart | undefined;
  let bestFar = Infinity;
  for (const part of thing.parts) {
    if (picked.has(part.id)) continue;
    const far = Math.hypot(part.at.x - px, part.at.y - py) - part.r;
    if (far < bestFar) {
      best = part;
      bestFar = far;
    }
  }
  return bestFar <= PICK_REACH || thing.tap === 'knock' || thing.outline ? best : undefined;
}

/**
 * How a thing stands on the map once the baked layout or Dev Mode has placed it (moved, turned, sized):
 * `place` takes a point of the thing as drawn to the map, `unplace` takes a point of the map back.
 */
export interface ThingPlacing {
  place(p: Pt): Pt;
  unplace(p: Pt): Pt;
  pose: { readonly scale: number; readonly ground?: number };
}

/** Whether a point of the map is in a placed thing's touch area: its box as drawn, moved, turned and sized with the thing. */
export function inPlacedArea(thing: WorldThing, p: Pt, placing?: ThingPlacing): boolean {
  const at = placing ? placing.unplace(p) : p;
  return Math.abs(at.x - thing.area.x) <= thing.area.width / 2 && Math.abs(at.y - thing.area.y) <= thing.area.height / 2;
}

/**
 * The part a tap at `p` (on the map) reaches on a placed thing: `pickAt`, read in the thing as drawn.
 *
 * A thing turned on the ground is drawn turned and squashed, and so are its flat parts (a plank of the
 * footbridge), so for them the tap is read in the thing as drawn, where they are the shape they always
 * were. A part that `hangs` keeps its shape and hangs from where the turn put it, so it is measured on
 * the map from there: read as drawn, a tap on the lower end of an icicle landed on the next icicle along.
 */
export function pickPlaced(thing: WorldThing, p: Pt, picked: ReadonlySet<string>, placing?: ThingPlacing): ThingPart | undefined {
  if (!placing) return pickAt(thing, p, picked);
  const drawn = placing.unplace(p);
  if (!placing.pose.ground) return pickAt(thing, drawn, picked);
  let best: ThingPart | undefined;
  let bestFar = Infinity;
  for (const part of thing.parts) {
    if (picked.has(part.id)) continue;
    let far: number;
    if (part.hangs) {
      const at = placing.place(part.at);
      far = Math.hypot(at.x - p.x, at.y - p.y) / placing.pose.scale - part.r;
    } else {
      far = Math.hypot(part.at.x - drawn.x, part.at.y - drawn.y) - part.r;
    }
    if (far < bestFar) {
      best = part;
      bestFar = far;
    }
  }
  return bestFar <= PICK_REACH ? best : undefined;
}
