/**
 * Who and what stands where on the home map, after the bake: every item on the ground (signposts,
 * game signs, the tappable world things, toys, treasures, sled toys, secret-trail spots) and every
 * character standing about (the friends, the peek-a-boo critters, the ambient wildlife), each with
 * the room it takes up (painting px).
 *
 * The founder (2026-12-20): "only the birds characters should be on top of things, and the rest
 * should be spread out." Birds may perch on an item; every other character keeps clear of every
 * item and of the other characters, and no trail point is set down on an item (the guide would stop
 * on top of it). `crowding` lists what breaks that; tests/unit/mapCrowd.test.ts keeps it empty.
 *
 * Pure data (no Phaser). Multi-part musical props (the chime footbridge, the xylophone, the sun bell)
 * are placed with their baked pose (devMapBaked.json `props`), the way the scene places them.
 */

import { critterSpots, type Critter } from '../activities/finds/everywhere';
import { WORLDS } from '../worlds';
import { AMBIENT_CREATURES } from './ambientCreatures';
import { COCOA_KETTLE, SLED_TOYS } from './cocoa';
import baked from './devMapBaked.json' with { type: 'json' };
import { placePart, poseOf, toSegment } from './devMapOps';
import type { DevPropEdit } from './devMapEditor';
import { ERRANDS } from './errands';
import { BRIDGE_ANCHOR, DECK } from './footbridge';
import { FRIEND_SPOTS } from './friends';
import { HOME_DOORS, HOME_MAP, HOME_PLAYS, HOME_SPOTS, SPOT_CRITTERS, TRAIL_EDGES, TRAIL_NODES, type Pt } from './homeMap';
import { SLED_GROUND } from './sledRig';
import { MAP_TOYS } from './toyland';
import { SLED, WORLD_THINGS, type WorldThing } from './worldThings';
import { WORLD_TREASURES } from './worldTreasures';

/** Painted critters that are birds: they may perch on a thing. Everyone else stands on open ground. */
export const BIRDS: ReadonlySet<Critter> = new Set<Critter>(['chick', 'owlet']);

export type MapItemKind = 'sign' | 'game' | 'thing' | 'toy' | 'treasure' | 'sled' | 'secret';
export type MapCharacterKind = 'friend' | 'critter' | 'ambient';

export interface MapItem {
  readonly id: string;
  readonly kind: MapItemKind;
  readonly at: Pt;
  /** How far round its middle it takes up the ground (painting px). */
  readonly r: number;
  /** Made to be walked over (the footbridge's planks, the plaza's ice): a trail may cross it. */
  readonly walkOn?: boolean;
}

export interface MapCharacter {
  readonly id: string;
  readonly kind: MapCharacterKind;
  readonly at: Pt;
  readonly r: number;
  readonly bird: boolean;
}

/** World things a trail crosses on purpose: the guide walks over the footbridge and skates the ice. */
export const WALK_ON: ReadonlySet<string> = new Set(['chime-bridge', 'ice-pond']);

/** Room a character takes up (painting px): a plush friend, a critter on the map. */
export const FRIEND_R = 34;
export const CRITTER_R = 28;
/** Two characters stand at least this far apart (painting px), and two friends further. */
export const CHARACTER_GAP = 110;
export const FRIEND_GAP = 220;

const PROPS: Readonly<Record<string, DevPropEdit>> = (baked as { props?: Record<string, DevPropEdit> }).props ?? {};

/** The musical props the scene builds from parts and poses as one group, and the point of each its pose puts in place. */
const GROUP_CENTRES: Readonly<Record<string, (t: WorldThing) => Pt>> = {
  'chime-bridge': () => BRIDGE_ANCHOR,
  'acorn-xylophone': (t) => mean(t.parts.map((p) => p.at)),
  'dial-bell': (t) => t.parts[0]!.at,
};

/** The visual middle a group turns about, where it is not the point above (the footbridge: the middle of its deck). */
const GROUP_PIVOTS: Readonly<Record<string, Pt>> = { 'chime-bridge': DECK.centre };

