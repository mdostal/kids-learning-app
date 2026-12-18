/**
 * Phase 2 Per-Skill Mastery Model: Lightweight Bayesian Knowledge Tracing (BKT)
 * with Clamped Ebbinghaus Forgetting-Curve Decay.
 *
 * 100% pure TypeScript, zero network, deterministic math, < 1 ms per child.
 * Backfills lazily from existing `Progress` (`kla.progress`) and `LadderRecord`
 * (`kla.phonics`) so returning children immediately get accurate skill estimates.
 */

import type { LadderRecord } from './activities/letters/phonemeLadder';
import { learningCatalog } from './learningGraph';
import type { Child, RoundResult } from './progress';

export interface SkillMastery {
  /** Posterior probability that the child has mastered this skill (0.05..0.99). */
  pKnown: number;
  /** Ebbinghaus retention stability in days (grows on successful recall, contracts on struggle). */
  stabilityDays: number;
  /** Timestamp (ms since epoch) of the last observed round for this skill. */
  lastSeenMs: number;
  /** Total observed rounds feeding this skill. */
  observations: number;
  /** Exponential moving average of first-try accuracy (0..1). */
  emaFirstTry: number;
  /** Exponential moving average of heavy-hint/glow rate (0..1). */
  emaGlow: number;
}

export type MasteryBand = 'new' | 'building' | 'steady' | 'mastered' | 'due-review';

/** Default BKT parameters tuned for ages 3–7 (gentle guess/slip, steady learning rate). */
const BKT = {
  pInit: 0.25,
  pLearn: 0.16,
  pGuess: 0.22,
  pSlip: 0.12,
  minP: 0.06,
  maxP: 0.98,
  /** Floor mastery decays toward after very long inactivity (never forgets to 0). */
  retentionFloor: 0.2,
  maxDecayDays: 180,
} as const;

const DAY_MS = 86_400_000;

export function freshSkillMastery(nowMs = 0): SkillMastery {
  return {
    pKnown: BKT.pInit,
    stabilityDays: 1,
    lastSeenMs: nowMs,
    observations: 0,
    emaFirstTry: 0.72,
    emaGlow: 0.1,
  };
}

/**
 * Clamped Ebbinghaus retention decay:
 * P_eff(t) = floor + (pKnown - floor) * exp(-dtDays / stabilityDays)
 * where dtDays is clamped to [0, 180].
 */
export function effectiveMastery(state: SkillMastery | undefined, nowMs: number): number {
  if (!state || state.observations === 0) return BKT.pInit;
  if (state.lastSeenMs <= 0 || nowMs <= state.lastSeenMs) return state.pKnown;
  const dtDays = Math.min(BKT.maxDecayDays, Math.max(0, (nowMs - state.lastSeenMs) / DAY_MS));
  const stability = Math.max(0.25, state.stabilityDays);
  const retained = BKT.retentionFloor + (state.pKnown - BKT.retentionFloor) * Math.exp(-dtDays / stability);
  return Math.max(BKT.minP, Math.min(BKT.maxP, retained));
}

/**
 * Spaced-repetition review urgency in [0..1].
 * Rises as time elapsed approaches or exceeds the skill's Ebbinghaus stability,
 * and gives extra urgency to shaky skills (0.45 <= emaFirstTry < 0.72).
 */
export function reviewUrgency(state: SkillMastery | undefined, nowMs: number): number {
  if (!state || state.observations === 0) return 0;
  const dtDays = state.lastSeenMs > 0 && nowMs > state.lastSeenMs ? Math.min(BKT.maxDecayDays, (nowMs - state.lastSeenMs) / DAY_MS) : 0;
  const ratio = dtDays / Math.max(0.25, state.stabilityDays);
  // Smooth saturating curve: ~0 at ratio=0, ~0.5 at ratio=1 (at half-life), ~0.9 at ratio=2.5
  const timeUrgency = 1 - Math.exp(-0.7 * ratio);
  const shakyBoost = state.emaFirstTry >= 0.4 && state.emaFirstTry < 0.72 ? 0.25 : 0;
  return Math.min(1, timeUrgency + shakyBoost);
}

