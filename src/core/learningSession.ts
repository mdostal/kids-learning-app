/**
 * Isolated per-child Adaptive Learning Session store (`kla.adaptive.v1`).
 *
 * Strictly device-only (localStorage), zero network, and completely isolated
 * from `kla.progress` (`PROGRESS_VERSION = 2` is never modified).
 * Handles:
 * - Recording unified `ACTIVITY_CLOSED` telemetry into BKT + Ebbinghaus state
 * - Frustration detection & confidence recovery state
 * - Stepping-stone chapter progress & Cozy Shop keepsake rewards
 * - Parent Area Mastery & "Why this game next?" explainability snapshots
 * - Clean `forget(childId)` when a child is deleted or reset
 */

import type { LadderRecord } from './activities/letters/phonemeLadder';
import {
  selectNextActivity,
  type ChallengePace,
  type ScoredCandidate,
  type SelectionResult,
} from './learningEngine';
import {
  findLearningNode,
  findPreset,
  learningCatalog,
  type LearningNode,
  type LearningPresetId,
  type LearningSubject,
} from './learningGraph';
import {
  backfillSkillMastery,
  effectiveMastery,
  masteryBand,
  updateBkt,
  type MasteryBand,
  type SkillMastery,
} from './masteryModel';
import { activityKey, type Child, type RoundResult } from './progress';
import { SKILLS } from './skills';
import type { KeyValueStore } from './sound';
import { dayKey, pinnedStops, planTodaysStops } from './todaysPath';
import type { ActivityKind } from './worlds';

export const ADAPTIVE_STORAGE_KEY = 'kla.adaptive.v1';

/** Unified telemetry payload emitted by ActivityScene on both win and early close. */
export interface ActivityClosed {
  readonly worldId: string;
  readonly activityId: string;
  readonly kind: ActivityKind;
  readonly earned: boolean;
  readonly durationMs: number;
  readonly rounds: readonly RoundResult[];
  readonly firstCount: number;
  readonly hintCount: number;
  readonly glowCount: number;
  readonly fromTrail?: boolean;
  /**
   * False when the sitting was not recorded (a question that is only a sound, put with the sound
   * off: src/core/listen.ts). Its rounds were guesses, so they teach the model nothing: no skill
   * moves and nothing is read as a struggle. Missing means recorded.
   */
  readonly recorded?: boolean;
}

export type TrailSessionMinutes = 0 | 5 | 10 | 15;

export interface AdaptiveConfig {
  presetId: LearningPresetId;
  sessionMinutes: TrailSessionMinutes;
  pace: ChallengePace;
  calmBreaks: boolean;
}

export interface ChildAdaptiveState {
  skills: Record<string, SkillMastery>;
  recentKeys: string[];
  recentKinds: string[];
  sessionSubjectCounts: Partial<Record<LearningSubject, number>>;
  lastSubject: LearningSubject | null;
  subjectRun: number;
  lastRungBySubject: Partial<Record<LearningSubject, number>>;
  lastFirstTryRate: number | null;
  struggleStreak: number;
  recoveryActive: boolean;
  turnIndex: number;
  stonesDone: number;
  /** The games that lit this chapter's stones, in order, so a done stone keeps its picture. */
  stoneGames: TrailStoneGame[];
  totalTrailWins: number;
  /** Today's path: the stops planned for this chapter (src/core/todaysPath.ts), or null until it is first looked at. */
  path: TrailPlan | null;
  config: AdaptiveConfig;
}

/** Today's path as planned: its stops in order, which are done, and what it was planned for. */
export interface TrailPlan {
  /** The device's date it was planned on (dayKey). */
  readonly day: string;
  readonly presetId: LearningPresetId;
  readonly goal: number;
  /** The stops' activity keys, in the lantern's order. */
  keys: string[];
  /** The keys of the stops a star was won on. */
  done: string[];
  /** The child has opened the path since it was planned (the lantern stops glowing). */
  seen: boolean;
}

