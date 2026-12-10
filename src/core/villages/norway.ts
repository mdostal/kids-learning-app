/**
 * Norwegian village (PANT-1826): landmarks, customs and daily life.
 * Pure data and layout — no Phaser. Every spoken fact is sourced in docs/sources.md.
 */

export type NorwaySpotKind = 'landmark' | 'tradition' | 'food';

export interface NorwaySpot {
  id: string;
  kind: NorwaySpotKind;
  x: number;
  y: number;
  r: number;
  line: string;
}

export const NORWAY_VILLAGE = {
  page: { x: 590, y: 410, width: 1080, height: 700 },
  /** Close button sits below the top bar so the always-on HUD does not cover it. */
  close: { x: 1106, y: 160 },
  /** Norwegian flag banner, top-left of the village page. */
  flag: { x: 120, y: 130, width: 110, height: 80 },
  /** Minimum centre-to-centre gap between interactive spots (band B). */
  minGap: 100,
  /** Starting perch for our original little puffin. */
  puffinStart: { x: 590, y: 400 },
} as const;

/**
 * Five real Norwegian landmarks in a staggered neighbourhood, plus three
 * customs and a food plate. Not a copy of real geography.
 */
export const NORWAY_SPOTS: readonly NorwaySpot[] = [
  { id: 'food', kind: 'food', x: 280, y: 168, r: 42, line: 'norway.food' },
  { id: 'stave', kind: 'landmark', x: 230, y: 330, r: 54, line: 'norway.landmark.stave' },
  { id: 'fjord', kind: 'landmark', x: 470, y: 270, r: 54, line: 'norway.landmark.fjord' },
  { id: 'opera', kind: 'landmark', x: 740, y: 300, r: 54, line: 'norway.landmark.opera' },
  { id: 'palace', kind: 'landmark', x: 980, y: 420, r: 54, line: 'norway.landmark.palace' },
  { id: 'eidsvoll', kind: 'landmark', x: 250, y: 560, r: 54, line: 'norway.landmark.eidsvoll' },
  { id: 'may17', kind: 'tradition', x: 500, y: 620, r: 46, line: 'norway.tradition.may17' },
  { id: 'bunad', kind: 'tradition', x: 710, y: 590, r: 46, line: 'norway.tradition.bunad' },
  { id: 'hurra', kind: 'tradition', x: 920, y: 630, r: 46, line: 'norway.tradition.hurra' },
];

export const NORWAY_LANDMARK_IDS: readonly string[] = NORWAY_SPOTS.filter((s) => s.kind === 'landmark').map((s) => s.id);

export const NORWAY_LINES: readonly string[] = [
  'norway.arrive',
  'norway.all-done',
  ...NORWAY_SPOTS.map((s) => s.line),
];

export interface NorwayDiscovery {
  visit(id: string): { newlyCompleted: boolean; visitedCount: number; totalLandmarks: number };
  visited(): ReadonlySet<string>;
}

/** Tracks which landmarks the child has tapped in this visit. */
export function createNorwayDiscovery(): NorwayDiscovery {
  const seen = new Set<string>();
  let completed = false;
  const landmarkSet = new Set(NORWAY_LANDMARK_IDS);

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
