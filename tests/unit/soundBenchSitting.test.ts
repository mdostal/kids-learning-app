import { describe, expect, it } from 'vitest';
import { seededRng, type Rng } from '../../src/core/activities/rules';
import {
  freshRecord,
  introducedSounds,
  parseLadders,
  PhonicsSitting,
  planSitting,
  recordAnswer,
  type LadderRecord,
} from '../../src/core/activities/letters/phonemeLadder';
import { glowingStep, isOpen, liveStars, planStepSitting, refreshStars, starsOf, stepById, tileSounds } from '../../src/core/activities/letters/readingPath';
import { SoundBench, type BenchRound } from '../../src/core/activities/letters/sound-bench';

/*
 * The Sound Bench, played by made-up children (games deep dive, story 04).
 *
 * Two faults the audit measured: a child who misses once in every round never reached the end of a
 * sitting (0 of 400), and a child who taps at random had the Blend stone open by her fourth sitting
 * (100 of 100). Each test below plays whole sittings through the rules the game itself uses.
 */

/** No sitting may need more taps than this; one that does has not ended. */
const TAP_CAP = 400;

/** Picks a tile for a round; `wrongs` is how many wrong taps this round has had. */
type Child = (r: BenchRound, wrongs: number, rng: Rng) => string;

const wrongOf = (r: BenchRound, rng: Rng): string => {
  const others = r.choices.filter((c) => c !== r.answer);
  return others[Math.floor(rng() * others.length)];
};

/** One wrong tap, then the right one, in every round. */
const missesOnce: Child = (r, wrongs, rng) => (wrongs === 0 ? wrongOf(r, rng) : r.answer);
/** Wrong until the answer is lit (the third wrong try), then right. */
const waitsForTheLight: Child = (r, wrongs, rng) => (wrongs < 3 ? wrongOf(r, rng) : r.answer);
/** Any tile, at random; a wrong one can be tapped again. */
const blind: Child = (r, _wrongs, rng) => r.choices[Math.floor(rng() * r.choices.length)];
/** Right first time 8 times in 10; after a miss, right on the next tap 8 times in 10. */
const knowsIt: Child = (r, _wrongs, rng) => (rng() < 0.8 ? r.answer : wrongOf(r, rng));
const alwaysRight: Child = (r) => r.answer;

interface Sat {
  ended: boolean;
  taps: number;
  /** Find rounds asked. */
  finds: number;
}

/** Play a bench sitting to its end, or until the tap cap. */
function play(b: SoundBench, child: Child, rng: Rng): Sat {
  let taps = 0;
  let finds = 0;
  let wrongs = 0;
  let last: BenchRound | undefined;
  while (!b.done && taps < TAP_CAP) {
    const r = b.current!;
    if (r !== last) {
      last = r;
      wrongs = 0;
      if (r.step === 'find') finds++;
      else r.sounds.forEach((_, i) => b.slide(i));
    }
    taps++;
    if (b.answer(child(r, wrongs, rng)).verdict === 'wrong') wrongs++;
  }
  return { ended: b.done, taps, finds };
}

/** A sitting the way the path board starts one: on the stone that glows (SoundBenchView.startStep). */
function sitOnThePath(rec: LadderRecord, child: Child, rng: Rng): Sat & { stone: string } {
  refreshStars(rec);
  const step = glowingStep(rec);
  if (step.stage !== 'sounds') return { ended: true, taps: 0, finds: 0, stone: step.id };
  const b = new SoundBench('easy', rng, rec, {
    plan: (r, g) => planStepSitting(r, g, step),
    tiles: (r) => tileSounds(r, step, introducedSounds(r)),
  });
  const sat = play(b, child, rng);
  refreshStars(rec);
  return { ...sat, stone: step.id };
}

const BLEND = stepById('u1-blend')!;