function mean(pts: readonly Pt[]): Pt {
  return {
    x: Math.round(pts.reduce((t, p) => t + p.x, 0) / Math.max(1, pts.length)),
    y: Math.round(pts.reduce((t, p) => t + p.y, 0) / Math.max(1, pts.length)),
  };
}

/** Where a world thing's part stands now: posed with its group, or moved with the thing, as the scene does. */
export function placedPart(thing: WorldThing, at: Pt): Pt {
  const centre = GROUP_CENTRES[thing.id];
  if (centre) {
    const edit = PROPS[thing.id];
    return edit ? placePart(at, centre(thing), poseOf(edit), GROUP_PIVOTS[thing.id]) : at;
  }
  const moved = PROPS[`thing-${thing.id}`];
  return moved ? { x: at.x + moved.x - thing.area.x, y: at.y + moved.y - thing.area.y } : at;
}

/** Every item standing on the home map's ground, where the baked layout puts it. */
export function mapItems(): MapItem[] {
  const s = HOME_MAP.scale;
  const items: MapItem[] = [];
  for (const spot of HOME_SPOTS) items.push({ id: `sign-${spot.id}`, kind: 'sign', at: spot.sign, r: 44 });
  for (const play of HOME_PLAYS) for (const g of play.games) items.push({ id: `game-${g.activityId}`, kind: 'game', at: g.at, r: 42 });
  for (const g of HOME_DOORS) items.push({ id: `game-${g.activityId}`, kind: 'game', at: g.at, r: 42 });
  for (const thing of WORLD_THINGS) {
    for (const part of thing.parts) {
      // The sled is a picture far bigger than the ground it stands on: its runners' footprint counts, not its tap reach.
      if (thing.id === SLED.id) {
        items.push({ id: `${thing.id}/${part.id}`, kind: 'thing', at: placedPart(thing, { x: part.at.x + SLED_GROUND.dx, y: part.at.y + SLED_GROUND.dy }), r: Math.round(SLED_GROUND.r) });
        continue;
      }
      items.push({ id: `${thing.id}/${part.id}`, kind: 'thing', at: placedPart(thing, part.at), r: Math.max(14, part.r), ...(WALK_ON.has(thing.id) ? { walkOn: true } : {}) });
    }
  }
  for (const toy of MAP_TOYS) items.push({ id: `toy-${toy.id}`, kind: 'toy', at: toy.hit, r: Math.round(Math.min(toy.touch.width, toy.touch.height) / s / 2) });
  for (const t of WORLD_TREASURES) items.push({ id: t.id, kind: 'treasure', at: t.at, r: 26 });
  items.push({ id: 'cocoa-kettle', kind: 'sled', at: COCOA_KETTLE.at, r: 36 });
  for (const toy of SLED_TOYS) items.push({ id: `sled-${toy.id}`, kind: 'sled', at: toy.at, r: 30 });
  // Fireflies fly about and the hedgehog is a character (`mapCharacters`): neither lies on the ground.
  for (const errand of ERRANDS) {
    for (const spot of errand.spots) if (spot.kind !== 'firefly' && spot.kind !== 'hedgehog') items.push({ id: `secret-${errand.id}/${spot.id}`, kind: 'secret', at: spot.at, r: 30 });
  }
  return items;
}

