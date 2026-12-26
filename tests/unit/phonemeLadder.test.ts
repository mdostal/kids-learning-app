import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import {
  currentUnit,
  freshRecord,
  frontierSounds,
  introducedSounds,
  isMastered,
  LADDER_KEY,
  LadderStore,
  openUnits,
  parseLadders,
  PhonicsSitting,
  planSitting,
  readableSentences,
  readableWords,
  recordAnswer,
  SOUNDS,
  soundsOf,
  soundState,
  unitMastered,
  UNITS,
  type LadderRecord,
} from '../../src/core/activities/letters/phonemeLadder';

/** Master every sound of the given units (3 first-try hits over 2 sittings). */
function master(rec: LadderRecord, ...unitIds: string[]): LadderRecord {
  for (const u of UNITS.filter((u) => unitIds.includes(u.id))) {
    for (const id of u.sounds) {
      for (let sitting = 0; sitting < 2; sitting++) {
        rec.sittings = sitting;
        recordAnswer(rec, id, true);
        recordAnswer(rec, id, true);
      }
    }
  }
  return rec;
}

describe('phonics skill tree', () => {
  it('has nine units, SATPIN first, each sound in exactly one unit', () => {
    expect(UNITS.map((u) => u.unit)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(UNITS[0].sounds).toEqual(['s', 'a', 't', 'p', 'i', 'n']);
    expect(UNITS[0].needs).toEqual([]);
    const all = UNITS.flatMap((u) => u.sounds);
    expect(new Set(all).size).toBe(all.length);
    expect(new Set(all)).toEqual(new Set(SOUNDS.map((s) => s.id)));
  });

  it('only needs units earlier in the tree', () => {
    for (const u of UNITS) for (const n of u.needs) expect(UNITS.find((x) => x.id === n)!.unit).toBeLessThan(u.unit);
  });

  it('every unit word decodes into sounds taught by that unit or before', () => {
    for (const u of UNITS) {
      const known = new Set(UNITS.filter((x) => x.unit <= u.unit).flatMap((x) => x.sounds));
      for (const w of u.words) expect(soundsOf(w).every((s) => known.has(s)), `${u.id} ${w}`).toBe(true);
      // Every unit word uses at least one of the unit's own sounds (else it belongs earlier).
      for (const w of u.words) expect(soundsOf(w).some((s) => u.sounds.includes(s)) || u.unit === 8, `${u.id} ${w}`).toBe(true);
    }
  });

  it('splits words by hand where letters are not one sound each', () => {
    expect(soundsOf('sat')).toEqual(['s', 'a', 't']);
    expect(soundsOf('ship')).toEqual(['sh', 'i', 'p']);
    expect(soundsOf('cake')).toEqual(['c', 'a_e', 'k']);
  });

  it('a new child has only unit 1 open, starting with two sounds', () => {
    const rec = freshRecord();
    expect(openUnits(rec).map((u) => u.id)).toEqual(['u1']);
    expect(currentUnit(rec).id).toBe('u1');
    expect(introducedSounds(rec)).toEqual(['s', 'a']);
    expect(soundState(rec, 's')).toBe('frontier');
    expect(soundState(rec, 'm')).toBe('locked');
  });

  it('new sounds arrive one at a time once the first are tried', () => {
    const rec = freshRecord();
    recordAnswer(rec, 's', true);
    recordAnswer(rec, 'a', true);
    expect(introducedSounds(rec)).toEqual(['s', 'a', 't']);
    recordAnswer(rec, 't', false);
    expect(introducedSounds(rec)).toEqual(['s', 'a', 't', 'p']);
  });

  it('mastery needs 3 first-try hits over 2 sittings, last one a hit', () => {
    const rec = freshRecord();
    for (let i = 0; i < 4; i++) recordAnswer(rec, 's', true);
    expect(isMastered(rec.sounds.s)).toBe(false); // one sitting only
    rec.sittings = 1;
    recordAnswer(rec, 's', true);
    expect(isMastered(rec.sounds.s)).toBe(true);
    expect(soundState(rec, 's')).toBe('mastered');
    recordAnswer(rec, 's', false);
    expect(soundState(rec, 's')).toBe('practicing');
  });

  it('a mastered unit opens the next; 80% mastered with every sound tried is enough', () => {
    const rec = master(freshRecord(), 'u1');
    expect(unitMastered(rec, UNITS[0])).toBe(true);
    expect(openUnits(rec).map((u) => u.id)).toEqual(['u1', 'u2']);
    expect(currentUnit(rec).id).toBe('u2');
    expect(soundState(rec, 'm')).toBe('frontier');

    const part = master(freshRecord(), 'u1');
    part.sounds.n = { ...part.sounds.n, lastHit: false };
    expect(unitMastered(part, UNITS[0])).toBe(true); // 5 of 6
    part.sounds.i = { ...part.sounds.i, lastHit: false };
    expect(unitMastered(part, UNITS[0])).toBe(false); // 4 of 6
  });

  it('digraphs need all of units 1 to 6', () => {
    const rec = master(freshRecord(), 'u1', 'u2', 'u3', 'u4', 'u5');
    expect(soundState(rec, 'sh')).toBe('locked');
    master(rec, 'u6');
    expect(soundState(rec, 'sh')).toBe('frontier');
  });

  it('readable words use only introduced sounds', () => {
    const rec = freshRecord();
    expect(readableWords(rec)).toEqual([]);
    for (const id of ['s', 'a', 't']) recordAnswer(rec, id, true);
    recordAnswer(rec, 'p', true);
    expect(readableWords(rec)).toEqual(expect.arrayContaining(['at', 'sat', 'tap', 'pat', 'sap']));
    expect(readableWords(rec)).not.toContain('pin');
    expect(readableSentences(rec)).toEqual([]);
    const all = master(freshRecord(), 'u1');
    expect(readableSentences(all)).toEqual(['an ant sat', 'tap a pan', 'a pin in a tin']);
  });
});

describe('adaptive sittings', () => {
  it('a sitting is 5 or 6 prompts with 1 or 2 stretches, never opening on one', () => {
    const rec = master(freshRecord(), 'u1');
    recordAnswer(rec, 'm', false);
    for (let seed = 1; seed < 40; seed++) {
      const plan = planSitting(rec, seededRng(seed));
      expect(plan.length).toBeGreaterThanOrEqual(5);
      expect(plan.length).toBeLessThanOrEqual(6);
      const stretch = plan.filter((p) => p.kind === 'stretch').length;
      expect(stretch).toBeGreaterThanOrEqual(1);
      expect(stretch).toBeLessThanOrEqual(2);
      expect(plan[0].kind).not.toBe('stretch');
      for (let i = 1; i < plan.length; i++) expect(plan[i].sound, `seed ${seed}`).not.toBe(plan[i - 1].sound);
    }
  });

  it('a brand-new child still gets a full sitting from the first sounds', () => {
    const plan = planSitting(freshRecord(), seededRng(3));
    expect(plan.length).toBeGreaterThanOrEqual(5);
    expect(new Set(plan.map((p) => p.sound))).toEqual(new Set(['s', 'a']));
  });

  it('every fourth sitting brings back a mastered sound from an earlier unit', () => {
    const rec = master(freshRecord(), 'u1');
    rec.sittings = 4;
    const plan = planSitting(rec, seededRng(5));
    const review = plan.filter((p) => p.kind === 'review');
    expect(review).toHaveLength(1);
    expect(UNITS[0].sounds).toContain(review[0].sound);
    rec.sittings = 5;
    expect(planSitting(rec, seededRng(5)).some((p) => p.kind === 'review')).toBe(false);
  });

  it('frontier lists new sounds first, then the shakiest', () => {
    const rec = master(freshRecord(), 'u1');
    recordAnswer(rec, 'm', false);
    recordAnswer(rec, 'm', false);
    expect(frontierSounds(rec)).toEqual(['d', 'm']);
  });

  it('two misses in a row step down to an easy win, then the sound again with help', () => {
    const rec = master(freshRecord(), 'u1');
    const plan = [
      { sound: 's', kind: 'win' as const, scaffold: false },
      { sound: 'm', kind: 'stretch' as const, scaffold: false },
      { sound: 'a', kind: 'win' as const, scaffold: false },
      { sound: 't', kind: 'win' as const, scaffold: false },
      { sound: 'm', kind: 'stretch' as const, scaffold: false },
    ];
    const sit = new PhonicsSitting(rec, seededRng(1), plan);
    sit.answer(0);
    expect(sit.current?.sound).toBe('m');
    sit.answer(2);
    expect(rec.sounds.m.consecutiveMisses).toBe(2);
    expect(sit.current?.kind).toBe('confidence');
    expect(sit.current?.sound).not.toBe('m');
    expect(isMastered(rec.sounds[sit.current!.sound])).toBe(true);
    sit.answer(0);
    sit.answer(0); // one more prompt between
    expect(sit.current).toEqual({ sound: 'm', kind: 'rescaffold', scaffold: true });
    // The later plain "m" was replaced by the scaffolded one.
    expect(sit.answer(0)?.sound).toBe('m');
    while (!sit.done) expect(sit.answer(0)?.sound).not.toBe('m');
    expect(rec.sounds.m.consecutiveMisses).toBe(0);
  });

  it('one miss does not step down', () => {
    const rec = master(freshRecord(), 'u1');
    const sit = new PhonicsSitting(rec, seededRng(2), [
      { sound: 'm', kind: 'stretch', scaffold: false },
      { sound: 's', kind: 'win', scaffold: false },
    ]);
    sit.answer(1);
    expect(sit.current?.kind).toBe('win');
    expect(sit.remaining).toBe(1);
  });
});

describe('ladder store', () => {
  function memStore() {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
  }

  it('keeps each child separately and round-trips', () => {
    const kv = memStore();
    const store = new LadderStore(kv);
    const a = master(freshRecord(), 'u1');
    store.save('kid-a', a);
    expect(store.load('kid-a')).toEqual(a);
    expect(store.load('kid-b')).toEqual(freshRecord());
    expect(kv.m.has(LADDER_KEY)).toBe(true);
  });

  it('forgets one child and keeps the others', () => {
    const kv = memStore();
    const store = new LadderStore(kv);
    const a = master(freshRecord(), 'u1');
    store.save('kid-a', a);
    store.save('kid-b', a);
    store.forget('kid-a');
    expect(store.load('kid-a')).toEqual(freshRecord());
    expect(store.load('kid-b')).toEqual(a);
    expect(() => store.forget('nobody')).not.toThrow();
    expect(() => new LadderStore(null).forget('x')).not.toThrow();
  });

  it('loads broken or unknown data as a fresh start', () => {
    expect(parseLadders('nope').children).toEqual({});
    expect(parseLadders('{"children":{"k":{"sittings":-3,"sounds":{"zz":{"attempts":2},"s":{"attempts":1,"firstTryHits":9}}}}}').children.k).toEqual({
      sittings: 0,
      sounds: { s: { attempts: 1, firstTryHits: 1, streak: 0, consecutiveMisses: 0, sessionsSeen: 0, lastSitting: -1, lastHit: false, knownIn: 1, knownSitting: -1 } },
    });
    const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    const store = new LadderStore(broken);
    expect(store.load('x')).toEqual(freshRecord());
    expect(() => store.save('x', freshRecord())).not.toThrow();
    expect(new LadderStore(null).load('x')).toEqual(freshRecord());
  });
});
