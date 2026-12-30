/**
 * Friends in the Lantern world: where each friend lives (home map or painted
 * place), their nonverbal greeting sound, and how a travel buddy walks nearby
 * the guide (PANT-2143).
 *
 * Pure data and geometry (no Phaser), so unit tests can check placement,
 * greeting tones, and buddy follow targets directly.
 */

import type { CastSkin } from '../../lantern/rig';
import type { Tone } from '../sound';
import { FIRST_FRIEND_ID, FRIENDS } from './cast';
import type { Pt } from './places';

/** Any non-guide cast member who can be met and walk alongside as a buddy. */
export type FriendId = Exclude<CastSkin, 'lantern'>;

export const FRIEND_IDS: readonly FriendId[] = FRIENDS.map((f) => f.id as FriendId);

export function isFriendId(id: string): id is FriendId {
  return (FRIEND_IDS as readonly string[]).includes(id);
}

export interface HomeFriendSpot {
  readonly id: FriendId;
  readonly where: 'home';
  /** Painting pixels on the home map (converted via `toScreen`). */
  readonly at: Pt;
  readonly facing: 1 | -1;
}

export interface PlaceFriendSpot {
  readonly id: FriendId;
  readonly where: 'place';
  /** PaintedPlace id (e.g. 'dress-up-house'). */
  readonly placeId: string;
  /** Seat id in `PaintedPlace.seats`. */
  readonly seatId: string;
  readonly facing: 1 | -1;
}

export type FriendSpot = HomeFriendSpot | PlaceFriendSpot;

/**
 * Where each friend lives in the world, matching docs/lantern/world-lore.md:
 * - Nubbin (first friend) waits at the east edge of the snowy plaza with generous breathing room.
 * - Wick (bead-eye Lantern Kin in a cranberry scarf) greets kids along the southwest snow trail
 *   toward Sled Hill & Counting Cove, keeping the central plaza uncluttered.
 * - Glim (pine-scarf Lantern Kin) reads and explores by the Letter Garden / Book area.
 * - Pipkin (plum-scarf Lantern Kin) visits the east market / shell shore trail.
 * - Bramble the red fox waits by the trail to the Whispering Pine Forest.
 * - The four core-spot friends (Cloud Puff, Leaf Sprout, Pom-Pom Plum, Coral Pip)
 *   sit on the four seats in the Dress-up House.
 */
export const FRIEND_SPOTS: readonly FriendSpot[] = [
  { id: FIRST_FRIEND_ID as FriendId, where: 'home', at: { x: 900, y: 670 }, facing: -1 },
  { id: 'wick', where: 'home', at: { x: 99, y: 918 }, facing: 1 },
  { id: 'glim', where: 'home', at: { x: -225, y: 905 }, facing: -1 },
  { id: 'pipkin', where: 'home', at: { x: 1420, y: 970 }, facing: -1 },
  { id: 'bramble', where: 'home', at: { x: 276, y: -277 }, facing: 1 },
  { id: 'panda', where: 'home', at: { x: -926, y: 790 }, facing: 1 },
  { id: 'ember', where: 'home', at: { x: 735, y: 1010 }, facing: -1 },
  { id: 'puff', where: 'place', placeId: 'dress-up-house', seatId: 'bench', facing: 1 },
  { id: 'sprout', where: 'place', placeId: 'dress-up-house', seatId: 'chair', facing: 1 },
  { id: 'plum', where: 'place', placeId: 'dress-up-house', seatId: 'window-seat', facing: -1 },
  { id: 'pip', where: 'place', placeId: 'dress-up-house', seatId: 'beside-toy-box', facing: -1 },
];

export function friendsAtHome(): readonly HomeFriendSpot[] {
  return FRIEND_SPOTS.filter((s): s is HomeFriendSpot => s.where === 'home');
}

export function friendsInPlace(placeId: string): readonly PlaceFriendSpot[] {
  return FRIEND_SPOTS.filter((s): s is PlaceFriendSpot => s.where === 'place' && s.placeId === placeId);
}

/**
 * Short nonverbal greeting (giggle/hum) per friend, played via SoundGate.
 * Distinct pitch and contour per character, zero network activity.
 */
