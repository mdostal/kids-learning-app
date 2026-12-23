/**
 * The sled rig (PANT-2632, plan §5 in docs/plan/grounded-walk-footprints-occlusion-sled.md): the
 * sled picture's deck, its sizes on the map, the slope tilt and the rider seat points. Pure, so it
 * can be unit tested; src/scenes/lantern/sledProp.ts draws the sled and HomeScene moves it, its
 * near rail and the riders as one rig.
 */
import ART from './sledArt.json' with { type: 'json' };
import { walkToSpot, type OpenEdges, type Pt } from './homeMap';
import { plushSpecFor } from './plushSprites';
import { SLED_RIDE } from './worldThings';

/**
 * The painted sled (public/assets/lantern/props/sled.webp) and where its deck is, measured from the
 * picture by tools/lantern/sled/build.py, in the picture's own px (founder 12-21: the sled cut from
 * the map was "a placeholder" that "looks like trash over the others").
 */
export const SLED_ART = ART;

/** Sled-local px: the picture's px counted from its centre, before any scale. The rig turns and sizes the sled about that centre. */
const local = (p: Pt): Pt => ({ x: p.x - ART.width / 2, y: p.y - ART.height / 2 });

/**
 * The deck in sled-local px. It is a slatted board seen from above and to the side: the backrest at
 * the upper left, the front at the lower right. Its near edge (the crease where the top of the
 * nearest slat meets its side) runs from `nearBack`, under the backrest, to `nearFront`, the front
 * corner. A rider's seat (the bottom of the seated body, the seat cell's foot baseline) lies
 * `seatBelow` px under that edge, and everything of the sled from `railAbove` px over the edge down
 * (the near slat's side, the side board, the near legs and runner) is drawn over the riders: so the
 * rail covers a rider's lower edge by `seatBelow + railAbove` px and the rider reads as sitting in
 * the sled, its bottom on the deck (founder 12-20: ON the deck, not over it).
 */
export const SLED_DECK = {
  nearBack: local(ART.nearEdge.back),
  nearFront: local(ART.nearEdge.front),
  /** A seat sits this far under the near edge (picture px). */
  seatBelow: ART.seat.back.y - ART.nearEdge.back.y,
  /** The near rail starts this far over the near edge (picture px). */
  railAbove: ART.nearEdge.back.y - ART.rail.back.y,
} as const;

/**
 * Where each rider sits along the near edge: 0 at its back end (under the backrest), 1 at the front
 * corner. The hero rides in front, the buddy (or Nubbin in Story 1 beat 5) behind, its back against
 * the backrest; alone, the hero sits in the middle.
 */
export const SLED_SEAT_T = { front: 0.93, back: 0.3, solo: 0.62 } as const;
export type SledSeat = keyof typeof SLED_SEAT_T;

/**
 * How wide the sled is on the map (painting px across the whole picture). Founder 12-21: the sled
 * "bumps up in size a bit too much" when the riders climb on (it jumped from the small painted sled
 * to 2.3 times that, about 216 px). Now it is a real prop that rests on the hill at nearly its ride
 * size, as small as two seated riders still fit on its deck, and gives only a small friendly pop
 * (SLED_RIDE_GROW) when they hop on.
 */
export const SLED_REST_WIDTH = 176;
/** The sled grows by this much while the riders hop on. */
export const SLED_RIDE_GROW = 1.1;
/** The cocoa delivery's tow sled is this wide (painting px): the size it has always had (1.6 times the old painted sled). */
export const SLED_TOW_WIDTH = 150;

/** Painting px per picture px at rest on the hill, on the ride, and in tow. Times HOME_MAP.scale it is the sled image's own scale. */
export const SLED_REST_SCALE = SLED_REST_WIDTH / ART.width;
export const SLED_RIDE_SCALE = SLED_REST_SCALE * SLED_RIDE_GROW;
export const SLED_TOW_SCALE = SLED_TOW_WIDTH / ART.width;

/** The resting sled's box on the map (painting px), for its tap zone and its Dev Mode handle. */
export const SLED_REST_BOX = { width: Math.round(SLED_REST_WIDTH), height: Math.round(ART.height * SLED_REST_SCALE) } as const;

/**
 * Where the near runner meets the snow, as a height in sled-local px: the middle of its ground line.
 * The sled, its rail and its riders sort at this height on the map, so a pine standing in front of
 * the runner covers them and one behind it is covered.
 */
export const SLED_CONTACT_Y = (ART.ground.back.y + ART.ground.front.y) / 2 - ART.height / 2;

/**
 * The sled's footprint on the snow, in sled-local px: the near runner's foot (back, front), then the
 * far runner's (front, back). The far runner's foot is the near one moved across the sled.
 */
