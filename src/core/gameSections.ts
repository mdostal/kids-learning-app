/**
 * Subject-organized catalog of every playable game in Ramble Hollow for the
 * Mario Party-style Quick-Hop Game Hub and Parent Subject Focus Lock.
 *
 * Pure data & helpers: no DOM, no Phaser. Unit-tested to guarantee 100%
 * coverage of every activity in WORLDS.
 */

import { gameCard, gameKind, type GameKind } from './gameList';
import { findPlace } from './places';
import { kindSkillLabel } from './skills';
import { WORLDS, zonesOf, type ActivityKind, type StickerArt } from './worlds';

export const GAME_SECTION_IDS = ['read', 'math', 'write', 'explore', 'play', 'holidays'] as const;
export type GameSectionId = (typeof GAME_SECTION_IDS)[number];

export interface GameTrackDef {
  id: string;
  label: string;
}

export interface GameSectionDef {
  id: GameSectionId;
  label: string;
  shortLabel: string;
  icon: string;
  accent: string;
  softBg: string;
  tagline: string;
  tracks: readonly GameTrackDef[];
}

export const GAME_SECTIONS: readonly GameSectionDef[] = [
  {
    id: 'read',
    label: 'Learn to Read',
    shortLabel: 'Read',
    icon: '📖',
    accent: '#d94f70',
    softBg: '#fff1f4',
    tagline: 'Letters, phonics sounds, spelling & reading words',
    tracks: [
      { id: 'all', label: 'All Reading' },
      { id: 'letters', label: 'Letters' },
      { id: 'phonics', label: 'Phonics & Sounds' },
      { id: 'spell', label: 'Spelling' },
      { id: 'read', label: 'Reading Words' },
    ],
  },
  {
    id: 'math',
    label: 'Learn to Math',
    shortLabel: 'Math',
    icon: '🔢',
    accent: '#2563eb',
    softBg: '#eff6ff',
    tagline: 'Counting, numbers, adding, shapes, patterns & coins',
    tracks: [
      { id: 'all', label: 'All Math' },
      { id: 'count', label: 'Counting' },
      { id: 'numbers', label: 'Numbers & Order' },
      { id: 'add', label: 'Adding & Making 10' },
      { id: 'shapes', label: 'Shapes & Patterns' },
      { id: 'money', label: 'Coins & Measure' },
    ],
  },
  {
    id: 'write',
    label: 'Learn to Write',
    shortLabel: 'Write',
    icon: '✏️',
    accent: '#7c3aed',
    softBg: '#f5f3ff',
    tagline: 'Warm-up strokes, print letters, cursive & greeting cards',
    tracks: [
      { id: 'all', label: 'All Writing' },
      { id: 'warmup', label: 'Warm-Up & Numbers' },
      { id: 'print', label: 'Print Letters' },
      { id: 'cursive', label: 'Cursive' },
      { id: 'words', label: 'Words & Cards' },
    ],
  },
  {
    id: 'explore',
    label: 'Explore & Nature',
    shortLabel: 'Explore',
    icon: '🧭',
    accent: '#15803d',
    softBg: '#f0fdf4',
    tagline: 'Forest trails, shells, seasons, colors & treasure maps',
    tracks: [
      { id: 'all', label: 'All Explore' },
      { id: 'hunt', label: 'Hunts & Maps' },
      { id: 'sort', label: 'Sorting & Seasons' },
    ],
  },
  {
    id: 'play',
    label: 'Create & Calm',
    shortLabel: 'Create',
    icon: '🎨',
    accent: '#d97706',
    softBg: '#fffbeb',
    tagline: 'Building, coloring, puzzles, music & calm breathing',
    tracks: [
      { id: 'all', label: 'All Create' },
      { id: 'build', label: 'Build & Rooms' },
      { id: 'art', label: 'Art & Puzzles' },
      { id: 'music', label: 'Music & Calm' },
    ],
  },
  {
    id: 'holidays',
    label: 'Holidays & Culture',
    shortLabel: 'Holidays',
    icon: '🏮',
    accent: '#b45309',
    softBg: '#fef3c7',
    tagline: 'Christmas, Hanukkah & Kwanzaa stories and crafts',
    tracks: [
      { id: 'all', label: 'All Holidays' },
      { id: 'christmas', label: 'Christmas' },
      { id: 'hanukkah', label: 'Hanukkah' },
      { id: 'kwanzaa', label: 'Kwanzaa' },
    ],
  },
];

const HOLIDAY_WORLDS = new Set(['christmas', 'hanukkah', 'kwanzaa']);

export function isGameSectionId(value: unknown): value is GameSectionId {
  return typeof value === 'string' && (GAME_SECTION_IDS as readonly string[]).includes(value);
}

