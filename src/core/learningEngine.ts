/**
 * Deterministic 5-Factor Adaptive Learning Engine (`selectNextActivity`).
 *
 * Pure TypeScript, zero Math.random(), zero Phaser/DOM imports.
 * Implements Option B from the Adaptive Learning Mode Deep-Dive Plan:
 *   Score(a) = S_ZPD (0..30) + S_review (0..25) + S_subject (0..20)
 *            + S_recovery (0..40) + S_variety (-10..+10)
 *
 * Returns the winning activity AND the top-3 ranked candidates with full
 * itemized score breakdowns and plain-English "Why this game next?" strings
 * for the Parent Area Explainability dashboard.
 */

import { readableWords, type LadderRecord } from './activities/letters/phonemeLadder';
import { glowingStep, isOpen, OPEN_AT, starsOf } from './activities/letters/readingPath';
import {
  bandStartingRung,
  breatherNodes,
  findPreset,
  isEligibleForPreset,
  learningCatalog,
  type LearningNode,
  type LearningPresetId,
  type LearningSubject,
} from './learningGraph';
import { effectiveMastery, reviewUrgency, type SkillMastery } from './masteryModel';
import type { Child } from './progress';
import { SKILLS } from './skills';

export type ChallengePace = 'gentle' | 'balanced' | 'stretch';

export interface ScoreBreakdown {
  readonly zpd: number;
  readonly review: number;
  readonly subject: number;
  readonly recovery: number;
  readonly variety: number;
  readonly total: number;
}

export interface ScoredCandidate {
  readonly node: LearningNode;
  readonly score: number;
  readonly breakdown: ScoreBreakdown;
  /** Expected mastery/success probability (0..1) from BKT + Ebbinghaus decay. */
  readonly pEff: number;
  /** Plain-English explanation shown in Parent Area ("Why Ramble Hollow picks this next"). */
  readonly why: string;
}

export interface SelectionContext {
  readonly child: Child;
  readonly skills: Readonly<Record<string, SkillMastery>>;
  readonly presetId: LearningPresetId;
  readonly nowMs: number;
  readonly ladder?: LadderRecord;
  /** Recently played activity keys (most recent last). */
  readonly recentKeys: readonly string[];
  /** Recently played GameKinds (most recent last). */
  readonly recentKinds: readonly string[];
  /** Count of plays per subject in this session (for catch-up balance). */
  readonly sessionSubjectCounts: Readonly<Partial<Record<LearningSubject, number>>>;
  /** Current subject streak length & subject. */
  readonly lastSubject: LearningSubject | null;
  readonly subjectRun: number;
  /** Last rung played per subject (drives Sound <-> Word & Count <-> Add spiral bridges). */
  readonly lastRungBySubject: Readonly<Partial<Record<LearningSubject, number>>>;
  /** Last outcome's first-try rate (0..1), if any. */
  readonly lastFirstTryRate: number | null;
  /** True when frustration recovery is active (struggleStreak >= 2 or early abandon >= 10s). */
  readonly recoveryActive: boolean;
  /** Whether calming breathers are allowed on frustration recovery. */
  readonly calmBreaks: boolean;
  /** Parent challenge pace tuning. */
  readonly pace: ChallengePace;
  /** Optional 1-tap child steer ("More Reading" / "More Math" / "Another"). */
  readonly subjectBias?: LearningSubject | null;
  /** Keys to skip for this pick (e.g. when child taps "Another"). */
  readonly excludeKeys?: readonly string[];
  /** Remaining timed session ms (null if Open/untimed). */
  readonly remainingMs?: number | null;
  /** Turn counter in this session (0 = Turn 1 warm start). */
  readonly turnIndex: number;
}

export interface SelectionResult {
  readonly pick: ScoredCandidate;
  readonly top3: readonly ScoredCandidate[];
  readonly poolSize: number;
  readonly inRecovery: boolean;
}

