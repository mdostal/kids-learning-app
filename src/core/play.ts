/**
 * Play: a third way to play, defined once per engine family (PANT-2148).
 * Every game kind maps to one rule. Play has no wrong-answer pressure; the
 * child still earns the star by finishing. The answer is shown on the third
 * wrong try, as in Easy and Hard (WRONGS_BEFORE_SHOW in activities/rules.ts;
 * founder, 2026-12-25: fast wrong taps in Play lit the answer at once).
 */

import { GAME_KINDS, gameKind, type GameKind } from './gameList';
import type { ActivityKind } from './worlds';

/** The engine families Play is defined for. One rule covers every kind in the family. */
export const PLAY_FAMILIES = ['choice', 'trace', 'hunt', 'make', 'music'] as const;
export type PlayFamily = (typeof PLAY_FAMILIES)[number];

export interface PlayRule {
  family: PlayFamily;
  /** Hints stay on. */
  hintsAlways: boolean;
  /** The glow shows after the first wrong tap. No family does this now: see the header. */
  glowAfterFirstWrong: boolean;
  /** A round never ends because an answer was wrong. */
  neverFail: boolean;
  /** The model stays on the page; strokes are not scored. */
  modelAlwaysVisible: boolean;
  noStrokeScore: boolean;
  /** Everything findable glows gently. */
  glowFindables: boolean;
  /** The checklist can be ignored. */
  checklistOptional: boolean;
  /** Goal prompts stay hidden. */
  hideGoals: boolean;
  /** The instrument is free to play. */
  freeInstrument: boolean;
  /** Copy-the-tune targets can be skipped. */
  copyTargetsOptional: boolean;
}

const choice: PlayRule = {
  family: 'choice',
  hintsAlways: true,
  glowAfterFirstWrong: false,
  neverFail: true,
  modelAlwaysVisible: false,
  noStrokeScore: false,
  glowFindables: false,
  checklistOptional: false,
  hideGoals: false,
  freeInstrument: false,
  copyTargetsOptional: false,
};

const trace: PlayRule = {
  family: 'trace',
  hintsAlways: true,
  glowAfterFirstWrong: false,
  neverFail: true,
  modelAlwaysVisible: true,
  noStrokeScore: true,
  glowFindables: false,
  checklistOptional: false,
  hideGoals: false,
  freeInstrument: false,
  copyTargetsOptional: false,
};

const hunt: PlayRule = {
  family: 'hunt',
  hintsAlways: true,
  glowAfterFirstWrong: false,
  neverFail: true,
  modelAlwaysVisible: false,
  noStrokeScore: false,
  glowFindables: true,
  checklistOptional: true,
  hideGoals: false,
  freeInstrument: false,
  copyTargetsOptional: false,
};

const make: PlayRule = {
  family: 'make',
  hintsAlways: false,
  glowAfterFirstWrong: false,
  neverFail: true,
  modelAlwaysVisible: false,
  noStrokeScore: false,
  glowFindables: false,
  checklistOptional: false,
  hideGoals: true,
  freeInstrument: false,
  copyTargetsOptional: false,
};

const music: PlayRule = {
  family: 'music',
  hintsAlways: false,
  glowAfterFirstWrong: false,
  neverFail: true,
  modelAlwaysVisible: false,
  noStrokeScore: false,
  glowFindables: false,
  checklistOptional: false,
  hideGoals: false,
  freeInstrument: true,
  copyTargetsOptional: true,
};

/** Which Play family each game kind belongs to. */
export const KIND_PLAY: Readonly<Record<GameKind, PlayFamily>> = {
  letters: 'choice',
  phonics: 'choice',
  spell: 'choice',
  read: 'choice',
  count: 'choice',
  numbers: 'choice',
  add: 'choice',
  money: 'choice',
  measure: 'choice',
  shapes: 'choice',
  patterns: 'choice',
  sort: 'choice',
  match: 'choice',
  trace: 'trace',
  hunt: 'hunt',
  build: 'make',
  art: 'make',
  puzzle: 'make',
  music: 'music',
  calm: 'music',
};

const RULES: Record<PlayFamily, PlayRule> = { choice, trace, hunt, make, music };

export function playFamily(kind: GameKind): PlayFamily {
  return KIND_PLAY[kind];
}

export function playRule(kind: GameKind | ActivityKind): PlayRule {
  const game = (GAME_KINDS as readonly string[]).includes(kind) ? (kind as GameKind) : gameKind(kind as ActivityKind);
  return RULES[playFamily(game)];
}

/** Every game kind has a Play rule (held by the unit test). */
export function playKinds(): readonly GameKind[] {
  return GAME_KINDS;
}
