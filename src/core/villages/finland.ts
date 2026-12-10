/**
 * Finnish village (PANT-1825): landmarks, customs and daily life.
 * Pure data and layout — no Phaser. Every spoken fact is sourced in docs/sources.md.
 */

export type FinlandSpotKind = 'landmark' | 'tradition' | 'food';

export interface FinlandSpot {
  id: string;
  kind: FinlandSpotKind;
  x: number;
  y: number;
  r: number;
  line: string;
}

export const FINLAND_VILLAGE = {
  page: { x: 590, y: 410, width: 1080, height: 700 },
  /** Close button sits below the top bar so the always-on HUD does not cover it. */
  close: { x: 1106, y: 160 },
  /** Finnish flag banner, top-left of the village page. */
  flag: { x: 120, y: 130, width: 108, height: 66 },
  /** Minimum centre-to-centre gap between interactive spots (band B). */
  minGap: 100,
  /** Starting perch for our original little lake bird. */
  birdStart: { x: 590, y: 400 },
} as const;

/**
 * Five real Finnish places in a staggered neighbourhood, plus three
 * customs and a food plate. Not a copy of real geography.
 */
export const FINLAND_SPOTS: readonly FinlandSpot[] = [
  { id: 'food', kind: 'food', x: 300, y: 175, r: 42, line: 'finland.food' },
  { id: 'suomenlinna', kind: 'landmark', x: 220, y: 340, r: 54, line: 'finland.landmark.suomenlinna' },
  { id: 'saimaa', kind: 'landmark', x: 460, y: 280, r: 54, line: 'finland.landmark.saimaa' },
  { id: 'sauna', kind: 'landmark', x: 720, y: 310, r: 54, line: 'finland.landmark.sauna' },
  { id: 'cottage', kind: 'landmark', x: 960, y: 400, r: 54, line: 'finland.landmark.cottage' },
  { id: 'church', kind: 'landmark', x: 250, y: 560, r: 54, line: 'finland.landmark.church' },
  { id: 'juhannus', kind: 'tradition', x: 490, y: 620, r: 46, line: 'finland.tradition.juhannus' },
  { id: 'loyly', kind: 'tradition', x: 700, y: 580, r: 46, line: 'finland.tradition.loyly' },
  { id: 'homes', kind: 'tradition', x: 910, y: 630, r: 46, line: 'finland.tradition.homes' },
];

export const FINLAND_LANDMARK_IDS: readonly string[] = FINLAND_SPOTS.filter((s) => s.kind === 'landmark').map((s) => s.id);

export const FINLAND_LINES: readonly string[] = [
  'finland.arrive',
  'finland.all-done',
  ...FINLAND_SPOTS.map((s) => s.line),
];

export interface FinlandDiscovery {
  visit(id: string): { newlyCompleted: boolean; visitedCount: number; totalLandmarks: number };
  visited(): ReadonlySet<string>;
}

/** Tracks which landmarks the child has tapped in this visit. */
export function createFinlandDiscovery(): FinlandDiscovery {
  const seen = new Set<string>();
  let completed = false;
  const landmarkSet = new Set(FINLAND_LANDMARK_IDS);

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