/** Expected success probability for a candidate node from BKT + Ebbinghaus decay + rung distance. */
export function expectedSuccess(
  node: LearningNode,
  skills: Readonly<Record<string, SkillMastery>>,
  baseRung: number,
  nowMs: number,
): number {
  if (node.tier === 'breather') return 0.95;
  const primary = node.skills[0];
  const state = primary ? skills[primary] : undefined;
  if (state && state.observations > 0) {
    const pBkt = effectiveMastery(state, nowMs);
    const pEma = 0.7 * state.emaFirstTry + 0.3 * (1 - state.emaGlow);
    return Math.max(0.15, Math.min(0.98, 0.65 * pBkt + 0.35 * pEma));
  }
  // Cold-start prior based on rung relative to child's Band starting rung
  const delta = node.rung - baseRung;
  if (delta <= -1) return 0.88;
  if (delta === 0) return 0.78;
  if (delta === 1) return 0.66;
  return Math.max(0.35, 0.66 - (delta - 1) * 0.14);
}

/** Highest unlocked rung for a subject based on Band + observed rung mastery + Phonics Ladder. */
export function unlockedRungFor(
  subject: LearningSubject,
  baseRung: number,
  skills: Readonly<Record<string, SkillMastery>>,
  catalog: readonly LearningNode[],
  ladder: LadderRecord | undefined,
  nowMs: number,
): number {
  let maxUnlocked = baseRung;
  // Phonics ladder bridge: >= 2 readable words unlocks R2 blending/word reading immediately
  if (subject === 'read' && ladder && readableWords(ladder).length >= 2) {
    maxUnlocked = Math.max(maxUnlocked, 2);
  }

  for (let r = 0; r <= 4; r++) {
    const rungNodes = catalog.filter((n) => n.subject === subject && n.rung === r && n.tier !== 'breather');
    if (rungNodes.length === 0) continue;
    let obsCount = 0;
    let sumPerf = 0;
    for (const n of rungNodes) {
      const s = n.skills[0] ? skills[n.skills[0]] : undefined;
      if (s && s.observations > 0) {
        obsCount++;
        sumPerf += Math.max(s.emaFirstTry, effectiveMastery(s, nowMs));
      }
    }
    if (obsCount > 0 && sumPerf / obsCount >= 0.65) {
      maxUnlocked = Math.max(maxUnlocked, r + 1);
    }
  }
  return maxUnlocked;
}

/** Zone of Proximal Development score (0..30). Sweet spot: 0.70..0.85 (shifted slightly by pace). */
function scoreZpd(pEff: number, pace: ChallengePace): number {
  const low = pace === 'gentle' ? 0.76 : pace === 'stretch' ? 0.62 : 0.70;
  const high = pace === 'gentle' ? 0.90 : pace === 'stretch' ? 0.78 : 0.85;
  if (pEff >= low && pEff <= high) return 30;
  if (pEff < low) {
    // Steep frustration guard below sweet spot
    const drop = (low - pEff) * 95;
    return Math.max(0, Math.round(30 - drop));
  }
  // Gentle floor above sweet spot (mastered skills still valid for warm-up/review)
  const over = (pEff - high) / Math.max(0.05, 1 - high);
  return Math.max(6, Math.round(30 - over * 20));
}

