/**
 * Italian village with Sicily as its own island part (PANT-1824):
 * landmarks, customs and traditions. Pure data and layout — no Phaser.
 * Every spoken fact is sourced in docs/sources.md.
 */

export type ItalySpotKind = 'landmark' | 'tradition' | 'food';
export type ItalyRegion = 'mainland' | 'sicily';

export interface ItalySpot {
  id: string;
  kind: ItalySpotKind;
  region: ItalyRegion;
  x: number;
  y: number;
  r: number;
  line: string;
}

export const ITALY_VILLAGE = {
  page: { x: 590, y: 410, width: 1080, height: 700 },
  /** Close button sits below the top bar so the always-on HUD does not cover it. */
  close: { x: 1106, y: 160 },
  /** Italian tricolore flag banner, top-left of the village page. */
  flag: { x: 120, y: 130, width: 108, height: 72 },
  /** Minimum centre-to-centre gap between interactive spots (band B). */
  minGap: 100,
  /** Starting perch for our original little swallow villager. */
  birdStart: { x: 590, y: 400 },
} as const;

/**
 * Five real landmarks across mainland Italy (3) and Sicily as its own island part (2),
 * placed in a staggered, non-grid neighbourhood, plus three customs/traditions and a food plate.
 */
export const ITALY_SPOTS: readonly ItalySpot[] = [
  { id: 'food', kind: 'food', region: 'mainland', x: 335, y: 162, r: 42, line: 'italy.food' },
  // 3 mainland Italy landmarks
  { id: 'colosseum', kind: 'landmark', region: 'mainland', x: 220, y: 345, r: 54, line: 'italy.landmark.colosseum' },
  { id: 'venice', kind: 'landmark', region: 'mainland', x: 475, y: 270, r: 54, line: 'italy.landmark.venice' },
  { id: 'pisa', kind: 'landmark', region: 'mainland', x: 650, y: 370, r: 54, line: 'italy.landmark.pisa' },
  // 2 Sicily landmarks on the separate island part across the strait
  { id: 'etna', kind: 'landmark', region: 'sicily', x: 925, y: 310, r: 54, line: 'italy.landmark.etna' },
  { id: 'agrigento', kind: 'landmark', region: 'sicily', x: 945, y: 505, r: 54, line: 'italy.landmark.agrigento' },
  // 3 customs & traditions (2 mainland, 1 Sicilian)
  { id: 'passeggiata', kind: 'tradition', region: 'mainland', x: 245, y: 635, r: 46, line: 'italy.tradition.passeggiata' },
  { id: 'befana', kind: 'tradition', region: 'mainland', x: 485, y: 655, r: 46, line: 'italy.tradition.befana' },
  { id: 'carretto', kind: 'tradition', region: 'sicily', x: 770, y: 640, r: 46, line: 'italy.tradition.carretto' },
];

export const ITALY_LANDMARK_IDS: readonly string[] = ITALY_SPOTS.filter((s) => s.kind === 'landmark').map((s) => s.id);

export const ITALY_SICILY_SPOT_IDS: readonly string[] = ITALY_SPOTS.filter((s) => s.region === 'sicily').map((s) => s.id);

export const ITALY_LINES: readonly string[] = [
  'italy.arrive',
  'italy.all-done',
  ...ITALY_SPOTS.map((s) => s.line),
];

export interface ItalyDiscovery {
  visit(id: string): { newlyCompleted: boolean; visitedCount: number; totalLandmarks: number };
  visited(): ReadonlySet<string>;
}

/** Tracks which landmarks the child has tapped in this visit. */
export function createItalyDiscovery(): ItalyDiscovery {
  const seen = new Set<string>();
  let completed = false;
  const landmarkSet = new Set(ITALY_LANDMARK_IDS);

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
