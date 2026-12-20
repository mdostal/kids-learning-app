/**
 * Today's path, planned (triage t-035): the 3 to 5 stops a child sees when
 * they tap the lantern, chosen at the start of a path and kept until it ends.
 *
 * Before, the path showed only "the next game", picked one at a time. For a
 * new child on the default mix that pick was always a letters game: reading
 * has the biggest share of the mix, so it won turn 1, the engine then holds a
 * subject for 2 or 3 turns before it switches, and ties go to the
 * alphabetically first key (`letters/...`). The child tapped the lantern and
 * saw one big Letters game with a play button, and nothing to say why.
 *
 * Now the whole path is planned at once, still by the same engine
 * (selectNextActivity: the grown-ups' preset, the child's band, their skills),
 * with three rules on top so the stops are varied:
 * - every subject in the preset gets a stop before one comes round again, then
 *   the one furthest under its share of the mix;
 * - the subject that leads takes turns day by day, so the path does not always
 *   open on letters;
 * - a stop goes to a place not used yet on the path, then to a kind of game
 *   not used yet, when the preset has one at the child's level.
 * Pure: no Phaser, no DOM, no clock of its own, never Math.random().
 */

import { selectNextActivity, unlockedRungFor, type SelectionContext } from './learningEngine';
import {
  bandStartingRung,
  findPreset,
  isEligibleForPreset,
  learningCatalog,
  type LearningNode,
  type LearningSubject,
} from './learningGraph';

/** What the planner needs from the engine's context (the rest it fills in stop by stop). */
export type PlanContext = Omit<SelectionContext, 'subjectBias' | 'excludeKeys' | 'remainingMs' | 'recoveryActive'>;

const MAX_RECENT = 8;
const DAY_MS = 86_400_000;

const pad = (n: number): string => String(n).padStart(2, '0');