/** Spiral review, Ebbinghaus decay urgency & intra-session Sound<->Word / Count<->Add bridges (0..25). */
function scoreReview(
  node: LearningNode,
  ctx: SelectionContext,
  ladderReadableCount: number,
): { pts: number; reason: string | null } {
  if (node.tier === 'breather') return { pts: 0, reason: null };
  const primary = node.skills[0];
  const state = primary ? ctx.skills[primary] : undefined;

  // 1. Spaced-repetition Ebbinghaus urgency (0..15)
  const urgency = reviewUrgency(state, ctx.nowMs);
  let pts = Math.round(urgency * 15);
  let reason: string | null = urgency >= 0.45 ? 'due for a spaced-repetition refresh' : null;

  // 2. Intra-session Spiral Bridges (0..10)
  const lastRung = ctx.lastRungBySubject[node.subject];
  if (node.subject === 'read' && lastRung !== undefined) {
    if (lastRung === 1 && node.rung === 2 && (ctx.lastFirstTryRate === null || ctx.lastFirstTryRate >= 0.7)) {
      pts += 10;
      reason = 'spirals from letter sounds straight into reading words';
    } else if (lastRung === 2 && node.rung === 1) {
      pts += ctx.lastFirstTryRate !== null && ctx.lastFirstTryRate < 0.75 ? 10 : 7;
      reason = 'reinforces letter sounds after word reading';
    }
  } else if (node.subject === 'math' && lastRung !== undefined) {
    if (lastRung === 0 && node.rung === 1 && (ctx.lastFirstTryRate === null || ctx.lastFirstTryRate >= 0.7)) {
      pts += 9;
      reason = 'bridges counting directly into numerals & ten-frames';
    } else if (lastRung === 1 && node.rung === 3 && (ctx.lastFirstTryRate === null || ctx.lastFirstTryRate >= 0.75)) {
      pts += 8;
      reason = 'steps from ten-frames into adding & number bonds';
    } else if (lastRung >= 2 && node.rung === 1) {
      pts += 7;
      reason = 'spirals back to lock in number sense';
    }
  }

  // 3. Phonics Ladder sync (+5 when child has newly unlocked decodable words or shaky sounds)
  if (node.kind === 'read-reveal' || node.kind === 'slide-sled') {
    if (ladderReadableCount >= 2) pts += 4;
  } else if (node.kind === 'sound-bench' && ctx.ladder) {
    const hasShaky = Object.values(ctx.ladder.sounds).some((s) => s.consecutiveMisses >= 1 || (s.attempts >= 2 && s.firstTryHits / s.attempts < 0.7));
    if (hasShaky) {
      pts += 5;
      if (!reason) reason = 'reviews a phonics sound that needed extra tries';
    }
    // The reading path (epic reading-path, story 6): an open stone still below two stars waits on the bench
    // (not when the bench was one of the last games played: one go a day, not every turn).
    const glow = glowingStep(ctx.ladder);
    if (isOpen(ctx.ladder, glow) && starsOf(ctx.ladder, glow) < OPEN_AT && !ctx.recentKeys.includes(node.key)) {
      pts += READING_PATH_BONUS;
      if (!reason) reason = 'plays the next stone on the reading path';
    }
  }

  return { pts: Math.min(25, pts), reason };
}

/** Review points for the Sound Bench when the child's next reading path stone is waiting there. */
export const READING_PATH_BONUS = 6;

/** Interleaved cross-subject switching (0..20) producing the natural 2-3 Read -> 1-2 Math rhythm. */
function scoreSubject(
  node: LearningNode,
  ctx: SelectionContext,
  presetWeights: Readonly<Partial<Record<LearningSubject, number>>>,
  multiSubject: boolean,
): { pts: number; reason: string | null } {
  // Explicit 1-tap child steer ("More Reading" / "More Math")
  if (ctx.subjectBias) {
    if (node.subject === ctx.subjectBias) return { pts: 20, reason: `matches your "${ctx.subjectBias}" pick` };
    return { pts: 2, reason: null };
  }

  if (!multiSubject) return { pts: 14, reason: null };

  // Catch-up bonus for under-represented subject vs preset target weights
  const totalPlayed = Object.values(ctx.sessionSubjectCounts).reduce((a, b) => a + (b ?? 0), 0);
  const targetShare = presetWeights[node.subject] ?? 0.2;
  const actualShare = totalPlayed > 0 ? (ctx.sessionSubjectCounts[node.subject] ?? 0) / totalPlayed : 0;
  const catchUp = totalPlayed > 0 && actualShare < targetShare ? Math.min(6, Math.round((targetShare - actualShare) * 14)) : 0;

  if (!ctx.lastSubject) {
    // Turn 1: favor highest-weighted subject gently
    return { pts: Math.round(10 + targetShare * 10), reason: null };
  }

  const blockMin = ctx.lastSubject === 'read' ? 2 : 1;
  const blockMax = ctx.lastSubject === 'read' ? 3 : 2;

  if (ctx.subjectRun < blockMin) {
    // Anti-thrash hold: stay in current subject to build flow
    if (node.subject === ctx.lastSubject) return { pts: 18, reason: 'keeps learning flow steady before switching' };
    return { pts: 6 + Math.min(3, catchUp), reason: null };
  }

  if (ctx.subjectRun >= blockMax) {
    // Mandatory interleave: switch to another subject!
    if (node.subject === ctx.lastSubject) return { pts: 0, reason: null };
    return { pts: Math.min(20, 16 + catchUp), reason: `fresh subject switch after ${ctx.subjectRun} ${ctx.lastSubject} turns` };
  }

  // Switch window: either stay or switch smoothly based on catch-up balance
  if (node.subject === ctx.lastSubject) return { pts: 12, reason: null };
  return { pts: Math.min(20, 12 + catchUp), reason: catchUp >= 3 ? `balances session time into ${node.subject}` : null };
}