describe('Sound Bench: a sitting is a fixed number of rounds asked', () => {
  it('a child who misses once in every round finishes 400 of 400 first sittings, each of six sounds asked', () => {
    let ended = 0;
    const finds = new Set<number>();
    for (let seed = 1; seed <= 400; seed++) {
      const rng = seededRng(seed);
      const sat = sitOnThePath(freshRecord(), missesOnce, rng);
      if (sat.ended) ended++;
      finds.add(sat.finds);
    }
    expect(ended).toBe(400);
    // The first stone alone: s and a three times each, whatever was missed.
    expect([...finds]).toEqual([6]);
  });

  it('the same child goes on finishing: 100 children, four sittings each, every one ends', () => {
    let ended = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const rng = seededRng(seed * 7);
      const rec = freshRecord();
      for (let s = 0; s < 4; s++) if (sitOnThePath(rec, missesOnce, rng).ended) ended++;
    }
    expect(ended).toBe(400);
  });

  it('a child who is wrong until the answer lights, and one who taps at random, finish 400 of 400 too', () => {
    for (const child of [waitsForTheLight, blind]) {
      let ended = 0;
      for (let seed = 1; seed <= 400; seed++) {
        const rng = seededRng(seed + 1000);
        if (sitOnThePath(freshRecord(), child, rng).ended) ended++;
      }
      expect(ended).toBe(400);
    }
  });

  it('misses never change how many sounds a sitting asks: as many as when every answer is right', () => {
    for (let seed = 1; seed <= 60; seed++) {
      // The same record and the same seed, so both sittings are planned alike.
      const right = play(new SoundBench('easy', seededRng(seed), freshRecord()), alwaysRight, seededRng(1));
      const missed = play(new SoundBench('easy', seededRng(seed), freshRecord()), missesOnce, seededRng(1));
      expect(missed.ended).toBe(true);
      expect(missed.finds, `seed ${seed}`).toBe(right.finds);
    }
  });

  it('the ladder keeps its count: rounds asked and rounds to come always add up to the plan', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = seededRng(seed);
      const rec = freshRecord();
      // A child part way into Unit 1, so there are sure sounds to step down to.
      for (const id of ['s', 'a', 't']) for (let k = 0; k < 2; k++) recordAnswer(rec, id, true);
      const sitting = new PhonicsSitting(rec, rng, planSitting(rec, rng));
      const size = sitting.remaining;
      for (let guard = 0; guard < 50 && !sitting.done; guard++) {
        sitting.answer(Math.floor(rng() * 4));
        expect(sitting.count + sitting.remaining, `seed ${seed}`).toBe(size);
      }
      expect(sitting.done).toBe(true);
      expect(sitting.count).toBe(size);
    }
  });

  it('two misses in a row still bring an easy sound next and the missed one back with more help, inside the same sitting', () => {
    const rng = seededRng(3);
    const rec = freshRecord();
    for (const id of ['s', 'a']) for (let k = 0; k < 2; k++) recordAnswer(rec, id, true);
    const plan = ['t', 's', 'a', 't', 's', 'a'].map((sound) => ({ sound, kind: 'stretch' as const, scaffold: false }));
    const sitting = new PhonicsSitting(rec, rng, plan);
    sitting.answer(2); // t, missed twice
    expect(sitting.current).toMatchObject({ kind: 'confidence' });
    expect(sitting.current!.sound).not.toBe('t');
    const rest: string[] = [];
    while (!sitting.done) {
      const p = sitting.current!;
      rest.push(`${p.sound}${p.scaffold ? '*' : ''}`);
      sitting.answer(0);
    }
    // Six rounds in all; t comes back once, with help, and its later plain ask made room for it.
    expect(rest).toHaveLength(5);
    expect(rest.filter((x) => x === 't*')).toHaveLength(1);
    expect(rest).not.toContain('t');
  });
});