/** Today's path for the sheet: its stops, which are done, and the one the lantern points to. */
export interface TodaysPath {
  readonly stops: readonly LearningNode[];
  readonly done: ReadonlySet<string>;
  /** The first stop not done yet (the lantern's pick), or null when every stop has its star. */
  readonly next: LearningNode | null;
  readonly goal: number;
  /** The child hasn't opened this path yet. */
  readonly fresh: boolean;
}

/** A game that lit a stone on today's path: enough to find its sticker picture. */
export interface TrailStoneGame {
  readonly worldId: string;
  readonly kind: ActivityKind;
}

export interface SkillSummaryRow {
  readonly skillId: string;
  readonly label: string;
  readonly subject: LearningSubject;
  readonly band: MasteryBand;
  readonly pEff: number;
  readonly observations: number;
}

export interface ParentAdaptiveSummary {
  readonly masteredCount: number;
  readonly steadyCount: number;
  readonly buildingCount: number;
  readonly dueReviewCount: number;
  readonly totalTrailWins: number;
  readonly topSkills: readonly SkillSummaryRow[];
  readonly nextRecommendation: SelectionResult;
}

const MAX_RECENT = 8;
/** The most stones a chapter has (a 15-minute path). */
const MAX_STONES = 5;

export function defaultAdaptiveConfig(): AdaptiveConfig {
  return {
    presetId: 'auto-mix',
    sessionMinutes: 10,
    pace: 'balanced',
    calmBreaks: true,
  };
}

export function freshChildAdaptive(): ChildAdaptiveState {
  return {
    skills: {},
    recentKeys: [],
    recentKinds: [],
    sessionSubjectCounts: {},
    lastSubject: null,
    subjectRun: 0,
    lastRungBySubject: {},
    lastFirstTryRate: null,
    struggleStreak: 0,
    recoveryActive: false,
    turnIndex: 0,
    stonesDone: 0,
    stoneGames: [],
    totalTrailWins: 0,
    path: null,
    config: defaultAdaptiveConfig(),
  };
}

/** Number of stepping stones in one Trail chapter for a given session budget. */
export function stonesPerChapter(minutes: TrailSessionMinutes): number {
  if (minutes === 5) return 3;
  if (minutes === 15) return 5;
  return 4;
}

/** A saved plan, or null when it is missing or not the shape this build writes (it is planned again). */
function validPlan(v: unknown): TrailPlan | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Partial<TrailPlan>;
  const strings = (a: unknown): a is string[] => Array.isArray(a) && a.every((k) => typeof k === 'string');
  if (typeof p.day !== 'string' || typeof p.presetId !== 'string' || typeof p.goal !== 'number' || !strings(p.keys) || !strings(p.done)) return null;
  return { day: p.day, presetId: findPreset(p.presetId).id, goal: p.goal, keys: [...p.keys], done: p.done.filter((k) => p.keys!.includes(k)), seen: p.seen === true };
}

export class LearningSessionStore {
  private data: Record<string, ChildAdaptiveState> = {};

  constructor(private readonly store: KeyValueStore | null = null) {
    this.data = this.load();
  }

  /** Ensure a child's adaptive state exists and has lazy-backfilled BKT priors from Progress. */
  ensureChild(child: Child, ladder: LadderRecord | undefined, nowMs = Date.now()): ChildAdaptiveState {
    let st = this.data[child.id];
    if (!st) {
      st = freshChildAdaptive();
      this.data[child.id] = st;
    }
    const merged = backfillSkillMastery(st.skills, child, ladder, nowMs);
    if (Object.keys(merged).length !== Object.keys(st.skills).length) {
      st.skills = merged;
      this.save();
    }
    return st;
  }

  getConfig(childId: string): AdaptiveConfig {
    return { ...(this.data[childId]?.config ?? defaultAdaptiveConfig()) };
  }

