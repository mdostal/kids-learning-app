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
  christmas: { x: 540, y: 455 },
  kwanzaa: { x: 1032, y: 486 },
  woods: { x: 582, y: 322 },
  canyonBend: { x: 985, y: 315 },
  canyon: { x: 1070, y: 232 },
  shoreBend: { x: 1030, y: 606 },
  maker: { x: 1150, y: 585 },
  // The lower cottage on the farm tile: the Dress-up House (PANT-2141).
  house: { x: 2420, y: 1320 },
  shore: { x: 1255, y: 700 },
  coastGate: { x: 1500, y: 758 },
  beachPath: { x: 1800, y: 690 },
  coast: { x: 2010, y: 610 },
  // Behind the middle of Shell Shore's row of games, so the guide stands over the signs and hides none.
  sands: { x: 2210, y: 490 },
  meadowTurn: { x: 1620, y: 930 },
  meadowPath: { x: 1700, y: 1050 },
  farm: { x: 2030, y: 1170 },
  market: { x: 1440, y: 1040 },
  marketMid: { x: 1080, y: 1130 },
  letters: { x: 552, y: 690 },
  numbers: { x: 770, y: 705 },
  writing: { x: 395, y: 565 },
  calm: { x: 205, y: 520 },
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
  ['plazaN', 'hanukkah'],
  ['plazaW', 'christmas'],
  ['plazaNW', 'christmas'],
  ['plazaE', 'kwanzaa'],
  ['plazaNW', 'woods'],
  ['plazaNE', 'canyonBend'],
  ['canyonBend', 'canyon'],
  ['plazaSE', 'shoreBend'],
  ['shoreBend', 'maker'],
  ['shoreBend', 'shore'],
  ['maker', 'shore'],
  ['shore', 'coastGate'],
  ['coastGate', 'beachPath'],
  ['beachPath', 'coast'],
  ['coast', 'sands'],
  ['coastGate', 'meadowTurn'],
  ['meadowTurn', 'meadowPath'],
  ['meadowPath', 'farm'],
  ['farm', 'house'],
  ['meadowPath', 'market'],
  ['market', 'marketMid'],
  ['plazaSW', 'letters'],
  ['plazaS', 'numbers'],
  ['plazaW', 'writing'],
  ['plazaSW', 'writing'],
  ['writing', 'calm'],
];

export interface HomeSpot {
  /** Sign art file (public/assets/lantern/signs/<id>.png) and the node the guide stands on. */
  id: TrailNode;
  /** The place in `places.ts` this sign leads to; none for somewhere still to come. */
  placeId?: string;
  /** A painted room that is not a learning place (the Dress-up House). Opens with the same card. */
  room?: boolean;
  /** The short word shown with the sign's picture on the "go in?" card, after a tap. */
  word: string;
  /** Where the signpost's foot stands. */
  sign: Pt;
}