/** Update a skill's BKT posterior and Ebbinghaus stability given one round outcome. */
export function updateBkt(prev: SkillMastery | undefined, outcome: RoundResult, nowMs: number): SkillMastery {
  const base = prev ?? freshSkillMastery(nowMs);
  // Start from decayed effective mastery so a recall after a long break properly reinforces stability
  const prior = base.observations > 0 ? effectiveMastery(base, nowMs) : base.pKnown;

  // Map 'first' -> clean correct, 'hint' -> partial/soft correct, 'glow' -> incorrect/needed full scaffold
  let posterior: number;
  if (outcome === 'first') {
    const num = prior * (1 - BKT.pSlip);
    const den = num + (1 - prior) * BKT.pGuess;
    posterior = den > 0 ? num / den : prior;
  } else if (outcome === 'hint') {
    // Gentle blended update: half weight of correct, half neutral
    const num = prior * (1 - BKT.pSlip);
    const den = num + (1 - prior) * BKT.pGuess;
    const pCorrect = den > 0 ? num / den : prior;
    posterior = 0.5 * prior + 0.5 * pCorrect;
  } else {
    const num = prior * BKT.pSlip;
    const den = num + (1 - prior) * (1 - BKT.pGuess);
    posterior = den > 0 ? num / den : prior;
  }

  // Apply BKT learning transition (even a guided try teaches something)
  const learnFactor = outcome === 'first' ? BKT.pLearn : outcome === 'hint' ? BKT.pLearn * 0.65 : BKT.pLearn * 0.35;
  const nextP = Math.max(BKT.minP, Math.min(BKT.maxP, posterior + (1 - posterior) * learnFactor));

  // Adaptive Ebbinghaus stability update (0.5d .. 30d)
  const nextStability =
    outcome === 'first'
      ? Math.min(30, Math.max(1, base.stabilityDays * 1.65))
      : outcome === 'hint'
        ? Math.min(14, Math.max(0.75, base.stabilityDays * 1.1))
        : Math.max(0.5, base.stabilityDays * 0.6);

  const alpha = base.observations === 0 ? 0.5 : 0.3;
  const isFirst = outcome === 'first' ? 1 : 0;
  const isGlow = outcome === 'glow' ? 1 : 0;

  return {
    pKnown: nextP,
    stabilityDays: nextStability,
    lastSeenMs: nowMs,
    observations: base.observations + 1,
    emaFirstTry: base.emaFirstTry * (1 - alpha) + isFirst * alpha,
    emaGlow: base.emaGlow * (1 - alpha) + isGlow * alpha,
  };
}

/** Human-friendly mastery band for Parent Area reporting. */
export function masteryBand(state: SkillMastery | undefined, nowMs: number): MasteryBand {
  if (!state || state.observations === 0) return 'new';
  const pEff = effectiveMastery(state, nowMs);
  if (state.pKnown >= 0.75 && pEff < 0.62) return 'due-review';
  if (pEff >= 0.82 && state.observations >= 3) return 'mastered';
  if (pEff >= 0.62) return 'steady';
  return 'building';
}

/** Parse "YYYY-MM-DD" to epoch ms (midday UTC) for backfill timestamps. */
function parseDayMs(day: string | undefined, fallbackMs: number): number {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return fallbackMs;
  const ms = Date.parse(`${day}T12:00:00Z`);
  return Number.isFinite(ms) ? ms : fallbackMs;
}

/**
 * Lazy backfill of per-skill BKT mastery from existing `Progress` (`kla.progress`)
 * and `LadderRecord` (`kla.phonics`). Non-destructive: only fills skills missing
 * from `existing`.
 */
export function backfillSkillMastery(
  existing: Readonly<Record<string, SkillMastery>>,
  child: Child,
  ladder: LadderRecord | undefined,
  nowMs: number,
): Record<string, SkillMastery> {
  const out: Record<string, SkillMastery> = { ...existing };
  const byKey = new Map(learningCatalog().map((n) => [n.key, n]));

  // Replay saved rolling rounds from Child.skills into any uninitialized skill
  for (const [key, rec] of Object.entries(child.skills)) {
    const node = byKey.get(key);
    if (!node || node.tier === 'breather') continue;
    const seenMs = parseDayMs(rec.day, nowMs - DAY_MS);
    for (const skillId of node.skills) {
      if (out[skillId] && out[skillId]!.observations > 0) continue;
      let cur = out[skillId] ?? freshSkillMastery(seenMs);
      for (const r of rec.rounds) {
        cur = updateBkt(cur, r, seenMs);
      }
      if (rec.rounds.length === 0 && child.done.includes(key)) {
        cur = updateBkt(cur, 'first', seenMs);
      }
      out[skillId] = cur;
    }
  }

  // Also backfill any finished activity without a skill record
  for (const key of child.done) {
    const node = byKey.get(key);
    if (!node || node.tier === 'breather') continue;
    for (const skillId of node.skills) {
      if (out[skillId] && out[skillId]!.observations > 0) continue;
      out[skillId] = updateBkt(out[skillId], 'first', nowMs - DAY_MS);
    }
  }

  // Sync Phonics Ladder mastery directly into 'letter-sounds' if absent
  if (ladder && Object.keys(ladder.sounds).length > 0 && (!out['letter-sounds'] || out['letter-sounds']!.observations === 0)) {
    let cur = freshSkillMastery(nowMs - DAY_MS);
    for (const sr of Object.values(ladder.sounds)) {
      const hits = Math.min(4, sr.firstTryHits);
      const misses = Math.min(3, Math.max(0, sr.attempts - sr.firstTryHits));
      for (let i = 0; i < hits; i++) cur = updateBkt(cur, 'first', nowMs - DAY_MS);
      for (let i = 0; i < misses; i++) cur = updateBkt(cur, 'glow', nowMs - DAY_MS);
    }
    out['letter-sounds'] = cur;
  }

  return out;
}
