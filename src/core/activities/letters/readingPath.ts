/**
 * The reading path (epic reading-path, .pHive/epics/reading-path/docs/design-discussion.md):
 * one visible line of stones from sounds to tiny stories, with up to 3 stars
 * on each. Pure data and rules, no Phaser.
 *
 * The path is built from the phonics skill tree (phonemeLadder.ts UNITS). Per
 * unit the stones go Sounds (one or two new sounds each), Blend, Words,
 * Sentences, and from unit 3 a tiny Story: synthetic phonics reads with the
 * sounds as soon as they are taught, so the stages come round with every unit.
 *
 * Stars come from the ladder's own records and are kept at their best (in
 * LadderRecord.path): a later miss never takes one away. A stone opens when
 * the playable stone before it has 2 stars AND its unit is open in the ladder,
 * so the path and the free-play games agree at every unit's edge.
 *
 * Slice 1 plays Sounds stones only; the other stages are drawn and skipped
 * until their slices land (PLAYABLE_STAGES).
 */

import { shuffle, type Rng } from '../rules';
import {
  isKnown,
  isMastered,
  noRepeats,
  REVIEW_EVERY,
  sound,
  SOUNDS,
  unitMastered,
  unitUnlocked,
  UNITS,
  winSounds,
  type LadderRecord,
  type PhonicsUnit,
  type Prompt,
} from './phonemeLadder';

export type Stage = 'sounds' | 'blend' | 'words' | 'sentences' | 'stories';

export const STAGES: readonly Stage[] = ['sounds', 'blend', 'words', 'sentences', 'stories'];

/** What the grown-ups' view calls each stage. */
export const STAGE_LABEL: Readonly<Record<Stage, string>> = {
  sounds: 'Sounds',
  blend: 'Blend',
  words: 'Words',
  sentences: 'Sentences',
  stories: 'Stories',
};

/** One stone on the path. */
export interface PathStep {
  /** "u1-sounds-s-a", "u1-blend", "u3-story". */
  id: string;
  /** Place on the path, from 0. */
  index: number;
  unit: PhonicsUnit;
  stage: Stage;
  /** Sounds stones: the sounds it teaches, in order. Empty for the other stages. */
  sounds: readonly string[];
}

/**
 * The Sounds stones of each unit: one or two new sounds each, in the ladder's
 * order. u5's "ff ll ss" are new spellings of sounds already known. u8 has
 * none: its blends are two known sounds side by side (it has Blend and Words).
 */
export const SOUND_STONES: Readonly<Record<string, readonly (readonly string[])[]>> = {
  u1: [['s', 'a'], ['t', 'p'], ['i', 'n']],
  u2: [['m', 'd'], ['g', 'o']],
  u3: [['c', 'k'], ['ck', 'e']],
  u4: [['u', 'r'], ['h', 'b']],
  u5: [['f', 'l'], ['ff', 'll', 'ss']],
  u6: [['j', 'v'], ['w', 'x'], ['y', 'z'], ['qu']],
  u7: [['sh', 'ch'], ['th', 'ng'], ['wh']],
  u8: [],
  u9: [['ge', 'ce'], ['a_e', 'i_e'], ['o_e', 'u_e'], ['ai', 'ee'], ['oa', 'oo']],
};

/** Tiny stories start at this unit (they need enough words to tell something). */
export const FIRST_STORY_UNIT = 3;

/** Stages that can be played from the board now; the rest are drawn dim and skipped (Blend and Words: slice 2, pathWords.ts). */
export const PLAYABLE_STAGES: ReadonlySet<Stage> = new Set<Stage>(['sounds', 'blend', 'words']);

function buildPath(): PathStep[] {
  const out: PathStep[] = [];
  const add = (unit: PhonicsUnit, stage: Stage, id: string, sounds: readonly string[] = []) =>
    out.push({ id, index: out.length, unit, stage, sounds });
  for (const unit of UNITS) {
    for (const group of SOUND_STONES[unit.id] ?? []) add(unit, 'sounds', `${unit.id}-sounds-${group.join('-')}`, group);
    add(unit, 'blend', `${unit.id}-blend`);
    add(unit, 'words', `${unit.id}-words`);
    add(unit, 'sentences', `${unit.id}-sentences`);
    if (unit.unit >= FIRST_STORY_UNIT) add(unit, 'stories', `${unit.id}-story`);
  }
  return out;
}

/** Every stone, in path order. */
export const PATH: readonly PathStep[] = buildPath();

const STEP_BY_ID = new Map(PATH.map((s) => [s.id, s]));

export function stepById(id: string): PathStep | undefined {
  return STEP_BY_ID.get(id);
}

export const isPlayable = (step: PathStep): boolean => PLAYABLE_STAGES.has(step.stage);

/** What a stone shows: a Sounds stone its letters ("s a", "a-e i-e"). */
export function stepLabel(step: PathStep): string {
  return step.sounds.map((id) => sound(id).grapheme).join(' ');
}