export const SLED_FOOTPRINT: readonly Pt[] = [
  local(ART.ground.back),
  local(ART.ground.front),
  local({ x: ART.ground.front.x + ART.across.x, y: ART.ground.front.y + ART.across.y }),
  local({ x: ART.ground.back.x + ART.across.x, y: ART.ground.back.y + ART.across.y }),
];

/**
 * The ground the resting sled takes up, as the map's crowding check counts it (mapCrowd.ts): the
 * biggest circle that fits inside its footprint, as an offset from the sled's centre and a radius
 * (painting px). No trail may pass through it.
 */
export const SLED_GROUND: { readonly dx: number; readonly dy: number; readonly r: number } = (() => {
  const [a, b, c, d] = SLED_FOOTPRINT as [Pt, Pt, Pt, Pt];
  const along = { x: b.x - a.x, y: b.y - a.y };
  const over = { x: d.x - a.x, y: d.y - a.y };
  const area = Math.abs(along.x * over.y - along.y * over.x);
  const longest = Math.max(Math.hypot(along.x, along.y), Math.hypot(over.x, over.y));
  return { dx: ((a.x + c.x) / 2) * SLED_REST_SCALE, dy: ((a.y + c.y) / 2) * SLED_REST_SCALE, r: (area / longest / 2) * SLED_REST_SCALE };
})();

/** The near edge's height (sled-local px, y down) at sled-local x: a straight line through nearBack and nearFront. */
export function nearEdgeY(x: number): number {
  const { nearBack: a, nearFront: b } = SLED_DECK;
  return a.y + ((x - a.x) * (b.y - a.y)) / (b.x - a.x);
}

/** The top of the near rail at sled-local x: everything of the sled below this line is drawn over the riders. */
export function railTopY(x: number): number {
  return nearEdgeY(x) - SLED_DECK.railAbove;
}

/** A seat on the deck in sled-local px (before scale and tilt). */
export function deckSeat(seat: SledSeat): Pt {
  const { nearBack: a, nearFront: b, seatBelow } = SLED_DECK;
  const t = SLED_SEAT_T[seat];
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) + seatBelow };
}

/** The seats in sled-local px (the cocoa delivery's tow sled uses the solo one). */
export const SLED_SEATS: Readonly<Record<SledSeat, Pt>> = {
  front: deckSeat('front'),
  back: deckSeat('back'),
  solo: deckSeat('solo'),
};

/**
 * Where each rider lands when it hops out at the bottom of the run, in painting px from the sled's
 * centre: on the near side of the runners. Jumping forward past the nose would land on the bridge.
 */
export const SLED_HOP_OFF = { hero: { dx: 63, dy: 84 }, rider: { dx: -15, dy: 93 } } as const;

/**
 * Where the riders stand to climb on (painting px from the crest of the run, `SLED_RIDE[0]`, the
 * resting sled's centre): on the trail that passes just behind the sled, the guide by its front and
 * a rider by its back. t-045 (verify 12-20): a tap on the sled from far away walks both of them here
 * along the trails first; the hop onto the deck is then a short one.
 */
export const SLED_BOARD: Readonly<Record<'hero' | 'rider', { dx: number; dy: number }>> = {
  hero: { dx: 62, dy: 18 },
  rider: { dx: -70, dy: -11 },
};

/** Where `who` stands to climb on the sled (painting px); `crest` is where the sled rests now (Dev Mode can move it). */
export function sledBoardSpot(who: keyof typeof SLED_BOARD, crest: Pt = SLED_RIDE[0]!): Pt {
  return { x: crest.x + SLED_BOARD[who].dx, y: crest.y + SLED_BOARD[who].dy };
}

/** The walk (painting px) from `from` to where `who` climbs on the sled: along the trails, then the short step to the spot. */
export function sledBoardWalk(from: Pt, who: keyof typeof SLED_BOARD, open?: OpenEdges, crest?: Pt): Pt[] {
  return walkToSpot(from, sledBoardSpot(who, crest), open);
}

export const MIN_TILT_DEG = 6;
export const MAX_TILT_DEG = 18;

/**
 * The sled's tilt (degrees, clockwise = nose down to the right) on the segment a → b:
 * half the segment's screen angle, clamped to 6°…18°, halved again in calm mode.
 */
export function slopeTiltDeg(a: Pt, b: Pt, calm: boolean): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return 0;
  const seg = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI;
  const tilt = Math.min(MAX_TILT_DEG, Math.max(MIN_TILT_DEG, 0.5 * seg));
  // Downhill to the right tips the nose down (clockwise); a climb or a leftward run tips the other way.
  const sign = Math.sign(dy) * Math.sign(dx || 1);
  return (calm ? tilt / 2 : tilt) * (sign || 1);
}