export function findGameSection(id: GameSectionId): GameSectionDef {
  return GAME_SECTIONS.find((s) => s.id === id) ?? GAME_SECTIONS[0]!;
}

export interface CatalogGame {
  worldId: string;
  zoneId: string;
  activityId: string;
  kind: ActivityKind;
  gameKind: GameKind;
  sectionId: GameSectionId;
  trackId: string;
  name: string;
  ask: string;
  does: string;
  skillTag: string;
  worldName: string;
  artKey: StickerArt;
}

function classifySection(worldId: string, gk: GameKind): GameSectionId {
  if (HOLIDAY_WORLDS.has(worldId)) return 'holidays';
  if (worldId === 'letters') return 'read';
  if (gk === 'letters' || gk === 'phonics' || gk === 'spell' || gk === 'read') return 'read';
  if (gk === 'trace') return 'write';
  if (gk === 'count' || gk === 'numbers' || gk === 'add' || gk === 'measure' || gk === 'shapes' || gk === 'patterns' || gk === 'money') {
    return 'math';
  }
  if (gk === 'hunt' || gk === 'sort') return 'explore';
  return 'play';
}

function classifyTrack(sectionId: GameSectionId, worldId: string, kind: ActivityKind, gk: GameKind): string {
  switch (sectionId) {
    case 'holidays':
      return worldId;
    case 'read':
      if (gk === 'letters' || gk === 'phonics' || gk === 'spell' || gk === 'read') return gk;
      return 'letters';
    case 'math':
      if (gk === 'count' || gk === 'numbers' || gk === 'add') return gk;
      if (gk === 'shapes' || gk === 'patterns') return 'shapes';
      return 'money';
    case 'write':
      if (kind.startsWith('cursive-')) return 'cursive';
      if (kind.startsWith('print-') || kind === 'letter-partners') return 'print';
      if (kind === 'free-letters' || kind === 'write-words' || kind === 'my-name' || kind === 'greeting-card') return 'words';
      return 'warmup';
    case 'explore':
      return gk === 'sort' ? 'sort' : 'hunt';
    case 'play':
      if (gk === 'build') return 'build';
      if (gk === 'music' || gk === 'calm') return 'music';
      return 'art';
  }
}

function buildCatalog(): readonly CatalogGame[] {
  const out: CatalogGame[] = [];
  for (const world of WORLDS) {
    const worldName = findPlace(world.id)?.name ?? world.id;
    for (const zone of zonesOf(world)) {
      for (const spot of zone.activities) {
        if (!spot.kind) continue;
        const gk = gameKind(spot.kind);
        const sectionId = classifySection(world.id, gk);
        const trackId = classifyTrack(sectionId, world.id, spot.kind, gk);
        const card = gameCard(spot.kind, world.id);
        out.push({
          worldId: world.id,
          zoneId: zone.id,
          activityId: spot.id,
          kind: spot.kind,
          gameKind: gk,
          sectionId,
          trackId,
          name: card.name,
          ask: card.ask,
          does: card.does,
          skillTag: kindSkillLabel(spot.kind),
          worldName,
          artKey: card.picture,
        });
      }
    }
  }
  return out;
}

/** Every playable activity across Ramble Hollow, classified by subject section and track. */
export const ALL_CATALOG_GAMES: readonly CatalogGame[] = buildCatalog();

/** Return all games in a subject section, optionally narrowed to one track. */
export function gamesInSection(sectionId: GameSectionId, trackId = 'all'): readonly CatalogGame[] {
  return ALL_CATALOG_GAMES.filter((g) => g.sectionId === sectionId && (trackId === 'all' || g.trackId === trackId));
}

/** Look up which subject section an activity belongs to (or null if unknown). */
export function sectionOfActivity(worldId: string, activityId: string): GameSectionId | null {
  const found = ALL_CATALOG_GAMES.find((g) => g.worldId === worldId && g.activityId === activityId);
  return found ? found.sectionId : null;
}

/**
 * Mario Party-style "Surprise Me!" random picker:
 * prefers uncompleted games in the active pool so kids always discover fresh games.
 */
export function pickSurpriseGame(
  opts: {
    sectionId?: GameSectionId;
    trackId?: string;
    isDone?: (worldId: string, activityId: string) => boolean;
    rng?: () => number;
  } = {},
): CatalogGame | null {
  const pool = opts.sectionId ? gamesInSection(opts.sectionId, opts.trackId ?? 'all') : ALL_CATALOG_GAMES;
  if (!pool.length) return null;
  const unplayed = opts.isDone ? pool.filter((g) => !opts.isDone!(g.worldId, g.activityId)) : pool;
  const candidates = unplayed.length ? unplayed : pool;
  const r = Math.min(0.999999, Math.max(0, (opts.rng ?? Math.random)()));
  return candidates[Math.floor(r * candidates.length)] ?? candidates[0] ?? null;
}
