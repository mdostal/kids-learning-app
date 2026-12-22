/**
 * Chinese village (PANT-1821): landmarks and customs.
 * Pure data and layout — no Phaser. Every spoken fact is sourced in docs/sources.md.
 */

export type ChinaSpotKind = 'landmark' | 'tradition' | 'food';

export interface ChinaSpot {
  id: string;
  kind: ChinaSpotKind;
  x: number;
  y: number;
  r: number;
  line: string;
}

export const CHINA_VILLAGE = {
  page: { x: 590, y: 410, width: 1080, height: 700 },
  /** Close button sits below the top bar so the always-on HUD does not cover it. */
  close: { x: 1106, y: 160 },
  /** Flag banner, top-left of the village page. */
  flag: { x: 120, y: 130, width: 108, height: 72 },
  /** Minimum centre-to-centre gap between interactive spots (band B). */
  minGap: 100,
  /** Starting perch for our original little magpie. */
  birdStart: { x: 590, y: 400 },
} as const;

/**
 * Five real Chinese landmarks placed in a staggered, non-grid neighbourhood,
 * plus three customs and a food plate.
 */
export const CHINA_SPOTS: readonly ChinaSpot[] = [
  { id: 'food', kind: 'food', x: 350, y: 158, r: 42, line: 'china.food' },
  { id: 'great-wall', kind: 'landmark', x: 215, y: 330, r: 54, line: 'china.landmark.great-wall' },
  { id: 'forbidden-city', kind: 'landmark', x: 515, y: 270, r: 54, line: 'china.landmark.forbidden-city' },
  { id: 'suzhou-garden', kind: 'landmark', x: 790, y: 295, r: 54, line: 'china.landmark.suzhou-garden' },
  { id: 'temple-of-heaven', kind: 'landmark', x: 965, y: 440, r: 54, line: 'china.landmark.temple-of-heaven' },
  { id: 'grand-canal', kind: 'landmark', x: 235, y: 550, r: 54, line: 'china.landmark.grand-canal' },
  { id: 'harvest', kind: 'tradition', x: 470, y: 660, r: 46, line: 'china.tradition.harvest' },
  { id: 'rice', kind: 'tradition', x: 695, y: 645, r: 46, line: 'china.tradition.rice' },
  { id: 'home-garden', kind: 'tradition', x: 920, y: 668, r: 46, line: 'china.tradition.home-garden' },
];

export const CHINA_LANDMARK_IDS: readonly string[] = CHINA_SPOTS.filter((s) => s.kind === 'landmark').map((s) => s.id);

export const CHINA_LINES: readonly string[] = [
  'china.arrive',
  'china.all-done',
  ...CHINA_SPOTS.map((s) => s.line),
];

export interface ChinaDiscovery {
  visit(id: string): { newlyCompleted: boolean; visitedCount: number; totalLandmarks: number };
  visited(): ReadonlySet<string>;
}

/** Tracks which landmarks the child has tapped in this visit. */
export function createChinaDiscovery(): ChinaDiscovery {
  const seen = new Set<string>();
  let completed = false;
  const landmarkSet = new Set(CHINA_LANDMARK_IDS);

  return {
    visit(id: string) {
      if (landmarkSet.has(id)) seen.add(id);
      const justFinished = !completed && seen.size === landmarkSet.size;
      if (justFinished) completed = true;
      return {
        newlyCompleted: justFinished,
        visitedCount: seen.size,
        totalLandmarks: landmarkSet.size,
      };
    },
    visited() {
      return seen;
    },
  };
}
