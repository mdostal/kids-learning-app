/** Scene keys used by Phaser. Kept here so logic and tests don't need Phaser. */
export const SceneKey = {
  Boot: 'boot',
  Hub: 'hub',
  World: 'world',
  Ui: 'ui',
} as const;
export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

export interface WorldDef {
  id: string;
  /** Colors only for now; art comes with each world's own story. */
  sky: number;
  ground: number;
  door: number;
  /** Where the world's door stands in the hub, in design pixels. */
  doorX: number;
  doorY: number;
}

/**
 * Worlds reachable from the hub. Phase 1 adds the three holiday worlds here;
 * for the scaffold there is one stub world behind one door.
 */
export const WORLDS: readonly WorldDef[] = [
  { id: 'stub', sky: 0xffe7a8, ground: 0xa8d672, door: 0xff8a5c, doorX: 940, doorY: 580 },
];

export function findWorld(id: string): WorldDef | undefined {
  return WORLDS.find((w) => w.id === id);
}
