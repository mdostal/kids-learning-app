/**
 * The sled ride rig (PANT-2632, plan §5 in docs/plan/grounded-walk-footprints-occlusion-sled.md):
 * deck anchors, slope tilt and the rider seat points. Pure, so it can be unit tested; HomeScene
 * moves the sled, its front lip and the riders as one rig.
 */
import type { Pt } from './homeMap';
import { plushSpecFor } from './plushSprites';

/** Deck anchors in sled-local art px (the sled image centre is 0, 0), before HOME_MAP.scale. */
export const SLED_SEATS = {
  /** The hero (the walker). */
  front: { x: 10, y: -6 },
  /** The buddy, or Nubbin in Story 1 beat 5. */
  back: { x: -22, y: -9 },
} as const;
export type SledSeat = keyof typeof SLED_SEATS;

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
 * Where a rider sits: the deck anchor (plus the skin's nudge) turned with the sled and scaled to
 * the screen, written into `out` so the per-frame rig update allocates nothing.
 */
export function seatPoint(
  sledX: number,
  sledY: number,
  angleDeg: number,
  seat: SledSeat,
  nudge: { dx: number; dy: number },
  scale: number,
  out: Pt,
): Pt {
  const a = SLED_SEATS[seat];
  const lx = (a.x + nudge.dx) * scale;
  const ly = (a.y + nudge.dy) * scale;
  const r = (angleDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  out.x = sledX + lx * c - ly * s;
  out.y = sledY + lx * s + ly * c;
  return out;
}