/** Frustration recovery, warm-start (Turn 1), and end-on-a-win bonus (0..55). */
function scoreRecovery(
  node: LearningNode,
  pEff: number,
  ctx: SelectionContext,
  baseRung: number,
): { pts: number; reason: string | null } {
  if (ctx.recoveryActive) {
    if (node.tier === 'breather' && ctx.calmBreaks) {
      return { pts: 55, reason: 'gentle zero-fail breather after a tough round' };
    }
    if (pEff >= 0.78 && node.rung <= Math.max(0, baseRung)) {
      return { pts: 32, reason: 'confidence-building win one step down' };
    }
    if (pEff < 0.68) {
      return { pts: -24, reason: null };
    }
    return { pts: 8, reason: null };
  }

  // Turn 1 warm start OR final 90s end-on-a-win window
  const endingSoon = ctx.remainingMs !== null && ctx.remainingMs !== undefined && ctx.remainingMs <= 90_000;
  if (ctx.turnIndex === 0 || endingSoon) {
    if (pEff >= 0.76 && pEff <= 0.95) {
      return {
        pts: 10,
        reason: ctx.turnIndex === 0 ? 'confident warm-start pick' : 'great quick win to finish the trail',
      };
    }
  }
  return { pts: 0, reason: null };
}

/** Novelty & mechanic variety (-10..+10). */
function scoreVariety(node: LearningNode, ctx: SelectionContext): number {
  let pts = 0;
  const lastKind = ctx.recentKinds[ctx.recentKinds.length - 1];
  const prevKind = ctx.recentKinds[ctx.recentKinds.length - 2];

  if (!ctx.recentKinds.includes(node.gameKind)) pts += 8;
  if (lastKind && lastKind === node.gameKind) pts -= 10;
  else if (prevKind && prevKind === node.gameKind) pts -= 4;

  if (!ctx.child.done.includes(node.key)) pts += 2;
  return Math.max(-10, Math.min(10, pts));
}

function buildWhy(
  node: LearningNode,
  breakdown: ScoreBreakdown,
  pEff: number,
  reviewReason: string | null,
  subjectReason: string | null,
  recoveryReason: string | null,
): string {
  const skillLabel = node.skills[0] ? (SKILLS[node.skills[0]]?.tag ?? node.skills[0]) : node.subject;
  if (recoveryReason) return `${skillLabel}: ${recoveryReason}.`;
  if (reviewReason) return `${skillLabel}: ${reviewReason}.`;
  if (subjectReason) return `${skillLabel}: ${subjectReason}.`;
  if (breakdown.zpd >= 26) {
    return `${skillLabel}: right in the sweet spot (~${Math.round(pEff * 100)}% expected success).`;
  }
  return `${skillLabel}: balanced next step on the Learning Trail.`;
}

/**
 * Deterministic activity selector. Never calls Math.random().
 */