  setConfig(childId: string, patch: Partial<AdaptiveConfig>): AdaptiveConfig {
    const st = this.data[childId] ?? freshChildAdaptive();
    this.data[childId] = st;
    if (patch.presetId !== undefined) st.config.presetId = findPreset(patch.presetId).id;
    if (patch.sessionMinutes !== undefined && ([0, 5, 10, 15] as readonly number[]).includes(patch.sessionMinutes)) {
      st.config.sessionMinutes = patch.sessionMinutes;
    }
    if (patch.pace !== undefined && (patch.pace === 'gentle' || patch.pace === 'balanced' || patch.pace === 'stretch')) {
      st.config.pace = patch.pace;
    }
    if (patch.calmBreaks !== undefined) st.config.calmBreaks = Boolean(patch.calmBreaks);
    this.save();
    return { ...st.config };
  }

  /** Start a fresh stepping-stone chapter while preserving long-term BKT mastery. */
  startNewChapter(childId: string): void {
    const st = this.data[childId];
    if (!st) return;
    st.stonesDone = 0;
    st.stoneGames = [];
    st.turnIndex = 0;
    st.sessionSubjectCounts = {};
    st.subjectRun = 0;
    st.lastSubject = null;
    st.struggleStreak = 0;
    st.recoveryActive = false;
    st.path = null;
    this.save();
  }

  /**
   * Today's path for a child: the plan kept for this chapter, or a new one when
   * there is none yet, when the grown-ups changed the mix or its length, or when
   * it is a new day and no stop on it is done yet. Planning never starts a game.
   */
  todaysPath(child: Child, ladder: LadderRecord | undefined, opts: { nowMs?: number; presetOverride?: LearningPresetId } = {}): TodaysPath {
    const nowMs = opts.nowMs ?? Date.now();
    const st = this.ensureChild(child, ladder, nowMs);
    const presetId = opts.presetOverride ?? st.config.presetId;
    const goal = stonesPerChapter(st.config.sessionMinutes);
    if (this.planIsStale(st, presetId, goal, nowMs)) {
      st.path = this.makePlan(child, st, ladder, presetId, goal, nowMs);
      this.save();
    }
    const plan = st.path!;
    const stops = plan.keys.map((k) => findLearningNode(k)!);
    const done = new Set(plan.done);
    return { stops, done, next: stops.find((n) => !done.has(n.key)) ?? null, goal, fresh: !plan.seen };
  }

  /** The child opened today's path: the lantern on the map stops glowing until the next new path. */
  markPathSeen(childId: string): void {
    const plan = this.data[childId]?.path;
    if (!plan || plan.seen) return;
    plan.seen = true;
    this.save();
  }

  /** Whether opening today's path would show the child something new (a path they haven't seen): the lantern's glow. */
  pathIsNew(childId: string, nowMs = Date.now()): boolean {
    const st = this.data[childId];
    if (!st) return true;
    return this.planIsStale(st, st.config.presetId, stonesPerChapter(st.config.sessionMinutes), nowMs) || !st.path!.seen;
  }

  private planIsStale(st: ChildAdaptiveState, presetId: LearningPresetId, goal: number, nowMs: number): boolean {
    const plan = st.path;
    if (!plan) return true;
    if (plan.presetId !== presetId || plan.goal !== goal || plan.keys.length !== goal) return true;
    if (plan.keys.some((k) => !findLearningNode(k))) return true;
    return plan.day !== dayKey(nowMs) && plan.done.length === 0;
  }