export const FRIEND_GREET_TONES: Readonly<Record<FriendId, readonly Tone[]>> = {
  nubbin: [
    { freq: 587, to: 784, ms: 90, wave: 'triangle', vol: 0.7 },
    { freq: 880, ms: 110, wave: 'sine', vol: 0.65 },
  ],
  wick: [
    { freq: 740, to: 988, ms: 75, wave: 'sine', vol: 0.68 },
    { freq: 1175, ms: 95, wave: 'sine', vol: 0.62 },
  ],
  glim: [
    { freq: 622, to: 830, ms: 85, wave: 'triangle', vol: 0.65 },
    { freq: 932, ms: 105, wave: 'sine', vol: 0.6 },
  ],
  pipkin: [
    { freq: 698, to: 880, ms: 80, wave: 'sine', vol: 0.66 },
    { freq: 1047, to: 1175, ms: 100, wave: 'triangle', vol: 0.58 },
  ],
  bramble: [
    { freq: 659, ms: 70, wave: 'triangle', vol: 0.65 },
    { freq: 988, to: 1175, ms: 110, wave: 'sine', vol: 0.6 },
  ],
  panda: [
    { freq: 523, to: 1047, ms: 120, wave: 'sine', vol: 0.66 },
    { freq: 1319, ms: 90, wave: 'triangle', vol: 0.62 },
  ],
  ember: [
    { freq: 440, to: 587, ms: 95, wave: 'triangle', vol: 0.68 },
    { freq: 784, to: 659, ms: 110, wave: 'sine', vol: 0.62 },
  ],
  puff: [
    { freq: 784, to: 1047, ms: 110, wave: 'sine', vol: 0.6 },
    { freq: 1175, ms: 90, wave: 'sine', vol: 0.55 },
  ],
  sprout: [
    { freq: 523, ms: 80, wave: 'triangle', vol: 0.65 },
    { freq: 659, to: 784, ms: 100, wave: 'triangle', vol: 0.6 },
  ],
  plum: [
    { freq: 440, to: 523, ms: 95, wave: 'sine', vol: 0.7 },
    { freq: 659, ms: 95, wave: 'sine', vol: 0.65 },
    { freq: 587, ms: 110, wave: 'sine', vol: 0.55 },
  ],
  pip: [
    { freq: 880, ms: 60, wave: 'sine', vol: 0.6 },
    { freq: 1047, ms: 60, wave: 'sine', vol: 0.6 },
    { freq: 1319, ms: 90, wave: 'sine', vol: 0.55 },
  ],
};

/** How far beside/behind the guide a travel buddy likes to stand (screen px). */
export const BUDDY_OFFSET_X = 76;
export const BUDDY_OFFSET_Y = 14;
/** The buddy starts walking to catch up once the guide moves farther than this from the target. */
export const BUDDY_FOLLOW_THRESHOLD = 42;

export interface BuddyBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Compute where a travel buddy should stand next to the guide, clamped inside
 * the walkable bounds. Returns null when the buddy is already close enough.
 */
export function buddyTarget(
  guide: Pt,
  guideFacing: 1 | -1,
  buddy: Pt,
  bounds: BuddyBounds,
): Pt | null {
  const rawX = guide.x - guideFacing * BUDDY_OFFSET_X;
  const rawY = guide.y + BUDDY_OFFSET_Y;
  const tx = Math.min(bounds.maxX, Math.max(bounds.minX, rawX));
  const ty = Math.min(bounds.maxY, Math.max(bounds.minY, rawY));
  if (Math.hypot(tx - buddy.x, ty - buddy.y) < BUDDY_FOLLOW_THRESHOLD) return null;
  return { x: tx, y: ty };
}

/** Space for two plush walkers, including a little snow between their coats (screen px). */
const STEP_ASIDE = 144;

/** Overlap in the painting matters even when a friend stands a little further up the trail. */
export function nearFriend(p: Pt, other: Pt, margin = 0): boolean {
  return Math.abs(p.x - other.x) < STEP_ASIDE - 8 + margin && Math.abs(p.y - other.y) < 174;
}

/** At rest, step to the nearer clear side. Prefer open ground over a roof or sign. */
export function besideFriends(at: Pt, friends: readonly Pt[], crowd: (p: Pt) => number): Pt {
  const near = friends.find((f) => nearFriend(at, f));
  if (!near) return at;
  const side = at.x < near.x ? -1 : 1;
  const choices = [side, -side].map((dir) => ({ x: near.x + dir * STEP_ASIDE, y: at.y }))
    .filter((p) => !friends.some((f) => nearFriend(p, f)));
  if (!choices.length) return at;
  return choices.reduce((best, p) => crowd(p) < crowd(best) ? p : best);
}