export const HOME_SPOTS: readonly HomeSpot[] = [
  { id: 'christmas', placeId: 'christmas', word: 'Christmas', sign: { x: 440, y: 535 } },
  { id: 'hanukkah', placeId: 'hanukkah', word: 'Hanukkah', sign: { x: 852, y: 372 } },
  { id: 'kwanzaa', placeId: 'kwanzaa', word: 'Kwanzaa', sign: { x: 1008, y: 566 } },
  { id: 'letters', placeId: 'letters', word: 'Letters', sign: { x: 485, y: 715 } },
  { id: 'writing', placeId: 'writing', word: 'Writing', sign: { x: 330, y: 590 } },
  { id: 'numbers', placeId: 'numbers', word: 'Counting', sign: { x: 845, y: 728 } },
  { id: 'woods', placeId: 'woods', word: 'Woods', sign: { x: 585, y: 272 } },
  { id: 'shore', placeId: 'shore', word: 'Shore', sign: { x: 1318, y: 668 } },
  { id: 'maker', placeId: 'maker', word: 'Making', sign: { x: 1215, y: 560 } },
  { id: 'calm', placeId: 'calm', word: 'Clouds', sign: { x: 255, y: 615 } },
  { id: 'canyon', word: 'Canyon', sign: { x: 1012, y: 262 } },
  { id: 'house', room: true, word: 'House', sign: { x: 2280, y: 1380 } },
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
    games: [
      { activityId: 'build-house', at: { x: 1056, y: 655 }, stand: { x: 1062, y: 605 } },
      { activityId: 'my-room', at: { x: 1150, y: 694 }, stand: { x: 1156, y: 644 } },
      { activityId: 'pattern-quilt', at: { x: 1244, y: 726 }, stand: { x: 1248, y: 676 } },
    ],
    critters: [{ x: 962, y: 656 }],
  },
  {
    placeId: 'shore',
    node: 'sands',
    games: [
      { activityId: 'shell-sort', at: { x: 2040, y: 520 }, stand: { x: 2044, y: 470 } },
      { activityId: 'color-hunt', at: { x: 2134, y: 590 }, stand: { x: 2138, y: 540 } },
      { activityId: 'rhyme-basket', at: { x: 2228, y: 560 }, stand: { x: 2232, y: 510 } },
      { activityId: 'tide-pool-count', at: { x: 2322, y: 590 }, stand: { x: 2326, y: 540 } },
      { activityId: 'treasure-map', at: { x: 2416, y: 560 }, stand: { x: 2420, y: 510 } },
    ],
    // By the rocks where the trail meets the sand, and by the tide pool past the last game.
    critters: [{ x: 1948, y: 455 }, { x: 2508, y: 560 }],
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

/** The painted houses (centre and size in painting pixels). Tapping one is the same as tapping its sign. */
export const HOME_HOUSES: readonly (Pt & { id: TrailNode; width: number; height: number })[] = [
  { id: 'christmas', x: 400, y: 330, width: 250, height: 210 },
  { id: 'hanukkah', x: 750, y: 205, width: 210, height: 170 },
  { id: 'kwanzaa', x: 1145, y: 368, width: 250, height: 210 },
  // The lower cottage on the farm tile (painting pixels of the world, not the tile).
  { id: 'house', x: 2520, y: 1288, width: 200, height: 160 },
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

export function nearestNode(p: Pt): TrailNode {
  let best: TrailNode = HOME_START;
  for (const id of Object.keys(TRAIL_NODES) as TrailNode[]) {
    if (dist(p, TRAIL_NODES[id]) < dist(p, TRAIL_NODES[best])) best = id;
  }
  return best;
}

/**
 * The junction to remember for a guide that has come to rest: standing by one
 * of a place's games it is that place's junction (the nearest one may be a
 * bend down the trail, with half the games off screen), otherwise the nearest.
 */
export function restNode(p: Pt): TrailNode {
  const play = HOME_PLAYS.find((h) => h.games.some((g) => dist(p, g.stand) < 4));
  return play?.node ?? nearestNode(p);
}

function neighbours(node: TrailNode): TrailNode[] {
  return TRAIL_EDGES.flatMap(([a, b]) => (a === node ? [b] : b === node ? [a] : []));
}

/** The shortest way along the trails between two junctions, both ends included. */
export function trailBetween(from: TrailNode, to: TrailNode): TrailNode[] {
  const cost = new Map<TrailNode, number>([[from, 0]]);
  const via = new Map<TrailNode, TrailNode>();
  const open = new Set<TrailNode>([from]);
  while (open.size > 0) {
    let here: TrailNode | undefined;
    for (const n of open) if (here === undefined || cost.get(n)! < cost.get(here)!) here = n;
    if (here === undefined || here === to) break;
    open.delete(here);
    for (const next of neighbours(here)) {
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
export function nearestTrailPoint(p: Pt): Pt {
  let best: Pt = TRAIL_NODES[HOME_START];
  let bestD = dist(p, best);
  for (const [a, b] of TRAIL_EDGES) {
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
export function walkTo(from: Pt, to: TrailNode): Pt[] {
  const path = trailBetween(nearestNode(from), to).map((n) => TRAIL_NODES[n]);
  if (path.length >= 2 && dist(from, path[1]!) <= dist(path[0]!, path[1]!)) path.shift();
  return path;
}