  private makePlan(child: Child, st: ChildAdaptiveState, ladder: LadderRecord | undefined, presetId: LearningPresetId, goal: number, nowMs: number): TrailPlan {
    // Stones lit before this plan (an older save, or a new mix mid-path) stay lit, as the path's first stops.
    const lit = Math.min(goal, st.stonesDone);
    const catalog = learningCatalog();
    const first = st.stoneGames
      .slice(-lit)
      .map((g) => catalog.find((n) => n.worldId === g.worldId && n.kind === g.kind))
      .filter((n): n is LearningNode => n !== undefined)
      .filter((n, i, all) => all.findIndex((m) => m.key === n.key) === i);
    // Reading Only: the reading path's bench is the next stop after the lit ones (P4). Only when every lit
    // stone has its own stop: the first `lit` stops are marked done below, and the bench must not be one of them.
    const front = first.length >= lit ? pinnedStops({ presetId, child }, goal, first) : first;
    const stops = planTodaysStops(
      {
        child,
        skills: st.skills,
        presetId,
        nowMs,
        ladder,
        recentKeys: st.recentKeys,
        recentKinds: st.recentKinds,
        sessionSubjectCounts: st.sessionSubjectCounts,
        lastSubject: st.lastSubject,
        subjectRun: st.subjectRun,
        lastRungBySubject: st.lastRungBySubject,
        lastFirstTryRate: st.lastFirstTryRate,
        calmBreaks: st.config.calmBreaks,
        pace: st.config.pace,
        turnIndex: st.turnIndex,
      },
      goal,
      front,
    );
    const keys = stops.map((n) => n.key);
    return { day: dayKey(nowMs), presetId, goal, keys, done: keys.slice(0, lit), seen: false };
  }

  /**
   * A star won on today's path: its stop is done. A game that isn't on the plan
   * (a path locked by a grown-up, an older save) takes the first stop not done.
   * Returns false when the stop was already done, so a replay lights no new stone.
   */
  private markStop(st: ChildAdaptiveState, key: string): boolean {
    const plan = st.path;
    if (!plan) return true;
    if (plan.done.includes(key)) return false;
    if (!plan.keys.includes(key)) {
      const free = plan.keys.findIndex((k) => !plan.done.includes(k));
      if (free < 0) return true;
      plan.keys[free] = key;
    }
    plan.done.push(key);
    return true;
  }

  /** Record the outcome of any played activity (win or early close) into BKT + session telemetry. */
  recordClosed(
    child: Child,
    closed: ActivityClosed,
    ladder: LadderRecord | undefined,
    inTrail: boolean,
    nowMs = Date.now(),
  ): { chapterCompleted: boolean; struggled: boolean } {
    const st = this.ensureChild(child, ladder, nowMs);
    const key = activityKey(closed.worldId, closed.activityId);
    const node = findLearningNode(key);

    // Update recent lists
    st.recentKeys = [...st.recentKeys.filter((k) => k !== key), key].slice(-MAX_RECENT);
    if (node) {
      st.recentKinds = [...st.recentKinds, node.gameKind].slice(-MAX_RECENT);
      if (node.tier !== 'breather') {
        st.sessionSubjectCounts[node.subject] = (st.sessionSubjectCounts[node.subject] ?? 0) + 1;
        if (st.lastSubject === node.subject) st.subjectRun += 1;
        else {
          st.lastSubject = node.subject;
          st.subjectRun = 1;
        }
        st.lastRungBySubject[node.subject] = node.rung;
      }
    }

    // A sitting that was not recorded was played (the lists above) but judged nothing: the star and
    // the trail's stone are hers, and her skills, first-try rate and struggle count stay as they were.
    const judged = closed.recorded !== false;

    // Update BKT mastery for non-breather games
    const totalRounds = closed.rounds.length;
    const firstTryRate = totalRounds > 0 ? closed.firstCount / totalRounds : closed.earned ? 1 : 0.4;
    const glowRate = totalRounds > 0 ? closed.glowCount / totalRounds : 0;

    if (judged && node && node.tier !== 'breather') {
      const outcomes: readonly RoundResult[] =
        totalRounds > 0 ? closed.rounds : closed.earned ? ['first'] : closed.durationMs >= 10_000 ? ['glow'] : [];
      for (const skillId of node.skills) {
        let cur = st.skills[skillId];
        for (const r of outcomes) {
          cur = updateBkt(cur, r, nowMs);
        }
        if (cur) st.skills[skillId] = cur;
      }
      st.lastFirstTryRate = firstTryRate;
    }

    // Frustration & recovery detection
    const earlyAbandon = !closed.earned && closed.durationMs >= 10_000;
    const struggled =
      judged &&
      node?.tier !== 'breather' &&
      (earlyAbandon || (totalRounds > 0 && (glowRate >= 0.4 || firstTryRate < 0.5)));

    if (node?.tier === 'breather') {
      // A breather resets frustration cleanly
      st.struggleStreak = 0;
      st.recoveryActive = false;
    } else if (struggled) {
      st.struggleStreak += 1;
      if (st.struggleStreak >= 2 || earlyAbandon) st.recoveryActive = true;
    } else if (judged && closed.earned) {
      st.struggleStreak = 0;
      st.recoveryActive = false;
    }

    st.turnIndex += 1;

    let chapterCompleted = false;
    if (inTrail && closed.earned) {
      st.totalTrailWins += 1;
      if (this.markStop(st, key)) {
        st.stonesDone += 1;
        st.stoneGames = [...st.stoneGames, { worldId: closed.worldId, kind: closed.kind }].slice(-MAX_STONES);
        const goal = stonesPerChapter(st.config.sessionMinutes);
        if (st.stonesDone >= goal) {
          chapterCompleted = true;
        }
      }
    }

    this.save();
    return { chapterCompleted, struggled };
  }

