/**
 * What is painted in each room that a child would take for a way out, and where each one leads (ow-06, "the big
 * door goes outside"). Read off the 25 room paintings by eye: it says what is in the pictures, so it changes only
 * when a room is painted again. The unit tests go over all of it; the browser tests tap a few of the same points.
 *
 * The rule: the thing that looks most like a real door out leads outside, to the map, at the room's own sign.
 * Another room is behind a small arch with a picture of that room in it.
 */
import { spotFor } from '../../src/core/lantern/homeMap';
import type { PaintedPlace, Pt } from '../../src/core/lantern/places';

/** A second painted opening: its middle (design px), and where it leads for a child who is not locked in. */
export interface Opening {
  at: Pt;
  /** 'map', or the zone of the room whose picture stands in it. */
  leads: 'map' | (string & {});
}

export interface RoomDoors {
  /** The middle of the one big door that leads outside. */
  door: Pt;
  others?: readonly Opening[];
}

const p = (x: number, y: number): Pt => ({ x, y });

/** By painted place id (src/core/lantern/places.ts). */
export const ROOM_DOORS: Readonly<Record<string, RoomDoors>> = {
  'big-letters-cabin': { door: p(124, 372), others: [{ at: p(1062, 372), leads: 'little-letters' }] },
  'little-letters-garden-room': { door: p(125, 420), others: [{ at: p(1075, 425), leads: 'main' }] },
  // The little plank door, not the stairs: a door is tried before a hole in the floor. The stairs go down to the porch.
  'loop-lane-attic': { door: p(1085, 490), others: [{ at: p(125, 560), leads: 'paper-porch' }] },
  'paper-porch': { door: p(125, 380) },
  // The one room behind its sign: with no other room to show, the glowing arch leads outside too, as it does today.
  'reading-cabin': { door: p(120, 380), others: [{ at: p(1065, 385), leads: 'map' }] },
  'sprout-patch-shed': { door: p(115, 375), others: [{ at: p(1070, 375), leads: 'block-bridge' }] },
  'block-bridge-playroom': { door: p(110, 380), others: [{ at: p(1072, 380), leads: 'sprout-patch' }] },
  'picture-pond-clearing': { door: p(125, 482), others: [{ at: p(1035, 248), leads: 'word-tree' }] },
  'word-tree-library': { door: p(115, 405) },
  'tide-pools-hut': { door: p(80, 400), others: [{ at: p(1100, 400), leads: 'hop-dock' }] },
  // The plank gate, not the bigger arch that shows only more dock.
  'hop-dock': { door: p(160, 325), others: [{ at: p(1048, 270), leads: 'main' }] },
  // Two equal arches and no door: the shop is painted behind the right one, so the left one is outside.
  'number-pier': { door: p(135, 260), others: [{ at: p(1040, 270), leads: 'shape-shop' }] },
  'shape-shop': { door: p(100, 385) },
  'harvest-yard': { door: p(170, 395) },
  'window-street': { door: p(120, 422) },
  'leafy-trail': { door: p(112, 408), others: [{ at: p(1068, 408), leads: 'firefly-glen' }] },
  // No door: the lit arch is the only opening.
  'firefly-glen': { door: p(180, 440) },
  // No door: the balloon basket takes a child away, the rainbow stays in the sky.
  'cloud-meadow-sky': { door: p(135, 455), others: [{ at: p(1085, 330), leads: 'music-pond' }] },
  'music-pond': { door: p(158, 478) },
  'christmas-living-room': { door: p(115, 380), others: [{ at: p(1068, 380), leads: 'gingerbread-lane' }] },
  'gingerbread-lane': { door: p(1070, 392), others: [{ at: p(108, 392), leads: 'main' }] },
  'snow-yard': { door: p(165, 345) },
  'hanukkah-dining-room': { door: p(115, 430), others: [{ at: p(1055, 430), leads: 'window-street' }] },
  // The open door with snow and trees behind it. The closed door across from it leads outside too, as it does today.
  'kwanzaa-family-room': { door: p(1070, 390), others: [{ at: p(115, 390), leads: 'map' }] },
  'dress-up-house': { door: p(124, 372) },
};

/** Every painted opening of a room: the big door first. */
export const openings = (place: PaintedPlace): Pt[] => {
  const room = ROOM_DOORS[place.id]!;
  return [room.door, ...(room.others ?? []).map((o) => o.at)];
};

/** The sign a room is behind (the Dress-up House's sign has the room's own world id). */
export const signOf = (place: PaintedPlace): string => spotFor(place.worldId, place.zoneId)?.id ?? place.worldId;
