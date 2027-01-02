/**
 * What the picture map's arrows show and say (ow-16): which land each leads to, and the one picture file they are cut
 * from (tools/lantern/world/map_arrows.py). Pure data.
 */

import type { MapStop } from './mapStops';

export const MAP_ARROW_ART = { key: 'lantern.map.arrows', file: 'props/map-arrows.webp', frame: { frameWidth: 280, frameHeight: 280 } } as const;

/** Its cells, at twice the map's size. */
export const MAP_ARROW_FRAMES = { ring: 0, mill: 1, lighthouse: 2, left: 3, right: 4, leftPressed: 5, rightPressed: 6, lantern: 7, dome: 8 } as const;

/** Each stop's name for a screen reader and the landmark that looks out of the arrow leading there. */
const LOOKS: Readonly<Record<string, { name: string; frame: number }>> = {
  'c-2r-1': { name: 'the orchard side', frame: MAP_ARROW_FRAMES.mill },
  'c0r-1': { name: 'the beach side', frame: MAP_ARROW_FRAMES.lighthouse },
  'c3r-1': { name: 'the islands', frame: MAP_ARROW_FRAMES.dome },
};

/** How a stop looks from another: a stop without a picture yet shows plain felt. */
export function stopLook(stop: MapStop): { name: string; frame: number | null } {
  return LOOKS[stop.id] ?? { name: 'more land', frame: null };
}