  /** Compute the next adaptive recommendation for a child. */
  recommend(
    child: Child,
    ladder: LadderRecord | undefined,
    opts: {
      nowMs?: number;
      subjectBias?: LearningSubject | null;
      excludeKeys?: readonly string[];
      remainingMs?: number | null;
      presetOverride?: LearningPresetId;
    } = {},
  ): SelectionResult {
    const nowMs = opts.nowMs ?? Date.now();
    const st = this.ensureChild(child, ladder, nowMs);
    return selectNextActivity({
      child,
      skills: st.skills,
      presetId: opts.presetOverride ?? st.config.presetId,
      nowMs,
      ladder,
      recentKeys: st.recentKeys,
      recentKinds: st.recentKinds,
      sessionSubjectCounts: st.sessionSubjectCounts,
      lastSubject: st.lastSubject,
      subjectRun: st.subjectRun,
      lastRungBySubject: st.lastRungBySubject,
      lastFirstTryRate: st.lastFirstTryRate,
      recoveryActive: st.recoveryActive,
      calmBreaks: st.config.calmBreaks,
      pace: st.config.pace,
      subjectBias: opts.subjectBias ?? null,
      excludeKeys: opts.excludeKeys,
      remainingMs: opts.remainingMs ?? null,
      turnIndex: st.turnIndex,
    });
  }

  /** Parent Area Mastery & Explainability snapshot. */
  parentSummary(child: Child, ladder: LadderRecord | undefined, nowMs = Date.now()): ParentAdaptiveSummary {
    const st = this.ensureChild(child, ladder, nowMs);
    const skillSubject = new Map<string, LearningSubject>();
    for (const n of learningCatalog()) {
      for (const s of n.skills) {
        if (!skillSubject.has(s)) skillSubject.set(s, n.subject);
      }
    }

    let masteredCount = 0;
    let steadyCount = 0;
    let buildingCount = 0;
    let dueReviewCount = 0;
    const rows: SkillSummaryRow[] = [];

    for (const [skillId, sm] of Object.entries(st.skills)) {
      if (sm.observations <= 0) continue;
      const band = masteryBand(sm, nowMs);
      if (band === 'mastered') masteredCount++;
      else if (band === 'steady') steadyCount++;
      else if (band === 'due-review') dueReviewCount++;
      else if (band === 'building') buildingCount++;
      rows.push({
        skillId,
        label: SKILLS[skillId]?.tag ?? skillId,
        subject: skillSubject.get(skillId) ?? 'read',
        band,
        pEff: effectiveMastery(sm, nowMs),
        observations: sm.observations,
      });
    }

    // Show due-review & building skills first so parents see what's actively growing
    const bandOrder: Record<MasteryBand, number> = { 'due-review': 0, building: 1, steady: 2, mastered: 3, new: 4 };
    rows.sort((a, b) => bandOrder[a.band] - bandOrder[b.band] || b.observations - a.observations);

    const nextRecommendation = this.recommend(child, ladder, { nowMs });

    return {
      masteredCount,
      steadyCount,
      buildingCount,
      dueReviewCount,
      totalTrailWins: st.totalTrailWins,
      topSkills: rows.slice(0, 8),
      nextRecommendation,
    };
  }

