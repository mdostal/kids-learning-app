/**
 * The tandem sled cocoa delivery's data (PANT-2641, plan
 * `docs/plan/hearts-stars-shop-tandem-sled.md` §4): the cocoa kettle beside
 * Sled Hill, who rides the sled and who gets the cocoa, the snowdrift and bell
 * toys along the trails, and which finger owns walking when two children play.
 *
 * Pure data and logic (no Phaser), so unit tests check placement and picks.
 * Places are painting pixels of the home map (`toScreen` converts them).
 */

import type { Tone } from '../sound';
import { bakedSpot } from './bakedProps';
import { FIRST_FRIEND_ID } from './cast';
import { friendsAtHome, type FriendId } from './friends';
import type { TrailNode } from './homeMap';
import type { Pt } from './places';
import { snowfallAt } from './worldSnow';

/** A tappable cocoa thing on the home map. */
export interface CocoaSpot {
  readonly id: string;
  /** The trail junction the thing is seen from. */
  readonly node: TrailNode;
  /** Middle of the thing (its ground point is the bottom of its touch area). */
  readonly at: Pt;
  /** Touch area size, centred on `at` (painting px). */
  readonly size: number;
}

/** The steaming kettle on a stump beside the sled at Sled Hill: tap it to start a delivery. */
export const COCOA_KETTLE: CocoaSpot = bakedSpot<CocoaSpot>('cocoa-kettle', { id: 'kettle', node: 'sledHill', at: { x: 286, y: 605 }, size: 84 });

/** A snowdrift pops into a puff and grows back; a bell rings one note. */
export type SledToyKind = 'drift' | 'bell';

export interface SledToy extends CocoaSpot {
  readonly kind: SledToyKind;
}

/** A toy's touch area (painting px): 84 × `HOME_MAP.scale` ≈ 104 screen px, over the 96 px the plan asks for. */
export const TOY_SIZE = 84;

/**
 * Six snowdrifts and four bells beside the trails round Sled Hill and the
 * delivery routes west and south, clear of the trails themselves, signs,
 * houses, game signs, critters, friends and the other world things. They work
 * any time, not only during a delivery.
 */
export const SLED_TOYS: readonly SledToy[] = ([] as SledToy[]).concat([
  { id: 'drift-gate', kind: 'drift', node: 'westGate', at: { x: -28, y: 473 }, size: TOY_SIZE },
  { id: 'drift-cove', kind: 'drift', node: 'plazaSW', at: { x: 320, y: 717 }, size: TOY_SIZE },
  { id: 'drift-plaza', kind: 'drift', node: 'plazaS', at: { x: 639, y: 681 }, size: TOY_SIZE },
  { id: 'drift-doodle', kind: 'drift', node: 'writing', at: { x: -268, y: 449 }, size: TOY_SIZE },
  { id: 'drift-letters', kind: 'drift', node: 'southWestBend', at: { x: 25, y: 833 }, size: TOY_SIZE },
  { id: 'drift-bend', kind: 'drift', node: 'southWestBend', at: { x: 393, y: 914 }, size: TOY_SIZE },
  { id: 'bell-gate', kind: 'bell', node: 'westGate', at: { x: -90, y: 614 }, size: TOY_SIZE },
  { id: 'bell-wick', kind: 'bell', node: 'southWestBend', at: { x: 405, y: 829 }, size: TOY_SIZE },
  { id: 'bell-doodle', kind: 'bell', node: 'writing', at: { x: -302, y: 585 }, size: TOY_SIZE },
  { id: 'bell-cove', kind: 'bell', node: 'southWestBend', at: { x: 297, y: 1015 }, size: TOY_SIZE },
]).map((toy) => bakedSpot(`sled-${toy.id}`, toy));

/** The four bells play C, D, E and G (major pentatonic), so any order sounds like a tune. */
export const BELL_NOTES: readonly number[] = [1047, 1175, 1319, 1568];

/**
 * The note a bell rings, in the voice of the chime the child picked in the
 * Cozy Shop (`equip.chime`): bells ring long and bright, wood knocks short and
 * warm, and with none picked it is a soft plain bell.
 */
export function bellTone(toy: SledToy, chime?: string): Tone[] {
  const i = SLED_TOYS.filter((t) => t.kind === 'bell').indexOf(toy);
  const freq = BELL_NOTES[Math.max(0, i) % BELL_NOTES.length]!;
  if (chime === 'chime-wood') return [{ freq: freq / 2, ms: 120, wave: 'triangle', vol: 0.7 }];
  if (chime === 'chime-bells') return [{ freq, ms: 260, vol: 0.6 }, { freq: freq * 2, ms: 140, vol: 0.25 }];
  return [{ freq, ms: 200, vol: 0.55 }];
}

/** The sled arrives when it is this close to the friend's ground point (painting px). */
export const ARRIVE_REACH = 90;

/** A friend counts as out in the snow (and cold enough for cocoa) from this much snowfall. */
export const SNOWY = 0.25;

/** The friend who gets the cocoa when nobody else can (home at 465,745 on the snowy trail). */
export const FALLBACK_FRIEND: FriendId = 'wick';

/** Who rides the sled holding the mug: the travel buddy, or Nubbin when there is none. */
export function pickRider(buddy: FriendId | undefined): FriendId {
  return buddy ?? (FIRST_FRIEND_ID as FriendId);
}

/** A small stable number for a day ("YYYY-MM-DD"), so the same day picks the same friend. */
export function dayHash(day: string): number {
  let h = 0;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
  return h;
}

/** Home friends standing in the snow, in `FRIEND_SPOTS` order. */
export function snowyFriends(): FriendId[] {
  return friendsAtHome()
    .filter((f) => snowfallAt(f.at) >= SNOWY)
    .map((f) => f.id);
}

/**
 * Friends who could get the cocoa, best first: home friends in the snow,
 * minus the rider, met friends before the rest, each group rotated by the day
 * so today gives the same friend and tomorrow a new one.
 */
export function deliveryTargets(met: readonly string[], rider: string, day: string): FriendId[] {
  const pool = snowyFriends().filter((id) => id !== rider);
  const turn = dayHash(day);
  const rotate = (ids: FriendId[]): FriendId[] => (ids.length ? ids.map((_, i) => ids[(i + turn) % ids.length]!) : ids);
  return [...rotate(pool.filter((id) => met.includes(id))), ...rotate(pool.filter((id) => !met.includes(id)))];
}

/** Today's friend for a delivery: the first target, or Wick (or Nubbin when Wick rides). */
export function pickDeliveryFriend(met: readonly string[], rider: string, day: string): FriendId {
  const [first] = deliveryTargets(met, rider, day);
  if (first) return first;
  return rider === FALLBACK_FRIEND ? (FIRST_FRIEND_ID as FriendId) : FALLBACK_FRIEND;
}

/**
 * Which finger owns walking (sibling co-play): the first pointer down walks
 * until it lifts; while it is down, other pointers can only tap toys and
 * friends. With no owner, any tap walks as usual.
 */
export class WalkOwner {
  private owner: number | null = null;

  /** A pointer went down: true when it may walk the guide (it owns walking now). */
  down(pointerId: number): boolean {
    if (this.owner === null) this.owner = pointerId;
    return this.owner === pointerId;
  }

  /** A pointer lifted (or was cancelled): its ownership ends. */
  up(pointerId: number): void {
    if (this.owner === pointerId) this.owner = null;
  }

  /** Whether this pointer may walk the guide now. */
  mayWalk(pointerId: number): boolean {
    return this.owner === null || this.owner === pointerId;
  }

  get current(): number | null {
    return this.owner;
  }
}
