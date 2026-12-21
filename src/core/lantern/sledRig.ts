/**
 * The sled ride rig (PANT-2632, plan §5 in docs/plan/grounded-walk-footprints-occlusion-sled.md):
 * the deck, slope tilt and the rider seat points. Pure, so it can be unit tested; HomeScene
 * moves the sled, its near rail and the riders as one rig.
 */
import { walkToSpot, type OpenEdges, type Pt } from './homeMap';
import { plushSpecFor } from './plushSprites';
import { SLED_RIDE } from './worldThings';

/**
 * The deck of the painted sled, measured from its art (the 100x76 cut of SLED in worldThings: the
 * backrest at the upper left, the deck running down to the right, the curled runners at the front),
 * in sled-local art px with the cut's centre at 0, 0, before any scale. Founder 12-20: the riders
 * sit ON the deck, not over it.
 *
 * The deck is a slatted board seen from above and to the side. Its near long edge (the edge nearest
 * the viewer, the bottom of the lowest slat) runs from `nearBack` at the backrest to `nearFront` at
 * the front board. A rider's seat (the bottom of the seated body, the seat cell's foot baseline) lies
 * on that edge's line, `seatAbove` px above it; the near slat and the side board under it, from
 * `railAbove` px above the edge down, are drawn over the riders, so the rail covers a rider's lower
 * edge by `railAbove - seatAbove` px and the rider reads as sitting in the sled.
 */
export const SLED_DECK = {
  nearBack: { x: -38, y: -2.5 },
  nearFront: { x: 7, y: 15 },
  /** A seat sits this far above the near edge (art px). */
  seatAbove: 3,
  /** The near rail (near slat and side board) starts this far above the near edge (art px). */
  railAbove: 5.5,
} as const;

/**
 * Where each rider sits along the deck: 0 at the backrest, 1 at the front board. The hero rides in
 * front, the buddy (or Nubbin in Story 1 beat 5) behind; alone, the hero sits in the middle.
 */
export const SLED_SEAT_T = { front: 0.78, back: 0.2, solo: 0.55 } as const;
export type SledSeat = keyof typeof SLED_SEAT_T;

/**
 * The painted sled is a small prop (a seated rider is about 1.5 times its height), so for the ride it
 * grows to this many times its painted size while the riders hop on: big enough that both fit on the
 * deck. The painted one stays covered by a snow patch at the crest.
 */
export const SLED_RIDE_SCALE = 2.3;

/** The near edge's height (art px, y down) at sled-local x: a straight line through nearBack and nearFront. */
export function nearEdgeY(x: number): number {
  const { nearBack: a, nearFront: b } = SLED_DECK;
  return a.y + ((x - a.x) * (b.y - a.y)) / (b.x - a.x);
}

/** The top of the near rail at sled-local x: everything of the sled below this line is drawn over the riders. */
export function railTopY(x: number): number {
  return nearEdgeY(x) - SLED_DECK.railAbove;
}

/** A seat on the deck in sled-local art px (before scale and tilt). */
export function deckSeat(seat: SledSeat): Pt {
  const { nearBack: a, nearFront: b, seatAbove } = SLED_DECK;
  const t = SLED_SEAT_T[seat];
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) - seatAbove };
}

/** The seats in sled-local art px (the cocoa delivery's tow sled uses the back one). */
export const SLED_SEATS: Readonly<Record<SledSeat, Pt>> = {
  front: deckSeat('front'),
  back: deckSeat('back'),
  solo: deckSeat('solo'),
};

/**
 * Where the riders stand to climb on (painting px from the crest of the run, `SLED_RIDE[0]`): on the
 * trail that passes just below the sled, the guide by its front and a rider by its back. t-045
 * (verify 12-20): a tap on the sled from far away walks both of them here along the trails first;
 * the hop onto the deck is then a short one.
 */
export const SLED_BOARD: Readonly<Record<'hero' | 'rider', { dx: number; dy: number }>> = {
  hero: { dx: 62, dy: 45 },
  rider: { dx: -38, dy: 22 },
};

/** Where `who` stands to climb on the sled (painting px). */
export function sledBoardSpot(who: keyof typeof SLED_BOARD): Pt {
  const crest = SLED_RIDE[0]!;
  return { x: crest.x + SLED_BOARD[who].dx, y: crest.y + SLED_BOARD[who].dy };
}

/** The walk (painting px) from `from` to where `who` climbs on the sled: along the trails, then the short step to the spot. */
export function sledBoardWalk(from: Pt, who: keyof typeof SLED_BOARD, open?: OpenEdges): Pt[] {
  return walkToSpot(from, sledBoardSpot(who), open);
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

/** A skin's seat nudge (art px), 0, 0 unless the skin sets one. */
export function seatNudgeFor(skin: string): { dx: number; dy: number } {
  const n = plushSpecFor(skin)?.seatNudge;
  return { dx: n?.dx ?? 0, dy: n?.dy ?? 0 };
}

/**
 * Where a rider sits: the deck seat (plus the skin's nudge) on the sled art centred at (sledX, sledY),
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