/** The sled's run as one line: its points, how far along the line each one is, and the whole length (same units as the points). */
export interface SledRun {
  readonly pts: readonly Pt[];
  readonly at: readonly number[];
  readonly length: number;
}

/** Measures a run (two points or more) so the sled can follow it at an even pace however its points are spaced. */
export function sledRun(pts: readonly Pt[]): SledRun {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  return { pts, at, length: at[at.length - 1]! };
}

/** The sled climbs on at this share of the slope's tilt, and tips to all of it over the first SLED_TIP_IN of the run. */
export const SLED_MOUNT_TILT = 0.4;
export const SLED_TIP_IN = 0.12;
/** Over the last SLED_LEVEL_OUT of the run the sled eases level again: it stops flat on the snow by the trail. */
export const SLED_LEVEL_OUT = 0.24;
/** Near a bend the tilt blends from one stretch to the next over this share of the run, so the sled never snaps. */
const SLED_BEND_BLEND = 0.06;

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * Where the sled is and how it tips when it is `u` of the way down the run (0 the crest, 1 the bottom, by
 * distance). `out` is filled and returned: x, y in the run's units, angle in degrees (slopeTiltDeg's sign).
 */
export function sledRunPose(run: SledRun, u: number, calm: boolean, out: { x: number; y: number; angle: number }): { x: number; y: number; angle: number } {
  const { pts, at, length } = run;
  const c = Math.min(1, Math.max(0, u));
  const d = c * length;
  let i = 1;
  while (i < pts.length - 1 && at[i]! < d) i++;
  const a = pts[i - 1]!;
  const b = pts[i]!;
  const span = at[i]! - at[i - 1]!;
  const t = span > 0 ? (d - at[i - 1]!) / span : 1;
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  // The tilt of the stretch the sled is on, blended with the next one's as it nears the bend between them.
  let tilt = slopeTiltDeg(a, b, calm);
  const blend = SLED_BEND_BLEND * length;
  if (i < pts.length - 1 && blend > 0 && at[i]! - d < blend) {
    tilt += (slopeTiltDeg(b, pts[i + 1]!, calm) - tilt) * 0.5 * smooth(1 - (at[i]! - d) / blend);
  } else if (i > 1 && blend > 0 && d - at[i - 1]! < blend) {
    const before = slopeTiltDeg(pts[i - 2]!, a, calm);
    tilt = before + (tilt - before) * (0.5 + 0.5 * smooth((d - at[i - 1]!) / blend));
  }
  const tipIn = SLED_MOUNT_TILT + (1 - SLED_MOUNT_TILT) * smooth(c / SLED_TIP_IN);
  const level = smooth((1 - c) / SLED_LEVEL_OUT);
  out.angle = tilt * tipIn * level;
  return out;
}

/**
 * The pace of the run: time 0…1 in, share of the run's length out. The sled picks up speed over the first
 * quarter, flies down the slope at one speed, and slows over the last third to stop by the trail.
 */
export function sledRunEase(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  const up = 0.25;
  const down = 0.34;
  const top = 1 / (1 - up / 2 - down / 2);
  if (c < up) return (top * c * c) / (2 * up);
  if (c <= 1 - down) return top * (c - up / 2);
  return 1 - (top * (1 - c) * (1 - c)) / (2 * down);
}

/** How long the ride down takes (ms): about 300 painting px a second, the pace of the short 12-21 run the founder liked. */
export const SLED_RUN_MS = 1450;

/** A skin's seat nudge (sled picture px), 0, 0 unless the skin sets one. */
export function seatNudgeFor(skin: string): { dx: number; dy: number } {
  const n = plushSpecFor(skin)?.seatNudge;
  return { dx: n?.dx ?? 0, dy: n?.dy ?? 0 };
}

/**
 * Where a rider sits: the deck seat (plus the skin's nudge, in picture px) on the sled centred at (sledX, sledY),
 * scaled to the screen (`scale` is the sled image's own scale), mirrored when the sled faces left
 * (`facing` -1, its image flipped) and turned with the sled, written into `out` so the per-frame rig
 * update allocates nothing. The rider's foot origin goes here.
 */
export function seatPoint(
  sledX: number,
  sledY: number,
  angleDeg: number,
  seat: SledSeat,
  nudge: { dx: number; dy: number },
  scale: number,
  out: Pt,
  facing: 1 | -1 = 1,
): Pt {
  const a = SLED_SEATS[seat];
  const lx = (a.x + nudge.dx) * scale * facing;
  const ly = (a.y + nudge.dy) * scale;
  const r = (angleDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  out.x = sledX + lx * c - ly * s;
  out.y = sledY + lx * s + ly * c;
  return out;
}
