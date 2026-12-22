import { describe, expect, it } from 'vitest';
import { freshRecord, recordAnswer, UNITS } from '../../src/core/activities/letters/phonemeLadder';
import { READING_PATH_BONUS, selectNextActivity } from '../../src/core/learningEngine';
import { bandStartingRung, findPreset, isEligibleForPreset, learningCatalog } from '../../src/core/learningGraph';
import { LearningSessionStore } from '../../src/core/learningSession';
import { effectiveMastery, freshSkillMastery, masteryBand, reviewUrgency, updateBkt } from '../../src/core/masteryModel';
import { newChild } from '../../src/core/progress';

describe('Adaptive Learning Mode (Option B)', () => {
  it('classifies all playable spots into valid subjects, tiers, and rungs without duplicates', () => {
    const cat = learningCatalog();
    expect(cat.length).toBeGreaterThan(90);
    const keys = new Set(cat.map((n) => n.key));
    expect(keys.size).toBe(cat.length);
    // look-find metadata correction: explore, not read
    const lookFind = cat.find((n) => n.kind === 'look-find');
    expect(lookFind?.subject).toBe('explore');
    // Band A..E map to distinct monotonic rungs (fixes C/D/E flattening)
    expect([bandStartingRung('a'), bandStartingRung('b'), bandStartingRung('c'), bandStartingRung('d'), bandStartingRung('e')]).toEqual([0, 1, 2, 3, 4]);
    // Cursive games excluded when child style is 'print'
    const writePreset = findPreset('write-only');
    const cursive = cat.filter((n) => n.isCursive);
    expect(cursive.length).toBeGreaterThan(0);
    for (const c of cursive) {
      expect(isEligibleForPreset(c, writePreset, 'print')).toBe(false);
      expect(isEligibleForPreset(c, writePreset, 'cursive')).toBe(true);
    }
  });

  it('updates BKT mastery and applies clamped Ebbinghaus forgetting-curve decay', () => {
    const t0 = 1_700_000_000_000;
    let s = freshSkillMastery(t0);
    for (let i = 0; i < 4; i++) s = updateBkt(s, 'first', t0 + i * 1000);
    expect(s.pKnown).toBeGreaterThan(0.8);
    expect(masteryBand(s, t0 + 5000)).toBe('mastered');

    // After 60 days without practice, effective mastery decays and becomes due for review
    const tLater = t0 + 60 * 86_400_000;
    const decayed = effectiveMastery(s, tLater);
    expect(decayed).toBeLessThan(s.pKnown);
    expect(decayed).toBeGreaterThanOrEqual(0.2);
    expect(reviewUrgency(s, tLater)).toBeGreaterThan(0.7);
    expect(masteryBand(s, tLater)).toBe('due-review');

    // Decay clamps cleanly at 180 days (no NaN or underflow at 10 years)
    const tTenYears = t0 + 3650 * 86_400_000;
    expect(effectiveMastery(s, tTenYears)).toBeCloseTo(effectiveMastery(s, t0 + 180 * 86_400_000), 6);
  });

  it('is 100% deterministic and interleaves subjects across a 25-turn session without repeats', () => {
    const child = newChild('c1', 'fox', { band: 'b' });
    const storeA = new LearningSessionStore(null);
    const storeB = new LearningSessionStore(null);
    storeA.setConfig('c1', { presetId: 'read-math', sessionMinutes: 10 });
    storeB.setConfig('c1', { presetId: 'read-math', sessionMinutes: 10 });

    const seqA: string[] = [];
    const seqB: string[] = [];
    const subjectsA: string[] = [];
    let now = 1_700_000_000_000;

    for (let turn = 0; turn < 25; turn++) {
      const recA = storeA.recommend(child, undefined, { nowMs: now });
      const recB = storeB.recommend(child, undefined, { nowMs: now });
      expect(recA.pick.node.key).toBe(recB.pick.node.key);
      expect(recA.top3.length).toBeGreaterThanOrEqual(2);
      expect(recA.pick.why.length).toBeGreaterThan(8);

      // No back-to-back identical activity
      if (seqA.length > 0) expect(recA.pick.node.key).not.toBe(seqA[seqA.length - 1]);

      seqA.push(recA.pick.node.key);
      seqB.push(recB.pick.node.key);
      subjectsA.push(recA.pick.node.subject);

      const closed = {
        worldId: recA.pick.node.worldId,
        activityId: recA.pick.node.activityId,
        kind: recA.pick.node.kind,
        earned: true,
        durationMs: 65_000,
        rounds: ['first', 'first', 'hint', 'first'] as const,
        firstCount: 3,
        hintCount: 1,
        glowCount: 0,
      };
      storeA.recordClosed(child, closed, undefined, true, now + 65_000);
      storeB.recordClosed(child, closed, undefined, true, now + 65_000);
      now += 75_000;
    }

    expect(seqA).toEqual(seqB);
    expect(subjectsA.filter((s) => s === 'read').length).toBeGreaterThanOrEqual(8);
    expect(subjectsA.filter((s) => s === 'math').length).toBeGreaterThanOrEqual(6);
  });

  it('triggers frustration recovery with a calming breather after early abandon and resets afterward', () => {
    const child = newChild('c1', 'owl', { band: 'a' });
    const store = new LearningSessionStore(null);
    store.setConfig('c1', { presetId: 'read-math', calmBreaks: true });
    const t0 = 1_700_000_000_000;

    // Child struggles & exits early after 35s
    const { struggled } = store.recordClosed(
      child,
      {
        worldId: 'letters',
        activityId: 'sound-bench',
        kind: 'sound-bench',
        earned: false,
        durationMs: 35_000,
        rounds: ['glow', 'glow'],
        firstCount: 0,
        hintCount: 0,
        glowCount: 2,
      },
      undefined,
      true,
      t0,
    );
    expect(struggled).toBe(true);

    const rec = store.recommend(child, undefined, { nowMs: t0 + 1000 });
    expect(rec.inRecovery).toBe(true);
    expect(rec.pick.node.tier).toBe('breather');
    expect(rec.pick.why).toContain('breather');

    // Playing the breather clears recovery cleanly
    store.recordClosed(
      child,
      {
        worldId: rec.pick.node.worldId,
        activityId: rec.pick.node.activityId,
        kind: rec.pick.node.kind,
        earned: true,
        durationMs: 45_000,
        rounds: [],
        firstCount: 0,
        hintCount: 0,
        glowCount: 0,
      },
      undefined,
      true,
      t0 + 50_000,
    );
    const after = store.recommend(child, undefined, { nowMs: t0 + 55_000 });
    expect(after.inRecovery).toBe(false);
    expect(after.pick.node.tier).not.toBe('breather');
  });

  it('spirals from R1 letter sounds into R2 word reading when Phonics Ladder has readable words', () => {
    const child = newChild('c1', 'bear', { band: 'a' });
    // Master Unit 1 SATPIN sounds in Phonics Ladder
    const ladder = freshRecord();
    for (let sit = 1; sit <= 2; sit++) {
      ladder.sittings = sit;
      for (const s of UNITS[0]!.sounds) {
        recordAnswer(ladder, s, true);
        recordAnswer(ladder, s, true);
      }
    }
    const res = selectNextActivity({
      child,
      skills: {},
      presetId: 'read-only',
      nowMs: 1_700_000_000_000,
      ladder,
      recentKeys: ['letters/sound-bench'],
      recentKinds: ['phonics'],
      sessionSubjectCounts: { read: 1 },
      lastSubject: 'read',
      subjectRun: 1,
      lastRungBySubject: { read: 1 },
      lastFirstTryRate: 0.9,
      recoveryActive: false,
      calmBreaks: true,
      pace: 'balanced',
      turnIndex: 1,
    });
    // Should pull an R2 word/blending game via the Sound -> Word spiral bridge!
    expect(res.pick.node.rung).toBe(2);
    expect(res.pick.breakdown.review).toBeGreaterThanOrEqual(10);
  });

  it('leans towards the Sound Bench while a reading path stone waits there below two stars', () => {
    const child = newChild('c1', 'bear', { band: 'b' });
    const base = {
      child,
      skills: {},
      presetId: 'letters-numbers' as const,
      nowMs: 1_700_000_000_000,
      recentKeys: [],
      recentKinds: [],
      sessionSubjectCounts: {},
      lastSubject: null,
      subjectRun: 0,
      lastRungBySubject: {},
      lastFirstTryRate: null,
      recoveryActive: false,
      calmBreaks: true,
      pace: 'balanced' as const,
      turnIndex: 0,
    };
    const bench = (ladder: ReturnType<typeof freshRecord>) => {
      const res = selectNextActivity({ ...base, ladder, excludeKeys: learningCatalog().filter((n) => n.kind !== 'sound-bench').map((n) => n.key) });
      expect(res.pick.node.kind).toBe('sound-bench');
      return res.pick;
    };
    const waiting = freshRecord();
    // Every stone the child can open has two stars or more (u2 waits on the ladder: no sound is mastered yet).
    const done = freshRecord();
    done.path = { 'u1-blend': 2, 'u1-words': 2 };
    for (const s of ['u1-sounds-s-a', 'u1-sounds-t-p', 'u1-sounds-i-n']) done.path[s] = 3;
    const a = bench(waiting);
    const b = bench(done);
    expect(a.breakdown.review - b.breakdown.review).toBe(READING_PATH_BONUS);
    // Just played: no nudge back to it.
    const again = selectNextActivity({ ...base, ladder: waiting, recentKeys: ['letters/sound-bench'], excludeKeys: learningCatalog().filter((n) => n.kind !== 'sound-bench').map((n) => n.key) });
    expect(again.pick.breakdown.review).toBe(b.breakdown.review);
  });

  it('produces Parent Area Mastery & Explainability summaries and respects forget(childId)', () => {
    const child = newChild('c1', 'cat', { band: 'b' });
    const store = new LearningSessionStore(null);
    const t0 = 1_700_000_000_000;
    store.recordClosed(
      child,
      {
        worldId: 'numbers',
        activityId: 'ten-frame',
        kind: 'ten-frame',
        earned: true,
        durationMs: 70_000,
        rounds: ['first', 'first', 'first', 'first'],
        firstCount: 4,
        hintCount: 0,
        glowCount: 0,
      },
      undefined,
      true,
      t0,
    );
    const summary = store.parentSummary(child, undefined, t0 + 1000);
    expect(summary.totalTrailWins).toBe(1);
    expect(summary.topSkills.length).toBeGreaterThan(0);
    expect(summary.nextRecommendation.top3.length).toBeGreaterThan(0);

    store.forget('c1');
    expect(store.chapterProgress('c1').totalWins).toBe(0);
  });
});
