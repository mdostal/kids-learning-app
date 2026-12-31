/**
 * Lively, interactive ambient wildlife across all 9 tiles of the 3x3 launch world, and in the orchard west of it.
 * Each creature reuses a precached painted critter sprite (`critterKey`), sits on a
 * biome-appropriate open perch clear of signs, games, houses, and trails, and responds
 * to a child's tap with a joyful hop, sparkle, and musical chirp.
 *
 * Pure data (no Phaser), verified by `tests/unit/ambientCreatures.test.ts`.
 */

import { PAINTED_CRITTERS } from './assets';
import { bakedAt } from './bakedProps';
import type { Pt } from './homeMap';

export type AmbientCritterArt = (typeof PAINTED_CRITTERS)[number];
export type AmbientIdle = 'bob' | 'flutter' | 'hop' | 'wiggle';

export interface AmbientCreature {
  readonly id: string;
  readonly art: AmbientCritterArt;
  /** Center position in painting pixels (`HOME_MAP.image` space). */
  readonly at: Pt;
  /** Display width in screen pixels. */
  readonly size: number;
  readonly flipX?: boolean;
  readonly idle: AmbientIdle;
  /** Base chirp frequency (Hz) when tapped. */
  readonly chirpHz: number;
}

export const AMBIENT_CREATURES: readonly AmbientCreature[] = ([] as AmbientCreature[]).concat([
  // North Whisper Woods (0, -1)
  { id: 'woods-owlet', art: 'owlet', at: { x: 365, y: -515 }, size: 68, idle: 'bob', chirpHz: 520 },
  { id: 'woods-mouse', art: 'mouse', at: { x: 185, y: -595 }, size: 58, flipX: true, idle: 'hop', chirpHz: 780 },
  // NW Snowy Pines (-1, -1)
  { id: 'nw-bat', art: 'bat', at: { x: -1085, y: -515 }, size: 62, idle: 'flutter', chirpHz: 880 },
  { id: 'nw-owlet', art: 'owlet', at: { x: -465, y: -465 }, size: 64, flipX: true, idle: 'bob', chirpHz: 480 },
  // NE Red-Rock Canyon & Campfire (1, -1)
  { id: 'canyon-lizard', art: 'lizard', at: { x: 1560, y: -565 }, size: 64, idle: 'wiggle', chirpHz: 620 },
  { id: 'canyon-beetle', art: 'beetle', at: { x: 2325, y: -480 }, size: 56, flipX: true, idle: 'bob', chirpHz: 700 },
  // West Storybooks (-1, 0) & SW Letter Blocks (-1, 1)
  // Between the Writing bookshelf and the shop, where the founder's Letters pin asked for a tidier corner.
  { id: 'books-mouse', art: 'mouse', at: { x: -450, y: 640 }, size: 56, flipX: true, idle: 'hop', chirpHz: 760 },
  { id: 'books-caterpillar', art: 'caterpillar', at: { x: -1205, y: 690 }, size: 64, idle: 'wiggle', chirpHz: 660 },
  { id: 'blocks-mouse', art: 'mouse', at: { x: -225, y: 1295 }, size: 58, idle: 'hop', chirpHz: 820 },
  // Village Square (0, 0)
  { id: 'village-chick', art: 'chick', at: { x: 965, y: 540 }, size: 56, flipX: true, idle: 'hop', chirpHz: 940 },
  // South Sunny Farmers' Market (0, 1)
  { id: 'market-chick', art: 'chick', at: { x: 825, y: 1265 }, size: 58, idle: 'hop', chirpHz: 900 },
  // SE Sunny Farm Garden (1, 1)
  { id: 'farm-mole', art: 'mole', at: { x: 2015, y: 1005 }, size: 64, idle: 'bob', chirpHz: 440 },
  // East Sunny Beach Headland (1, 0)
  { id: 'beach-lizard', art: 'lizard', at: { x: 1765, y: 285 }, size: 64, flipX: true, idle: 'wiggle', chirpHz: 640 },
  // The painting orchard (-2, 1): on the open grass between the apple trees and the stone path (ow-12)
  { id: 'orchard-caterpillar', art: 'caterpillar', at: { x: -2427, y: 908 }, size: 64, idle: 'wiggle', chirpHz: 580 },
]).map((c) => ({ ...c, at: bakedAt(`ambient-${c.id}`, c.at) }));
