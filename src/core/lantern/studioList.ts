import { CLAY_HUT_OPEN } from './clay';
import { PAINTED_PLACES } from './places';
import { studioOpen } from './studios';

/**
 * Every studio a place opens from a sign, in one list (triage t-110).
 *
 * A studio is a big play table that opens over its place (the train table, the band jam...). Until
 * 12-26 each one had exactly one way in, a sign drawn by code somewhere in its place, and nothing
 * else knew it was there: not the map, not the place's card, not the grown-ups' Jump list. The
 * founder could not find the train his daughter had played.
 *
 * Three things read this list, so a studio is never again in one and missing from another:
 * - the place puts up the studio's sign (src/scenes/lantern/WorldScene.ts, with the sign's look and
 *   what it opens in src/scenes/lantern/studioSigns.ts, one entry per id here);
 * - the grown-ups' Jump list shows it under its place and finds it by `name` and `words`;
 * - the map's place card shows its sign as something to tap in the room it is in.
 *
 * A closed studio (studios.ts CLOSED_STUDIOS, clay.ts CLAY_HUT_OPEN) stays in the list and stands
 * nowhere: `studiosIn`, `studiosOf` and `openStudios` leave it out, so nothing leads to it.
 *
 * Not here: the Plushie Salon and the Plushie Clinic (the Dress-Up House's own mirror and kit, opened
 * by the room, no `data-studio`) and the picnic (a secret on the home map).
 */
export interface StudioDef {
  /** The `data-studio` value while it is open, and its key everywhere else. */
  id: string;
  /** What a grown-up reads in the Jump list. */
  name: string;
  /** Other words a grown-up may type to find it. Lower case. */
  words: readonly string[];
  /** The painted place it lives in (src/core/lantern/places.ts). */
  placeId: string;
  /** The name of its sign's picture in the place (the browser tests and the debug tools find it by this). */
  sign: string;
}

export const STUDIOS: readonly StudioDef[] = [
  { id: 'train', name: 'Train Table', words: ['choo choo', 'choo-choo', 'choochoo', 'railway', 'railroad', 'tracks', 'train set', 'engine', 'meadow overlook'], placeId: 'cloud-meadow-sky', sign: 'train-table' },
  { id: 'weather', name: 'Weather Conductor', words: ['sky deck', 'rain', 'snow', 'rainbow', 'clouds'], placeId: 'cloud-meadow-sky', sign: 'weather-conductor' },
  { id: 'kites', name: 'Kite Workshop', words: ['kite', 'wind spinner', 'pinwheel', 'breeze ridge'], placeId: 'cloud-meadow-sky', sign: 'kite-workshop' },
  { id: 'band', name: 'Band Jam', words: ['music box', 'forest band', 'instruments', 'chime bridge pavilion', 'bells'], placeId: 'music-pond', sign: 'band-jam' },
  { id: 'stargazer', name: 'Star Hill', words: ['stargazer', 'twilight observatory hill', 'stars', 'constellations', 'sky quilt', 'moon', 'nebula'], placeId: 'music-pond', sign: 'stargazer' },
  { id: 'greenhouse', name: 'Garden Greenhouse', words: ['plants', 'flowers', 'seeds', 'butterflies', 'pollinator patch'], placeId: 'sprout-patch-shed', sign: 'greenhouse' },
  { id: 'kitchen', name: 'Garden Kitchen', words: ['soup', 'lunchbox', 'bento', 'cooking'], placeId: 'sprout-patch-shed', sign: 'garden-kitchen' },
  { id: 'theater', name: 'Puppet Theater', words: ['shadow puppets', 'storybook', 'stage', 'theatre'], placeId: 'reading-cabin', sign: 'theater' },
  { id: 'quilt', name: 'Quilt Corner', words: ['patchwork', 'sewing', 'loom'], placeId: 'reading-cabin', sign: 'quilt-studio' },
  { id: 'clay', name: 'Clay Hut', words: ['pottery', 'wheel', 'kiln', 'riverbank'], placeId: 'picture-pond-clearing', sign: 'clay-hut' },
  { id: 'mailroom', name: 'Post Office', words: ['postcard', 'mail', 'wax seal', 'stamps', 'mailroom'], placeId: 'paper-porch', sign: 'post-office' },
  { id: 'origami', name: 'Folding Bench', words: ['origami', 'paper boat', 'paper folding', 'brookside pavilion'], placeId: 'hop-dock', sign: 'origami-bench' },
  { id: 'jeweler', name: 'Charm Jeweler', words: ['beads', 'bracelet', 'necklace', 'bead shop'], placeId: 'tide-pools-hut', sign: 'jeweler' },
  { id: 'sandcastle', name: 'Sand Beach', words: ['sandcastle', 'sand castle', 'driftwood', 'shells', 'moat'], placeId: 'tide-pools-hut', sign: 'sandcastle' },
  { id: 'journal', name: 'Field Journal', words: ['nature rubbing', 'leaf press', 'leaves', 'crayons', 'pine woods'], placeId: 'leafy-trail', sign: 'field-journal' },
  { id: 'toymaker', name: 'Toymaker Bench', words: ['wooden toys', 'sled', 'carpenter shed', 'carving'], placeId: 'leafy-trail', sign: 'toymaker' },
  { id: 'lantern-craft', name: 'Lantern Workshop', words: ['paper lantern', 'lantern craft', 'scissors', 'cutting'], placeId: 'firefly-glen', sign: 'lantern-craft' },
  { id: 'bouquet', name: 'Bouquet Bar', words: ['flower crown', 'flowers', 'botanical', 'conservatory', 'blooms'], placeId: 'little-letters-garden-room', sign: 'bouquet-bar' },
];

export function findStudio(id: string): StudioDef | undefined {
  return STUDIOS.find((s) => s.id === id);
}

/** Whether a studio's sign stands in the world today: only then does anything lead to it. */
export function studioStands(id: string): boolean {
  return id === 'clay' ? CLAY_HUT_OPEN : studioOpen(id);
}

/** The studios a child can reach today. */
export function openStudios(): StudioDef[] {
  return STUDIOS.filter((s) => studioStands(s.id));
}

/** The open studios of one painted place, in the order their signs go up. */
export function studiosIn(placeId: string): StudioDef[] {
  return openStudios().filter((s) => s.placeId === placeId);
}

/** The world and the room (zone) a studio's place is the painting of. */
export function studioRoom(studio: StudioDef): { worldId: string; zoneId: string } | undefined {
  const place = PAINTED_PLACES.find((p) => p.id === studio.placeId);
  return place ? { worldId: place.worldId, zoneId: place.zoneId } : undefined;
}

/** The open studios of a world (a place on the map), or of one of its rooms. */
export function studiosOf(worldId: string, zoneId?: string): StudioDef[] {
  return openStudios().filter((s) => {
    const room = studioRoom(s);
    return room?.worldId === worldId && (zoneId === undefined || room.zoneId === zoneId);
  });
}

/** What the Jump list's search matches a studio by: its name, its id and its other words. */
export function studioSearchText(studio: StudioDef): string {
  return [studio.name, studio.id, ...studio.words].join(' ').toLowerCase();
}
