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
  writing: { x: -490, y: 465 },
  westMeadow: { x: -860, y: 390 },
  calm: { x: -1120, y: 355 },

  // East town (1, 0): Shell Shore coast & full east beach.
  shore: { x: 1470, y: 655 },
  coastGate: { x: 1695, y: 735 },
  beachPath: { x: 1880, y: 705 },
  coast: { x: 2040, y: 690 },
  // Behind the middle of Shell Shore's spread-out row of 5 games, so the guide hides none.
  sands: { x: 2235, y: 585 },

  // South-west & South town (-1, 1) & (0, 1): Letter Garden, Counting Cove & Maker Barn yard.
  southWestBend: { x: 240, y: 865 },
  // The Winding Lantern-Post Shortcut (PANT-2652): hidden until a child lights its posts (`HIDDEN_EDGES`).
  postsLow: { x: 195, y: 800 },
  postsHigh: { x: 205, y: 650 },
  letters: { x: -340, y: 970 },
  swMeadow: { x: -820, y: 1085 },
  numbers: { x: 540, y: 1150 },
  maker: { x: 1085, y: 1235 },
  marketMid: { x: 1265, y: 970 },

  // South-east town (1, 1): Market, Farm Garden & Dress-up House.
  meadowTurn: { x: 1660, y: 920 },
  meadowPath: { x: 1770, y: 1090 },
  market: { x: 1440, y: 1040 },
  farm: { x: 2030, y: 1170 },
  // The lower cottage on the farm tile: the Dress-up House (PANT-2141).
  house: { x: 2395, y: 1345 },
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
  ['neCoast', 'sands'],
  // West Sled Hill & West Town (-1, 0).
  ['plazaW', 'sledHill'],
  ['plazaSW', 'sledHill'],
  ['sledHill', 'westGate'],
  ['westGate', 'writing'],
  ['writing', 'westMeadow'],
  ['westMeadow', 'calm'],
  // East Shell Shore Coast (1, 0).
  ['plazaSE', 'shoreBend'],
  ['shoreBend', 'shore'],
  ['shore', 'coastGate'],
  ['coastGate', 'beachPath'],
  ['beachPath', 'coast'],
  ['coast', 'sands'],
  // South-east Meadow, Market, Farm & Dress-up House (1, 1).
  ['coastGate', 'meadowTurn'],
  ['meadowTurn', 'meadowPath'],
  ['meadowPath', 'farm'],
  ['farm', 'house'],
  ['meadowPath', 'market'],
  ['market', 'marketMid'],
  // South & South-west Yards ((0, 1) and (-1, 1)).
  ['shoreBend', 'marketMid'],
  ['marketMid', 'maker'],
  ['plazaS', 'numbers'],
  ['numbers', 'maker'],
  ['plazaSW', 'southWestBend'],
  ['southWestBend', 'numbers'],
  ['southWestBend', 'letters'],
  ['letters', 'swMeadow'],
  ['swMeadow', 'writing'],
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
  { id: 'christmas', placeId: 'christmas', word: 'Christmas', sign: { x: 664, y: 444 }, door: { x: 460, y: 410 } },
  { id: 'hanukkah', placeId: 'hanukkah', word: 'Hanukkah', sign: { x: 945, y: 380 }, door: { x: 746, y: 284 } },
  { id: 'kwanzaa', placeId: 'kwanzaa', word: 'Kwanzaa', sign: { x: 1130, y: 622 }, door: { x: 1076, y: 452 } },
  // Outer-ring towns across the 3x3 world (order preserved for stable skill-label reporting).
  { id: 'letters', placeId: 'letters', word: 'Letters', sign: { x: -540, y: 960 } },
  { id: 'writing', placeId: 'writing', word: 'Writing', sign: { x: -520, y: 340 } },
  { id: 'numbers', placeId: 'numbers', word: 'Counting', sign: { x: 675, y: 1365 } },
  { id: 'woods', placeId: 'woods', word: 'Woods', sign: { x: 600, y: -520 } },
  { id: 'shore', placeId: 'shore', word: 'Shore', sign: { x: 1855, y: 620 } },
  { id: 'maker', placeId: 'maker', word: 'Making', sign: { x: 1245, y: 1185 } },
  { id: 'calm', placeId: 'calm', word: 'Clouds', sign: { x: -1130, y: 235 } },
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
  /** The junction the guide walks to on the way to any of the games. */
  node: TrailNode;
  games: readonly { activityId: string; at: Pt; stand: Pt }[];
  critters: readonly Pt[];
}

/** A game's sign on the map (screen px): the disc, its square touch area, the star pinned to its corner, and the critter's picture and touch area. */
export const HOME_GAME_SIGN = { size: 100, touch: 112, pin: { dx: 36, dy: -36, scale: 0.3 }, critter: 84, critterTouch: 110 } as const;

export const HOME_PLAYS: readonly HomePlay[] = [
  {
    placeId: 'maker',
    node: 'maker',
    // Organically staggered across the Maker Barn meadow instead of a flat horizontal row.
    games: [
      { activityId: 'build-house', at: { x: 955, y: 1335 }, stand: { x: 955, y: 1270 } },
      { activityId: 'my-room', at: { x: 1150, y: 1420 }, stand: { x: 1150, y: 1355 } },
      { activityId: 'pattern-quilt', at: { x: 1360, y: 1295 }, stand: { x: 1360, y: 1230 } },
    ],
    critters: [{ x: 1480, y: 1355 }],
  },
  {
    placeId: 'shore',
    node: 'sands',
    // Staggered organically along the curved coastline & tide pools.
    games: [
      { activityId: 'shell-sort', at: { x: 2000, y: 470 }, stand: { x: 2000, y: 415 } },
      { activityId: 'color-hunt', at: { x: 2150, y: 655 }, stand: { x: 2150, y: 600 } },
      { activityId: 'rhyme-basket', at: { x: 2350, y: 505 }, stand: { x: 2350, y: 450 } },
      { activityId: 'tide-pool-count', at: { x: 2655, y: 605 }, stand: { x: 2655, y: 550 } },
      { activityId: 'treasure-map', at: { x: 2495, y: 765 }, stand: { x: 2495, y: 710 } },
    ],
    // By the rocky headland west of the warm beach, and by the tide pool past the easternmost game.
    critters: [{ x: 1965, y: 330 }, { x: 2650, y: 855 }],
  },
];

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
 * of a place's games it is that place's junction (the nearest one may be a
 * bend down the trail, with half the games off screen), otherwise the nearest.
 */
export function restNode(p: Pt, open: OpenEdges = NO_HIDDEN): TrailNode {
  const play = HOME_PLAYS.find((h) => h.games.some((g) => dist(p, g.stand) < 4));
  return play?.node ?? nearestNode(p, open);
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
