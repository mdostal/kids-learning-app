/**
 * What the picture map's arrows show and say (ow-16): which land each leads to, and the one picture file they are cut
 * from (tools/lantern/world/map_arrows.py). Pure data.
 */

import type { TileBlock } from './tileBlocks';
import type { MapStop } from './mapStops';
import { OPEN_BLOCK } from './worldMap';

export const MAP_ARROW_ART = { key: 'lantern.map.arrows', file: 'props/map-arrows.webp', frame: { frameWidth: 280, frameHeight: 280 } } as const;

/** Its cells, at twice the map's size. */
export const MAP_ARROW_FRAMES = { ring: 0, mill: 1, lighthouse: 2, left: 3, right: 4, leftPressed: 5, rightPressed: 6, lantern: 7 } as const;

/** Each stop's name for a screen reader and the landmark that looks out of the arrow leading there. */
const LOOKS: Readonly<Record<string, { name: string; frame: number }>> = {
  'c-2r-1': { name: 'the orchard side', frame: MAP_ARROW_FRAMES.mill },
  'c0r-1': { name: 'the beach side', frame: MAP_ARROW_FRAMES.lighthouse },
};

/** How a stop looks from another: a stop without a picture yet shows plain felt. */
export function stopLook(stop: MapStop): { name: string; frame: number | null } {
  return LOOKS[stop.id] ?? { name: 'more land', frame: null };
}

/**
 * The land the picture map is about. `?map=wide` shows it with the coast, two columns wider than the open land, to
 * build and test the slide; its second sheet is missing, which is how the map looks while a picture loads.
 */
export function mapBlock(search: string): TileBlock {
  return new URLSearchParams(search).get('map') === 'wide' ? { cols: [-2, 3], rows: [-1, 2] } : OPEN_BLOCK;
}