/** The day a path belongs to: the device's own date, e.g. "2026-12-19". */
export function dayKey(nowMs: number): string {
  const d = new Date(nowMs);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Days since 1970 by the device's own date (for taking turns day by day). */
function dayNumber(nowMs: number): number {
  const d = new Date(nowMs);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}

/** The subjects the preset has games for (in the preset's order), and which one leads on this day. */
export function pathSubjects(ctx: Pick<PlanContext, 'presetId' | 'child' | 'nowMs'>): { subjects: LearningSubject[]; lead: LearningSubject | null } {
  const preset = findPreset(ctx.presetId);
  const pool = learningCatalog().filter((n) => n.tier !== 'breather' && isEligibleForPreset(n, preset, ctx.child.style));
  const subjects = preset.subjects.filter((s) => pool.some((n) => n.subject === s));
  return { subjects, lead: subjects.length > 0 ? subjects[dayNumber(ctx.nowMs) % subjects.length]! : null };
}

/** The reading path's home: the Sound Bench in the Reading Cabin (letters world). */
export const READING_PATH_KEY = 'letters/sound-bench';

/**
 * Stops pinned to the front of a new path after the lit ones (design proposal
 * P4, epic reading-path): on Reading Only, the reading path comes first, so a
 * child whose grown-ups chose reading starts on their next stone. Other mixes
 * keep the day's turn-taking (the engine leans towards the bench when a stone
 * is waiting there instead; learningEngine.ts scoreReview).
 */
export function pinnedStops(ctx: Pick<PlanContext, 'presetId' | 'child'>, goal: number, lit: readonly LearningNode[]): LearningNode[] {
  const out = [...lit];
  if (ctx.presetId !== 'read-only' || out.length >= goal) return out;
  const bench = learningCatalog().find((n) => n.key === READING_PATH_KEY);
  if (!bench || out.some((n) => n.key === bench.key) || !isEligibleForPreset(bench, findPreset(ctx.presetId), ctx.child.style)) return out;
  return [...out, bench];
}

/**
 * Plan `goal` stops for today's path. `first` are stops already on it (games
 * that lit stones before the plan was made, or a stop a later feature pins to
 * the front, like the reading path's next stone): they keep their places and
 * count towards the variety rules.
 */
export function planTodaysStops(ctx: PlanContext, goal: number, first: readonly LearningNode[] = []): LearningNode[] {
  const preset = findPreset(ctx.presetId);
  const catalog = learningCatalog();
  const pool = catalog.filter((n) => n.tier !== 'breather' && isEligibleForPreset(n, preset, ctx.child.style));
  const { subjects, lead } = pathSubjects(ctx);
  const baseRung = bandStartingRung(ctx.child.band);

  const stops: LearningNode[] = first.slice(0, goal);
  // The engine's view of the path so far, moved on one stop at a time as if each had been played.
  let recentKeys = [...ctx.recentKeys];
  let recentKinds = [...ctx.recentKinds];
  const counts: Partial<Record<LearningSubject, number>> = { ...ctx.sessionSubjectCounts };
  const lastRung: Partial<Record<LearningSubject, number>> = { ...ctx.lastRungBySubject };
  let lastSubject = ctx.lastSubject;
  let subjectRun = ctx.subjectRun;
  let turnIndex = ctx.turnIndex;
  const take = (n: LearningNode): void => {
    recentKeys = [...recentKeys.filter((k) => k !== n.key), n.key].slice(-MAX_RECENT);
    recentKinds = [...recentKinds, n.gameKind].slice(-MAX_RECENT);
    counts[n.subject] = (counts[n.subject] ?? 0) + 1;
    lastRung[n.subject] = n.rung;
    if (lastSubject === n.subject) subjectRun += 1;
    else {
      lastSubject = n.subject;
      subjectRun = 1;
    }
    turnIndex += 1;
  };
  // Counted on the path only (not the child's whole session), so the mix is the path's own.
  const onPath: Partial<Record<LearningSubject, number>> = {};
  for (const n of stops) {
    take(n);
    onPath[n.subject] = (onPath[n.subject] ?? 0) + 1;
  }

  const unlocked = (s: LearningSubject): number => unlockedRungFor(s, baseRung, ctx.skills, catalog, ctx.ladder, ctx.nowMs);

  /** The subject for the next stop: the day's lead first, then each one not on the path yet, then the one most behind its share. */
  const nextSubject = (): LearningSubject | null => {
    if (subjects.length === 0) return null;
    const start = lead ? subjects.indexOf(lead) : 0;
    const turn = subjects.map((_, i) => subjects[(start + i) % subjects.length]!);
    const missing = turn.find((s) => !onPath[s]);
    if (missing) return missing;
    const next = stops.length + 1;
    let best = turn[0]!;
    let bestGap = -Infinity;
    for (const s of turn) {
      const gap = (preset.weights[s] ?? 0) * next - (onPath[s] ?? 0);
      if (gap > bestGap + 1e-9) {
        best = s;
        bestGap = gap;
      }
    }
    return best;
  };

  while (stops.length < goal) {
    const subject = nextSubject();
    const usedKeys = new Set(stops.map((n) => n.key));
    const usedWorlds = new Set(stops.map((n) => n.worldId));
    const usedKinds = new Set(stops.map((n) => n.gameKind));
    const offSubject = (n: LearningNode) => subject !== null && n.subject !== subject;
    // From the strictest wish to none: each step keeps a stop off the path when the preset still has a game at the child's level without it.
    const rules: ((n: LearningNode) => boolean)[] = [
      (n) => usedKeys.has(n.key) || offSubject(n) || usedWorlds.has(n.worldId) || usedKinds.has(n.gameKind),
      (n) => usedKeys.has(n.key) || offSubject(n) || usedWorlds.has(n.worldId),
      (n) => usedKeys.has(n.key) || offSubject(n) || usedKinds.has(n.gameKind),
      (n) => usedKeys.has(n.key) || offSubject(n),
      (n) => usedKeys.has(n.key),
      () => false,
    ];
    let pick: LearningNode | null = null;
    for (const skip of rules) {
      const left = pool.filter((n) => !skip(n) && n.rung <= unlocked(n.subject));
      if (left.length === 0) continue;
      const res = selectNextActivity({
        ...ctx,
        recentKeys,
        recentKinds,
        sessionSubjectCounts: counts,
        lastSubject,
        subjectRun,
        lastRungBySubject: lastRung,
        turnIndex,
        recoveryActive: false,
        subjectBias: null,
        remainingMs: null,
        excludeKeys: pool.filter(skip).map((n) => n.key),
      });
      if (!skip(res.pick.node)) {
        pick = res.pick.node;
        break;
      }
    }
    // A preset with no games at all (never in the app): the engine's own fallback, so the path still has stones.
    pick ??= selectNextActivity({ ...ctx, recoveryActive: false, subjectBias: null, remainingMs: null, excludeKeys: [...usedKeys] }).pick.node;
    stops.push(pick);
    take(pick);
    onPath[pick.subject] = (onPath[pick.subject] ?? 0) + 1;
  }
  return stops;
}
