/**
 * Greek village (PANT-1823): landmarks, customs and Greek Orthodox traditions.
 * Pure data and layout — no Phaser. Every spoken fact is sourced in docs/sources.md.
 */

export type GreeceSpotKind = 'landmark' | 'tradition' | 'food';

export interface GreeceSpot {
  id: string;
  kind: GreeceSpotKind;
  x: number;
  y: number;
  r: number;
  line: string;
}

export const GREECE_VILLAGE = {
  page: { x: 590, y: 410, width: 1080, height: 700 },
  /** Close button sits below the top bar so the always-on HUD does not cover it. */
  close: { x: 1106, y: 160 },
  /** Greek flag banner, top-left of the village page. */
  flag: { x: 120, y: 130, width: 108, height: 72 },
  /** Minimum centre-to-centre gap between interactive spots (band B). */
  minGap: 100,
  /** Starting perch for our original little owl villager. */
  owlStart: { x: 590, y: 400 },
} as const;

/**
 * Five real Greek landmarks placed in a staggered, non-grid neighbourhood,
 * plus three Greek & Greek Orthodox traditions and a food plate.
 */
export const GREECE_SPOTS: readonly GreeceSpot[] = [
  // Entry food plate beside the flag
  { id: 'food', kind: 'food', x: 260, y: 166, r: 42, line: 'greece.food' },
  // 5 landmarks (staggered across hill, village, and harbour)
  { id: 'parthenon', kind: 'landmark', x: 240, y: 315, r: 54, line: 'greece.landmark.parthenon' },
  { id: 'island-house', kind: 'landmark', x: 465, y: 265, r: 54, line: 'greece.landmark.island-house' },
  { id: 'orthodox-church', kind: 'landmark', x: 740, y: 280, r: 54, line: 'greece.landmark.orthodox-church' },
  { id: 'epidaurus', kind: 'landmark', x: 945, y: 385, r: 54, line: 'greece.landmark.epidaurus' },
  { id: 'harbour', kind: 'landmark', x: 235, y: 545, r: 54, line: 'greece.landmark.harbour' },
  // 3 Greek & Greek Orthodox traditions along the lower village square
  { id: 'pascha', kind: 'tradition', x: 485, y: 615, r: 46, line: 'greece.tradition.pascha' },
  { id: 'nameday', kind: 'tradition', x: 690, y: 600, r: 46, line: 'greece.tradition.nameday' },
  { id: 'epiphany', kind: 'tradition', x: 895, y: 615, r: 46, line: 'greece.tradition.epiphany' },
];

export const GREECE_LANDMARK_IDS: readonly string[] = GREECE_SPOTS.filter((s) => s.kind === 'landmark').map((s) => s.id);

export const GREECE_LINES: readonly string[] = [
  'greece.arrive',
  'greece.all-done',
  ...GREECE_SPOTS.map((s) => s.line),
];

export interface GreeceDiscovery {
  visit(id: string): { newlyCompleted: boolean; visitedCount: number; totalLandmarks: number };
  visited(): ReadonlySet<string>;
}

/** Tracks which landmarks the child has tapped in this visit. */
export function createGreeceDiscovery(): GreeceDiscovery {
  const seen = new Set<string>();
  let completed = false;
  const landmarkSet = new Set(GREECE_LANDMARK_IDS);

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