  /** Return current stepping-stone progress for a child. */
  chapterProgress(childId: string): { done: number; goal: number; totalWins: number; games: readonly TrailStoneGame[] } {
    const st = this.data[childId];
    const goal = stonesPerChapter(st?.config.sessionMinutes ?? 10);
    const done = Math.min(goal, st?.stonesDone ?? 0);
    return {
      done,
      goal,
      totalWins: st?.totalTrailWins ?? 0,
      // The last `done` games; older saves have a count but fewer games, and those
      // early stones show the plain star (the list lines up with the latest stones).
      games: done > 0 ? (st?.stoneGames ?? []).slice(-done) : [],
    };
  }

  /** Reset a single child's adaptive telemetry (called on child delete or progress reset). */
  forget(childId: string): void {
    if (this.data[childId]) {
      delete this.data[childId];
      this.save();
    }
  }

  /** The saved state was replaced from outside play (a grown-up brought back a copy): read it again. */
  reload(): void {
    this.data = this.load();
  }

  /** Format a top-3 candidate list for plain-text diagnostics. */
  static formatExplain(c: ScoredCandidate): string {
    return `${c.node.name} (${Math.round(c.score)} pts · ZPD ${c.breakdown.zpd}, Rev ${c.breakdown.review}, Subj ${c.breakdown.subject}, Var ${c.breakdown.variety}) — ${c.why}`;
  }

  private load(): Record<string, ChildAdaptiveState> {
    if (!this.store) return {};
    try {
      const raw = this.store.getItem(ADAPTIVE_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const out: Record<string, ChildAdaptiveState> = {};
      for (const [cid, val] of Object.entries(parsed as Record<string, unknown>)) {
        if (!val || typeof val !== 'object') continue;
        const v = val as Partial<ChildAdaptiveState>;
        out[cid] = {
          ...freshChildAdaptive(),
          ...v,
          config: { ...defaultAdaptiveConfig(), ...(v.config ?? {}) },
          skills: v.skills && typeof v.skills === 'object' ? v.skills : {},
          recentKeys: Array.isArray(v.recentKeys) ? v.recentKeys.slice(-MAX_RECENT) : [],
          recentKinds: Array.isArray(v.recentKinds) ? v.recentKinds.slice(-MAX_RECENT) : [],
          sessionSubjectCounts: v.sessionSubjectCounts && typeof v.sessionSubjectCounts === 'object' ? v.sessionSubjectCounts : {},
          lastRungBySubject: v.lastRungBySubject && typeof v.lastRungBySubject === 'object' ? v.lastRungBySubject : {},
          stoneGames: Array.isArray(v.stoneGames)
            ? v.stoneGames.filter((g): g is TrailStoneGame => Boolean(g && typeof g.worldId === 'string' && typeof g.kind === 'string')).slice(-MAX_STONES)
            : [],
          path: validPlan(v.path),
        };
      }
      return out;
    } catch {
      return {};
    }
  }

  private save(): void {
    if (!this.store) return;
    try {
      this.store.setItem(ADAPTIVE_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Storage full or private window: keep in memory.
    }
  }
}