/** Every character standing about on the home map (the guide and its buddy walk the trails, so are not here). */
export function mapCharacters(): MapCharacter[] {
  const art = new Map(critterSpots(WORLDS).map((c) => [c.id, c.art]));
  const out: MapCharacter[] = [];
  for (const f of FRIEND_SPOTS) if (f.where === 'home') out.push({ id: `friend-${f.id}`, kind: 'friend', at: f.at, r: FRIEND_R, bird: false });
  for (const sc of SPOT_CRITTERS) {
    const a = art.get(sc.id);
    out.push({ id: sc.id, kind: 'critter', at: sc.at, r: CRITTER_R, bird: a !== undefined && BIRDS.has(a) });
  }
  const byPlace = critterSpots(WORLDS);
  for (const play of HOME_PLAYS) {
    const own = byPlace.filter((c) => c.worldId === play.placeId);
    play.critters.forEach((at, i) => {
      const c = own[i];
      if (c) out.push({ id: c.id, kind: 'critter', at, r: CRITTER_R, bird: BIRDS.has(c.art) });
    });
  }
  for (const errand of ERRANDS) for (const spot of errand.spots) if (spot.kind === 'hedgehog') out.push({ id: `secret-${errand.id}/${spot.id}`, kind: 'critter', at: spot.at, r: CRITTER_R, bird: false });
  for (const c of AMBIENT_CREATURES) out.push({ id: `ambient-${c.id}`, kind: 'ambient', at: c.at, r: Math.round(c.size / HOME_MAP.scale / 2), bird: BIRDS.has(c.art) });
  return out;
}

export interface Crowding {
  readonly what: 'on-item' | 'too-close' | 'on-trail' | 'trail-on-item' | 'trail-through-item';
  readonly a: string;
  readonly b: string;
  readonly d: number;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** How much clear ground a character other than a bird keeps beside a trail, past its own footprint (painting px). */
export const TRAIL_CLEAR = 14;
/** A trail passes no nearer an item's middle than this share of its footprint. */
export const TRAIL_THROUGH = 0.6;

/**
 * Everything that breaks the spacing rules:
 * - `on-item`: a character other than a bird standing on an item (closer than the two footprints);
 * - `too-close`: two characters closer than `CHARACTER_GAP` (two friends, `FRIEND_GAP`);
 * - `on-trail`: a character other than a bird standing on a trail, where the guide walks through it;
 * - `trail-on-item`: a trail junction or walk point set down on an item, where the guide would stop on it;
 * - `trail-through-item`: a trail running across the middle of an item.
 * Items made to be walked over (`WALK_ON`) are crossed freely. Edges are pairs of `trail` ids.
 */
export function crowding(
  items: readonly MapItem[] = mapItems(),
  characters: readonly MapCharacter[] = mapCharacters(),
  trail: Readonly<Record<string, Pt>> = TRAIL_NODES,
  edges: readonly (readonly [string, string])[] = TRAIL_EDGES,
): Crowding[] {
  const out: Crowding[] = [];
  const segs = edges.flatMap(([a, b]) => (trail[a] && trail[b] ? [{ id: `${a}-${b}`, a: trail[a]!, b: trail[b]! }] : []));
  for (const c of characters) {
    if (c.bird) continue;
    for (const item of items) {
      const d = dist(c.at, item.at);
      if (d < c.r + item.r) out.push({ what: 'on-item', a: c.id, b: item.id, d: Math.round(d) });
    }
    for (const seg of segs) {
      const d = toSegment(c.at, seg.a, seg.b).d;
      if (d < c.r + TRAIL_CLEAR) out.push({ what: 'on-trail', a: c.id, b: seg.id, d: Math.round(d) });
    }
  }
  for (let i = 0; i < characters.length; i++) {
    for (let j = i + 1; j < characters.length; j++) {
      const a = characters[i]!;
      const b = characters[j]!;
      const gap = a.kind === 'friend' && b.kind === 'friend' ? FRIEND_GAP : CHARACTER_GAP;
      const d = dist(a.at, b.at);
      if (d < gap) out.push({ what: 'too-close', a: a.id, b: b.id, d: Math.round(d) });
    }
  }
  for (const item of items) {
    if (item.walkOn) continue;
    for (const [id, p] of Object.entries(trail)) {
      const d = dist(p, item.at);
      if (d < item.r) out.push({ what: 'trail-on-item', a: id, b: item.id, d: Math.round(d) });
    }
    for (const seg of segs) {
      const d = toSegment(item.at, seg.a, seg.b).d;
      if (d < item.r * TRAIL_THROUGH) out.push({ what: 'trail-through-item', a: seg.id, b: item.id, d: Math.round(d) });
    }
  }
  return out;
}
