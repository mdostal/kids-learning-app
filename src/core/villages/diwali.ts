/**
 * Diwali area (PANT-1819): a small holiday neighbourhood, not a copy of a city.
 * Pure data and layout — no Phaser. Every spoken fact is sourced in docs/sources.md.
 * Religious practice is described, never scored.
 */

export type DiwaliSpotKind = 'landmark' | 'food' | 'game';

export interface DiwaliSpot {
  id: string;
  kind: DiwaliSpotKind;
  x: number;
  y: number;
  r: number;
  line: string;
}

export const DIWALI_VILLAGE = {
  page: { x: 590, y: 410, width: 1080, height: 700 },
  close: { x: 1106, y: 160 },
  flag: { x: 120, y: 130, width: 108, height: 72 },
  minGap: 100,
  foxStart: { x: 590, y: 400 },
} as const;

/**
 * Four landmarks, a sweets plate, and three games, staggered so they do not line up.
 */
export const DIWALI_SPOTS: readonly DiwaliSpot[] = [
  { id: 'sweets', kind: 'food', x: 325, y: 162, r: 42, line: 'diwali.food' },
  { id: 'diyas', kind: 'landmark', x: 220, y: 335, r: 54, line: 'diwali.landmark.diyas' },
  { id: 'rangoli', kind: 'landmark', x: 485, y: 275, r: 54, line: 'diwali.landmark.rangoli' },
  { id: 'mandir', kind: 'landmark', x: 765, y: 285, r: 54, line: 'diwali.landmark.mandir' },
  { id: 'home', kind: 'landmark', x: 975, y: 405, r: 54, line: 'diwali.landmark.home' },
  { id: 'count', kind: 'game', x: 265, y: 575, r: 46, line: 'diwali.game.count' },
  { id: 'match', kind: 'game', x: 535, y: 615, r: 46, line: 'diwali.game.match' },
  { id: 'share', kind: 'game', x: 815, y: 585, r: 46, line: 'diwali.game.share' },
];

export const DIWALI_LANDMARK_IDS: readonly string[] = DIWALI_SPOTS.filter((s) => s.kind === 'landmark').map((s) => s.id);

export const DIWALI_LINES: readonly string[] = [
  'diwali.arrive',
  'diwali.all-done',
  'diwali.game.count-done',
  'diwali.game.match-done',
  'diwali.game.share-done',
  'diwali.game.try',
  ...DIWALI_SPOTS.map((s) => s.line),
];

/** Fixed rounds so the spoken line always matches what is on screen. */
export const DIWALI_ROUNDS = {
  count: { lamps: 3, choices: [1, 2, 3, 4, 5] as const },
  match: { shown: 0, options: [0, 1, 2] as const },
  share: { want: 3 },
} as const;

export const DIWALI_GAME_LAYOUT = {
  count: [
    { n: 1, x: 250, y: 430 },
    { n: 2, x: 360, y: 430 },
    { n: 3, x: 470, y: 430 },
    { n: 4, x: 580, y: 430 },
    { n: 5, x: 690, y: 430 },
  ],
  match: [
    { n: 0, x: 360, y: 430 },
    { n: 1, x: 520, y: 430 },
    { n: 2, x: 680, y: 430 },
  ],
  share: { x: 520, y: 430, r: 48 },
} as const;

export function countPick(pick: number): boolean {
  return pick === DIWALI_ROUNDS.count.lamps;
}

export function matchPick(pick: number): boolean {
  return pick === DIWALI_ROUNDS.match.shown;
}

export function shareTap(have: number): { have: number; done: boolean } {
  const next = Math.min(have + 1, DIWALI_ROUNDS.share.want);
  return { have: next, done: next === DIWALI_ROUNDS.share.want };
}

export interface DiwaliDiscovery {
  visit(id: string): { newlyCompleted: boolean; visitedCount: number; totalLandmarks: number };
  visited(): ReadonlySet<string>;
}

export function createDiwaliDiscovery(): DiwaliDiscovery {
  const seen = new Set<string>();
  let completed = false;
  const landmarkSet = new Set(DIWALI_LANDMARK_IDS);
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