// Stars -------------------------------------------------------------------------

/**
 * A Sounds stone's stars from the ladder's records as they are now (can go down; see starsOf).
 * One: every sound met. Two: every sound right first time in two different sittings, at its first
 * ask of the sitting (isKnown). Three: every sound mastered as well. The second star opens the next stone, so it
 * is not a running total of right answers: a child who tapped at random used to have the Blend stone
 * open by her fourth sitting (games deep dive audit).
 */
export function liveStars(rec: LadderRecord, step: PathStep): number {
  if (step.stage !== 'sounds' || step.sounds.length === 0) return 0;
  const stats = step.sounds.map((id) => rec.sounds[id]);
  if (stats.some((s) => !s || s.attempts === 0)) return 0;
  if (!stats.every((s) => isKnown(s))) return 1;
  return stats.every((s) => isMastered(s)) ? 3 : 2;
}

/** A stone's stars: the best it has reached (saved), never fewer. */
export function starsOf(rec: LadderRecord, step: PathStep): number {
  return Math.max(rec.path?.[step.id] ?? 0, liveStars(rec, step));
}

/**
 * Work out every stone's stars from the records and keep the best in
 * rec.path (unknown ids from an old or broken save are dropped). Returns the
 * stones whose stars went up, for the board's chime.
 */
export function refreshStars(rec: LadderRecord): PathStep[] {
  const before = rec.path ?? {};
  const next: Record<string, number> = {};
  const up: PathStep[] = [];
  for (const step of PATH) {
    const old = before[step.id] ?? 0;
    const now = Math.max(old, liveStars(rec, step));
    if (now > 0) next[step.id] = now;
    if (now > old) up.push(step);
  }
  rec.path = next;
  return up;
}

/** Path stars earned so far, over every stone. */
export function totalStars(rec: LadderRecord): number {
  return PATH.reduce((n, step) => n + starsOf(rec, step), 0);
}

// Opening and the glowing stone -------------------------------------------------

/** Two stars on a stone open the next one. */
export const OPEN_AT = 2;

function previousPlayable(step: PathStep): PathStep | undefined {
  for (let i = step.index - 1; i >= 0; i--) if (isPlayable(PATH[i])) return PATH[i];
  return undefined;
}

/**
 * A stone can be played: its stage is built, its unit is open in the ladder,
 * and the playable stone before has 2 stars. A stone with stars stays open (a
 * save from before a stage was built keeps every stone it had).
 */
export function isOpen(rec: LadderRecord, step: PathStep): boolean {
  if (!isPlayable(step)) return false;
  if (starsOf(rec, step) > 0) return true;
  if (!unitUnlocked(rec, step.unit)) return false;
  const prev = previousPlayable(step);
  return !prev || starsOf(rec, prev) >= OPEN_AT;
}

export function openSteps(rec: LadderRecord): PathStep[] {
  return PATH.filter((s) => isOpen(rec, s));
}

/**
 * The stone the board points to: the first open stone below 2 stars. When
 * there is none (the next unit waits on mastery), the earliest open stone of
 * the latest unit below 3 stars: getting that third star is what opens the
 * next unit. When everything open has 3 stars, the last open stone.
 */
export function glowingStep(rec: LadderRecord): PathStep {
  const open = openSteps(rec);
  const below = open.find((s) => starsOf(rec, s) < OPEN_AT);
  if (below) return below;
  const last = open[open.length - 1] ?? PATH[0];
  return open.find((s) => s.unit === last.unit && starsOf(rec, s) < 3) ?? last;
}

/** True when the glowing stone is waiting on a third star (the next unit needs mastery first). */
export function waitingOnMastery(rec: LadderRecord): boolean {
  const glow = glowingStep(rec);
  return starsOf(rec, glow) >= OPEN_AT && starsOf(rec, glow) < 3 && !unitMastered(rec, glow.unit);
}

/** Stones in view: 2 before the glowing one, it, and 4 after (7, fewer at the ends). */
export const WINDOW = { before: 2, after: 4 } as const;

export function pathWindow(rec: LadderRecord, glow: PathStep = glowingStep(rec)): PathStep[] {
  const size = WINDOW.before + 1 + WINDOW.after;
  const start = Math.max(0, Math.min(glow.index - WINDOW.before, PATH.length - size));
  return PATH.slice(start, start + size);
}

/** Share of each stage's stones at 2 stars or more, for the ribbon (0 to 1). */
export function stageFill(rec: LadderRecord): Record<Stage, number> {
  const out = {} as Record<Stage, number>;
  for (const stage of STAGES) {
    const steps = PATH.filter((s) => s.stage === stage);
    out[stage] = steps.filter((s) => starsOf(rec, s) >= OPEN_AT).length / steps.length;
  }
  return out;
}

// A Sounds sitting --------------------------------------------------------------

/** Prompts in a Sounds sitting, and how often each stone sound is asked. */
export const STEP_SITTING = { size: 6, perSound: 2, perSoundAlone: 3 } as const;

