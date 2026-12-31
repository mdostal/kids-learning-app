/**
 * Where things stand on the "Who is playing?" screen (t-129; .pHive/design/who-is-playing/brief.md), in design px.
 * Plain TypeScript, no Phaser: the scene draws from it and the browser tests tap by it.
 */

/** The painted cabin and the felt ring round each badge, under `LANTERN_ASSET_ROOT`. Loaded only when the screen will show. */
export const WHO_ROOM = { key: 'who.room', file: 'who/room.webp' } as const;
export const WHO_RING = { key: 'who.ring', file: 'who/ring.webp' } as const;

/** The cabin's own window: the room steps back from it as the loading screen's window goes, and returns to it. */
export const WHO_WINDOW = { x: 830, y: 264 } as const;

/** Where the guide's feet are (the red chair's seat), and how high its picture stands. */
export const WHO_GUIDE = { x: 603, y: 455, height: 265 } as const;

export interface WhoRow {
  /** Middle of each child's badge, in the order the children were added. */
  readonly at: readonly { readonly x: number; readonly y: number }[];
  /** The round area that takes the tap: this wide. */
  readonly touch: number;
  /** The animal's picture and the ring's. */
  readonly animal: number;
  readonly ring: number;
}

const ROW: Readonly<Record<number, { first: number; gap: number; y: number; touch: number; ring: number }>> = {
  1: { first: 596, gap: 0, y: 650, touch: 285, ring: 310 },
  2: { first: 401, gap: 390, y: 650, touch: 285, ring: 310 },
  3: { first: 286, gap: 310, y: 662, touch: 248, ring: 270 },
  4: { first: 203, gap: 262, y: 672, touch: 210, ring: 228 },
};

/** The badges on the rug: the fewer children, the bigger. (MAX_CHILDREN is 4.) */
export function whoRow(children: number): WhoRow {
  const n = Math.min(4, Math.max(1, Math.round(children)));
  const r = ROW[n];
  return {
    at: Array.from({ length: n }, (_, i) => ({ x: r.first + i * r.gap, y: r.y })),
    touch: r.touch,
    ring: r.ring,
    animal: Math.round(r.ring * 0.825),
  };
}