describe('Sound Bench: the second star is for sounds she has shown she knows', () => {
  it('right first time twice in ONE sitting is not enough; in two different sittings it is', () => {
    const rec = freshRecord();
    const first = stepById('u1-sounds-s-a')!;
    rec.sittings = 1;
    for (const id of ['s', 'a']) for (let k = 0; k < 3; k++) recordAnswer(rec, id, true);
    expect(liveStars(rec, first)).toBe(1);
    expect(isOpen(rec, stepById('u1-sounds-t-p')!)).toBe(false);
    rec.sittings = 2;
    recordAnswer(rec, 's', true);
    expect(liveStars(rec, first)).toBe(1); // a has only one sitting yet
    recordAnswer(rec, 'a', true);
    expect(liveStars(rec, first)).toBeGreaterThanOrEqual(2);
    expect(isOpen(rec, stepById('u1-sounds-t-p')!)).toBe(true);
  });

  it('a sitting in which a sound was only found after a miss does not count for it', () => {
    const rec = freshRecord();
    const first = stepById('u1-sounds-s-a')!;
    for (const sitting of [1, 2, 3]) {
      rec.sittings = sitting;
      recordAnswer(rec, 's', true);
      recordAnswer(rec, 'a', false);
    }
    expect(liveStars(rec, first)).toBe(1);
  });

  it('the first ask of a sitting is the one that tells: right later in the same sitting, after a miss, does not count', () => {
    const rec = freshRecord();
    const first = stepById('u1-sounds-s-a')!;
    for (const sitting of [1, 2, 3]) {
      rec.sittings = sitting;
      recordAnswer(rec, 's', true);
      // a: missed when first asked, then right first time twice (she has just been shown it).
      recordAnswer(rec, 'a', false);
      recordAnswer(rec, 'a', true);
      recordAnswer(rec, 'a', true);
    }
    expect(rec.sounds.a.firstTryHits).toBe(6);
    expect(liveStars(rec, first)).toBe(1);
  });

  it('a child who taps at random does not open the Blend stone within six sittings in at least 95 of 100 runs', () => {
    let opened = 0;
    let ended = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const rng = seededRng(seed * 31);
      const rec = freshRecord();
      for (let s = 0; s < 6; s++) {
        const sat = sitOnThePath(rec, blind, rng);
        if (sat.ended) ended++;
      }
      refreshStars(rec);
      if (isOpen(rec, BLEND)) opened++;
    }
    expect(opened).toBeLessThanOrEqual(5);
    expect(ended).toBe(600);
  });

  it('...and over 2,000 runs the share is under 5 in 100 (measured 1.0), so the 100 above are not a lucky draw', () => {
    let opened = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      const rng = seededRng(seed * 31);
      const rec = freshRecord();
      for (let s = 0; s < 6; s++) sitOnThePath(rec, blind, rng);
      if (isOpen(rec, BLEND)) opened++;
    }
    expect(opened).toBeLessThan(100);
  });

  it('a child who knows her sounds 8 times in 10 still gets there: Blend open within ten sittings in at least 80 of 100 runs (measured 88)', () => {
    let opened = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const rng = seededRng(seed * 17);
      const rec = freshRecord();
      for (let s = 0; s < 10 && !isOpen(rec, BLEND); s++) sitOnThePath(rec, knowsIt, rng);
      if (isOpen(rec, BLEND)) opened++;
    }
    expect(opened).toBeGreaterThanOrEqual(80);
  });

  it('a child who has the Blend stone open today keeps it: by the stars saved on her path', () => {
    // A record as version 1.1.2 saved it: stars on the path, and counts with no "shown in" field.
    const old = { attempts: 4, firstTryHits: 2, streak: 0, consecutiveMisses: 1, sessionsSeen: 1, lastSitting: 1, lastHit: false };
    const raw = JSON.stringify({
      v: 1,
      children: { kid: { sittings: 3, sounds: { s: old, a: old, t: old, p: old, i: old, n: old }, path: { 'u1-sounds-s-a': 2, 'u1-sounds-t-p': 2, 'u1-sounds-i-n': 2 } } },
    });
    const rec = parseLadders(raw).children.kid;
    refreshStars(rec);
    expect(isOpen(rec, BLEND)).toBe(true);
    expect(starsOf(rec, stepById('u1-sounds-i-n')!)).toBe(2);
  });

  it('...and by her old counts alone, when the stars were earned in another game and never saved on the path', () => {
    const old = { attempts: 4, firstTryHits: 2, streak: 0, consecutiveMisses: 1, sessionsSeen: 1, lastSitting: 1, lastHit: false };
    const raw = JSON.stringify({ v: 1, children: { kid: { sittings: 3, sounds: { s: old, a: old, t: old, p: old, i: old, n: old } } } });
    const rec = parseLadders(raw).children.kid;
    refreshStars(rec);
    expect(isOpen(rec, BLEND)).toBe(true);
    // Saved and read again, she still has it (the new count is in the save from now on).
    const again = parseLadders(JSON.stringify({ v: 1, children: { kid: rec } })).children.kid;
    expect(isOpen(again, BLEND)).toBe(true);
  });
});