/**
 * A sitting on one Sounds stone (call after the sitting was counted):
 * - with wins to hand (sure sounds from before), each stone sound twice, one
 *   review sound from an earlier unit every REVIEW_EVERY-th sitting, and wins
 *   to fill 6; it opens on a win, so a sitting starts with a success;
 * - with no wins yet (the very first stone), its sounds three times each.
 * The stone's sounds are the stretch; the ladder's easy-win swap still runs.
 */
export function planStepSitting(rec: LadderRecord, rng: Rng, step: PathStep): Prompt[] {
  const mine = new Set(step.sounds);
  const scaffold = (id: string) => (rec.sounds[id]?.consecutiveMisses ?? 0) > 0;
  const wins = shuffle(rng, winSounds(rec).filter((id) => !mine.has(id)));
  const each = wins.length === 0 ? STEP_SITTING.perSoundAlone : STEP_SITTING.perSound;
  const stretch: Prompt[] = [];
  for (let k = 0; k < each; k++) for (const id of step.sounds) stretch.push({ sound: id, kind: 'stretch', scaffold: scaffold(id) });
  const fill: Prompt[] = [];
  const room = Math.max(0, STEP_SITTING.size - stretch.length);
  if (room > 0 && wins.length > 0) {
    const review = UNITS.filter((u) => u.unit < step.unit.unit && unitUnlocked(rec, u))
      .flatMap((u) => u.sounds)
      .filter((id) => !mine.has(id) && isMastered(rec.sounds[id]));
    if (rec.sittings > 0 && rec.sittings % REVIEW_EVERY === 0 && review.length > 0) {
      fill.push({ sound: shuffle(rng, review)[0], kind: 'review', scaffold: false });
    }
    for (let i = 0; fill.length < room; i++) fill.push({ sound: wins[i % wins.length], kind: 'win', scaffold: false });
  }
  if (fill.length === 0) return noRepeats(shuffle(rng, stretch));
  // Open on a win, then spread the stone's sounds among the rest.
  const [first, ...rest] = fill;
  const tail = shuffle(rng, [...rest, ...stretch]);
  return noRepeats([first, ...tail]);
}

/** Sounds a stone's find board may show: the ladder's introduced sounds, the stone's own, and any the child has met in an open unit. */
export function tileSounds(rec: LadderRecord, step: PathStep, introduced: readonly string[]): string[] {
  const met = SOUNDS.map((s) => s.id).filter((id) => (rec.sounds[id]?.attempts ?? 0) > 0 && unitUnlocked(rec, unitOfSound(id)));
  return [...new Set([...introduced, ...step.sounds, ...met])];
}

const UNIT_OF = new Map(UNITS.flatMap((u) => u.sounds.map((id) => [id, u] as const)));
const unitOfSound = (id: string): PhonicsUnit => UNIT_OF.get(id)!;

// The grown-ups' view -----------------------------------------------------------

export interface PathSummary {
  step: PathStep;
  /** 1-based place of the glowing stone. */
  place: number;
  total: number;
  /** Graphemes the child knows (mastered once; never goes back). */
  knows: string[];
  /** Graphemes the child has met but does not know yet. */
  learning: string[];
  stars: number;
}

/** A sound is known once it has been mastered: now, or on a stone that reached 3 stars. */
export function knownSounds(rec: LadderRecord): Set<string> {
  const known = new Set(SOUNDS.map((s) => s.id).filter((id) => isMastered(rec.sounds[id])));
  for (const step of PATH) if (step.stage === 'sounds' && starsOf(rec, step) >= 3) step.sounds.forEach((id) => known.add(id));
  return known;
}

export function pathSummary(rec: LadderRecord): PathSummary {
  const step = glowingStep(rec);
  const known = knownSounds(rec);
  const order = SOUNDS.map((s) => s.id);
  return {
    step,
    place: step.index + 1,
    total: PATH.length,
    knows: order.filter((id) => known.has(id)).map((id) => sound(id).grapheme),
    learning: order.filter((id) => !known.has(id) && (rec.sounds[id]?.attempts ?? 0) > 0).map((id) => sound(id).grapheme),
    stars: totalStars(rec),
  };
}

/** The grown-ups' line: "Reading path: Sounds, stone 3 of 57 (i n). Knows: s, a, t. Learning: p. 7 path stars." */
export function pathLine(sum: PathSummary): string {
  const what = sum.step.stage === 'sounds' ? ` (${stepLabel(sum.step)})` : '';
  const knows = sum.knows.length > 0 ? sum.knows.join(', ') : 'no sounds yet';
  const learning = sum.learning.length > 0 ? ` Learning: ${sum.learning.join(', ')}.` : '';
  const stars = `${sum.stars} path ${sum.stars === 1 ? 'star' : 'stars'}`;
  return `Reading path: ${STAGE_LABEL[sum.step.stage]}, stone ${sum.place} of ${sum.total}${what}. Knows: ${knows}.${learning} ${stars}.`;
}
