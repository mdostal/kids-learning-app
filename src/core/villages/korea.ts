/**
 * Korean village (PANT-1822): landmarks and customs.
 * Pure data and layout — no Phaser. Every spoken fact is sourced in docs/sources.md.
 */

export type KoreaSpotKind = 'landmark' | 'tradition' | 'food';

export interface KoreaSpot {
  id: string;
  kind: KoreaSpotKind;
  x: number;
  y: number;
  r: number;
  line: string;
}

export const KOREA_VILLAGE = {
  page: { x: 590, y: 410, width: 1080, height: 700 },
  /** Close button sits below the top bar so the always-on HUD does not cover it. */
  close: { x: 1106, y: 160 },
  /** Flag banner, top-left of the village page. */
  flag: { x: 120, y: 130, width: 108, height: 72 },
  /** Minimum centre-to-centre gap between interactive spots (band B). */
  minGap: 100,
  /** Starting perch for our original little crane. */
  birdStart: { x: 590, y: 400 },
} as const;

/**
 * Five real Korean landmarks placed in a staggered, non-grid neighbourhood,
 * plus three customs and a food plate.
 */
export const KOREA_SPOTS: readonly KoreaSpot[] = [
  { id: 'food', kind: 'food', x: 345, y: 164, r: 42, line: 'korea.food' },
  { id: 'gyeongbokgung', kind: 'landmark', x: 215, y: 345, r: 54, line: 'korea.landmark.gyeongbokgung' },
  { id: 'hanok-village', kind: 'landmark', x: 465, y: 285, r: 54, line: 'korea.landmark.hanok-village' },
  { id: 'bulguksa', kind: 'landmark', x: 735, y: 295, r: 54, line: 'korea.landmark.bulguksa' },
  { id: 'hwaseong', kind: 'landmark', x: 950, y: 395, r: 54, line: 'korea.landmark.hwaseong' },
  { id: 'jeju', kind: 'landmark', x: 245, y: 565, r: 54, line: 'korea.landmark.jeju' },
  { id: 'ondol', kind: 'tradition', x: 490, y: 650, r: 46, line: 'korea.tradition.ondol' },
  { id: 'hangul', kind: 'tradition', x: 715, y: 668, r: 46, line: 'korea.tradition.hangul' },
  { id: 'chuseok', kind: 'tradition', x: 935, y: 652, r: 46, line: 'korea.tradition.chuseok' },
];

export const KOREA_LANDMARK_IDS: readonly string[] = KOREA_SPOTS.filter((s) => s.kind === 'landmark').map((s) => s.id);

export const KOREA_LINES: readonly string[] = [
  'korea.arrive',
  'korea.all-done',
  ...KOREA_SPOTS.map((s) => s.line),
];

export interface KoreaDiscovery {
  visit(id: string): { newlyCompleted: boolean; visitedCount: number; totalLandmarks: number };
  visited(): ReadonlySet<string>;
}

/** Tracks which landmarks the child has tapped in this visit. */
export function createKoreaDiscovery(): KoreaDiscovery {
  const seen = new Set<string>();
  let completed = false;
  const landmarkSet = new Set(KOREA_LANDMARK_IDS);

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
