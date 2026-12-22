/**
 * Japanese village (PANT-1820): landmarks and customs.
 * Pure data and layout — no Phaser. Every spoken fact is sourced in docs/sources.md.
 */

export type JapanSpotKind = 'landmark' | 'tradition' | 'food';

export interface JapanSpot {
  id: string;
  kind: JapanSpotKind;
  x: number;
  y: number;
  r: number;
  line: string;
}

export const JAPAN_VILLAGE = {
  page: { x: 590, y: 410, width: 1080, height: 700 },
  /** Close button sits below the top bar so the always-on HUD does not cover it. */
  close: { x: 1106, y: 160 },
  /** Flag banner, top-left of the village page. */
  flag: { x: 120, y: 130, width: 108, height: 72 },
  /** Minimum centre-to-centre gap between interactive spots (band B). */
  minGap: 100,
  /** Starting perch for our original little bush warbler guide. */
  birdStart: { x: 590, y: 400 },
} as const;

/**
 * Five real Japanese landmarks named by the founder placed in a staggered,
 * non-grid neighbourhood, plus three customs and a food spot.
 */
export const JAPAN_SPOTS: readonly JapanSpot[] = [
  { id: 'food', kind: 'food', x: 365, y: 160, r: 42, line: 'japan.food' },
  { id: 'garden', kind: 'landmark', x: 225, y: 335, r: 54, line: 'japan.landmark.garden' },
  { id: 'shrine', kind: 'landmark', x: 500, y: 295, r: 54, line: 'japan.landmark.shrine' },
  { id: 'onsen', kind: 'landmark', x: 775, y: 265, r: 54, line: 'japan.landmark.onsen' },
  { id: 'historic-house', kind: 'landmark', x: 960, y: 420, r: 54, line: 'japan.landmark.historic-house' },
  { id: 'tokyo-tower', kind: 'landmark', x: 240, y: 560, r: 54, line: 'japan.landmark.tokyo-tower' },
  { id: 'greetings', kind: 'tradition', x: 475, y: 668, r: 46, line: 'japan.tradition.greetings' },
  { id: 'shoes-off', kind: 'tradition', x: 700, y: 645, r: 46, line: 'japan.tradition.shoes-off' },
  { id: 'festivals', kind: 'tradition', x: 915, y: 662, r: 46, line: 'japan.tradition.festivals' },
];

export const JAPAN_LANDMARK_IDS: readonly string[] = JAPAN_SPOTS.filter((s) => s.kind === 'landmark').map((s) => s.id);

export const JAPAN_LINES: readonly string[] = [
  'japan.arrive',
  'japan.all-done',
  ...JAPAN_SPOTS.map((s) => s.line),
];

export interface JapanDiscovery {
  visit(id: string): { newlyCompleted: boolean; visitedCount: number; totalLandmarks: number };
  visited(): ReadonlySet<string>;
}

/** Tracks which landmarks the child has tapped in this visit. */
export function createJapanDiscovery(): JapanDiscovery {
  const seen = new Set<string>();
  let completed = false;
  const landmarkSet = new Set(JAPAN_LANDMARK_IDS);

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