export function selectNextActivity(ctx: SelectionContext): SelectionResult {
  const catalog = learningCatalog();
  const preset = findPreset(ctx.presetId);
  const baseRung = bandStartingRung(ctx.child.band);
  const ladderReadableCount = ctx.ladder ? readableWords(ctx.ladder).length : 0;
  const multiSubject = preset.subjects.length > 1;

  // 1. Build eligible pool from preset
  const presetPool = catalog.filter((n) => isEligibleForPreset(n, preset, ctx.child.style));
  const poolWithBreathers =
    ctx.recoveryActive && ctx.calmBreaks
      ? [...presetPool, ...breatherNodes().filter((b) => !presetPool.some((p) => p.key === b.key))]
      : presetPool;

  // 2. Compute unlocked rung per subject
  const unlockedBySubject: Partial<Record<LearningSubject, number>> = {};
  for (const subj of preset.subjects) {
    unlockedBySubject[subj] = unlockedRungFor(subj, baseRung, ctx.skills, catalog, ctx.ladder, ctx.nowMs);
  }

  // 3. Hard eligibility filters with graceful fallback so pool is never empty
  const excludeSet = new Set(ctx.excludeKeys ?? []);
  const repeatWindow = Math.min(3, Math.max(0, poolWithBreathers.length - 1));
  const recentBlock = new Set(ctx.recentKeys.slice(-repeatWindow));
  const tightEnd = ctx.remainingMs !== null && ctx.remainingMs !== undefined && ctx.remainingMs < 75_000;

  let candidates = poolWithBreathers.filter((n) => {
    if (excludeSet.has(n.key)) return false;
    if (recentBlock.has(n.key)) return false;
    if (tightEnd && n.estDurationMs > 105_000) return false;
    if (n.tier === 'breather') return ctx.recoveryActive && ctx.calmBreaks;
    const maxRung = unlockedBySubject[n.subject] ?? baseRung;
    return n.rung <= maxRung;
  });

  // Relax rung gate or recent block only if overly narrow (e.g. tiny custom pool)
  if (candidates.length === 0) {
    candidates = poolWithBreathers.filter((n) => !excludeSet.has(n.key) && (n.tier !== 'breather' || ctx.recoveryActive));
  }
  if (candidates.length === 0) {
    candidates = presetPool.length > 0 ? [...presetPool] : [...catalog];
  }

  // 4. Score every candidate deterministically
  const scored: ScoredCandidate[] = candidates.map((node) => {
    const effBase =
      node.subject === 'read' && ladderReadableCount >= 2
        ? Math.max(baseRung, 2)
        : Math.max(baseRung, (unlockedBySubject[node.subject] ?? baseRung) - 1);
    const pEff = expectedSuccess(node, ctx.skills, effBase, ctx.nowMs);
    const zpd = node.tier === 'breather' ? (ctx.recoveryActive ? 20 : 5) : scoreZpd(pEff, ctx.pace);
    const rev = scoreReview(node, ctx, ladderReadableCount);
    const subj = node.tier === 'breather' ? { pts: 10, reason: null } : scoreSubject(node, ctx, preset.weights, multiSubject);
    const rec = scoreRecovery(node, pEff, ctx, baseRung);
    const variety = scoreVariety(node, ctx);
    const total = zpd + rev.pts + subj.pts + rec.pts + variety;
    const breakdown: ScoreBreakdown = {
      zpd,
      review: rev.pts,
      subject: subj.pts,
      recovery: rec.pts,
      variety,
      total,
    };
    const why = buildWhy(node, breakdown, pEff, rev.reason, subj.reason, rec.reason);
    return { node, score: total, breakdown, pEff, why };
  });

  // Deterministic sort: highest score first, tie-break by rung proximity then stable rotated key
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const da = Math.abs(a.node.rung - baseRung);
    const db = Math.abs(b.node.rung - baseRung);
    if (da !== db) return da - db;
    return a.node.key.localeCompare(b.node.key);
  });

  return {
    pick: scored[0]!,
    top3: scored.slice(0, 3),
    poolSize: candidates.length,
    inRecovery: ctx.recoveryActive,
  };
}
