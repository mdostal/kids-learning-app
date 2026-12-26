import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import {
  freshRecord,
  introducedSounds,
  parseLadders,
  recordAnswer,
  soundsAlike,
  SOUND_ALIKES,
  SOUNDS,
  unitMastered,
  UNITS,
  type LadderRecord,
} from '../../src/core/activities/letters/phonemeLadder';
import {
  glowingStep,
  isOpen,
  liveStars,
  PATH,
  pathLine,
  pathSummary,
  pathWindow,
  planStepSitting,
  refreshStars,
  SOUND_STONES,
  stageFill,
  starsOf,
  stepById,
  STEP_SITTING,
  tileSounds,
  totalStars,
  WINDOW,
} from '../../src/core/activities/letters/readingPath';
import { SoundBench } from '../../src/core/activities/letters/sound-bench';

const SEEDS = [1, 2, 3, 42, 1234, 99999];

/** Answer a sound right on the first try `hits` times, each in its own sitting from `from` on. */
function hit(rec: LadderRecord, id: string, hits: number, from = 0): void {
  for (let i = 0; i < hits; i++) {
    rec.sittings = from + i;
    recordAnswer(rec, id, true);
  }
}

/** Master sounds by the ladder rule: 3 first-try hits over 2 sittings. */
function master(rec: LadderRecord, ids: readonly string[]): void {
  for (const id of ids) {
    hit(rec, id, 2, 0);
    hit(rec, id, 1, 1);
  }
}

const u1 = UNITS[0];
const step = (id: string) => stepById(id)!;

describe('reading path: the stones', () => {
  it('has 23 Sounds, 9 Blend, 9 Words, 9 Sentences and 7 Story stones, in unit order, no Sounds stone for u8', () => {
    const count = (stage: string) => PATH.filter((s) => s.stage === stage).length;
    expect(count('sounds')).toBe(23);
    expect(count('blend')).toBe(9);
    expect(count('words')).toBe(9);
    expect(count('sentences')).toBe(9);
    expect(count('stories')).toBe(7);
    expect(PATH).toHaveLength(57);
    expect(PATH.filter((s) => s.unit.id === 'u8' && s.stage === 'sounds')).toHaveLength(0);
    PATH.forEach((s, i) => expect(s.index).toBe(i));
    for (let i = 1; i < PATH.length; i++) expect(PATH[i].unit.unit).toBeGreaterThanOrEqual(PATH[i - 1].unit.unit);
    expect(new Set(PATH.map((s) => s.id)).size).toBe(PATH.length);
  });

  it('teaches every unit sound once, in the ladder order, one or two new sounds a stone (u5 ff ll ss are spellings of known sounds)', () => {
    for (const unit of UNITS) {
      const stones = SOUND_STONES[unit.id];
      if (unit.id === 'u8') {
        expect(stones).toEqual([]);
        continue;
      }
      expect(stones.flat()).toEqual([...unit.sounds]);
      for (const g of stones) {
        const newSounds = g.filter((id) => !(unit.id === 'u5' && ['ff', 'll', 'ss'].includes(id)));
        expect(g.length === 3 ? newSounds.length : g.length, g.join(' ')).toBeLessThanOrEqual(2);
      }
    }
    expect(PATH[0].sounds).toEqual(['s', 'a']);
  });

  it('starts stories at u3 and sentences at u1', () => {
    expect(PATH.find((s) => s.stage === 'stories')!.unit.id).toBe('u3');
    expect(PATH.find((s) => s.stage === 'sentences')!.unit.id).toBe('u1');
    expect(u1.sentences!.length).toBeGreaterThan(0);
  });
});

describe('reading path: stars and opening', () => {
  it('a new child: only the first stone (s a) is open, and it glows', () => {
    const rec = freshRecord();
    expect(glowingStep(rec).id).toBe('u1-sounds-s-a');
    expect(PATH.filter((s) => isOpen(rec, s)).map((s) => s.id)).toEqual(['u1-sounds-s-a']);
    expect(totalStars(rec)).toBe(0);
  });

  it('one star once every sound is met, two once each was right first time in two sittings, and two stars open the next stone', () => {
    const rec = freshRecord();
    const first = step('u1-sounds-s-a');
    recordAnswer(rec, 's', false);
    expect(liveStars(rec, first)).toBe(0); // a not met yet
    recordAnswer(rec, 'a', true);
    expect(liveStars(rec, first)).toBe(1);
    // Two more sittings: s was missed in the first, so it needs both; a needs one more.
    hit(rec, 's', 2, 1);
    expect(liveStars(rec, first)).toBe(1);
    hit(rec, 'a', 1, 1);
    expect(liveStars(rec, first)).toBe(2);
    expect(isOpen(rec, step('u1-sounds-t-p'))).toBe(true);
    expect(glowingStep(rec).id).toBe('u1-sounds-t-p');
  });

  it('three stars only when every sound is mastered (2 sittings), and kept after a later miss', () => {
    const rec = freshRecord();
    hit(rec, 's', 3, 0); // 3 hits, but in 3 sittings: mastered
    hit(rec, 'a', 3, 5);
    const first = step('u1-sounds-s-a');
    expect(liveStars(rec, first)).toBe(3);
    expect(refreshStars(rec).map((s) => s.id)).toEqual(['u1-sounds-s-a']);
    recordAnswer(rec, 's', false); // the ladder un-masters s
    expect(liveStars(rec, first)).toBe(1 + 1); // live count drops...
    expect(starsOf(rec, first)).toBe(3); // ...the stone keeps its best
    expect(refreshStars(rec)).toEqual([]);
    expect(rec.path!['u1-sounds-s-a']).toBe(3);
  });

  it('a new unit waits for the ladder: u1 stones at two stars do not open u2 until u1 is mastered', () => {
    const rec = freshRecord();
    for (const id of u1.sounds) hit(rec, id, 2, 0); // 2 hits each, one sitting: not mastered
    refreshStars(rec);
    expect(unitMastered(rec, u1)).toBe(false);
    const u2first = step('u2-sounds-m-d');
    // Blend and Words come next while the sounds settle.
    expect(glowingStep(rec).id).toBe('u1-blend');
    rec.path = { ...rec.path, 'u1-blend': 2, 'u1-words': 2 };
    expect(isOpen(rec, u2first)).toBe(false);
    // The glow goes back to the earliest u1 stone still below three stars.
    expect(glowingStep(rec).id).toBe('u1-sounds-s-a');
    master(rec, u1.sounds);
    refreshStars(rec);
    expect(isOpen(rec, u2first)).toBe(true);
    expect(glowingStep(rec).id).toBe('u2-sounds-m-d');
  });

  it('opens Blend, then Words, after the Sounds stones; never a stage not built yet, which the next Sounds stone skips', () => {
    const rec = freshRecord();
    master(rec, u1.sounds);
    refreshStars(rec);
    expect(isOpen(rec, step('u1-blend'))).toBe(true);
    expect(isOpen(rec, step('u1-words'))).toBe(false);
    expect(glowingStep(rec).id).toBe('u1-blend');
    rec.path = { ...rec.path, 'u1-blend': 2 };
    expect(isOpen(rec, step('u1-words'))).toBe(true);
    expect(isOpen(rec, step('u2-sounds-m-d'))).toBe(false);
    rec.path = { ...rec.path, 'u1-words': 2 };
    expect(isOpen(rec, step('u1-sentences'))).toBe(false);
    expect(isOpen(rec, step('u2-sounds-m-d'))).toBe(true);
  });

  it('a stone with stars stays open (a save from before Blend and Words were built keeps its stones)', () => {
    const rec = freshRecord();
    master(rec, [...u1.sounds, ...UNITS[1].sounds]);
    refreshStars(rec);
    expect(starsOf(rec, step('u2-sounds-m-d'))).toBe(3);
    expect(starsOf(rec, step('u1-blend'))).toBe(0);
    expect(isOpen(rec, step('u2-sounds-m-d'))).toBe(true);
    expect(isOpen(rec, step('u2-sounds-g-o'))).toBe(true);
    // The glow takes the child back to the first stone still to play.
    expect(glowingStep(rec).id).toBe('u1-blend');
  });

  it('shows 7 stones: 2 before the glowing one and 4 after (fewer before at the start)', () => {
    const rec = freshRecord();
    const view = pathWindow(rec);
    expect(view).toHaveLength(WINDOW.before + 1 + WINDOW.after);
    expect(view[0].id).toBe('u1-sounds-s-a');
    master(rec, u1.sounds);
    refreshStars(rec);
    const later = pathWindow(rec);
    const glow = glowingStep(rec);
    expect(later.indexOf(glow)).toBe(WINDOW.before);
  });

  it('the ribbon fills each stage by its own stones at two stars', () => {
    const rec = freshRecord();
    hit(rec, 's', 2);
    hit(rec, 'a', 2);
    const fill = stageFill(rec);
    expect(fill.sounds).toBeCloseTo(1 / 23);
    expect(fill.blend).toBe(0);
  });
});

describe('reading path: a Sounds sitting', () => {
  it('the very first stone: 6 prompts, s and a three times each, never the same twice in a row', () => {
    for (const seed of SEEDS) {
      const plan = planStepSitting(freshRecord(), seededRng(seed), PATH[0]);
      expect(plan).toHaveLength(STEP_SITTING.size);
      expect(plan.filter((p) => p.sound === 's')).toHaveLength(3);
      expect(plan.filter((p) => p.sound === 'a')).toHaveLength(3);
      for (let i = 1; i < plan.length; i++) expect(plan[i].sound).not.toBe(plan[i - 1].sound);
    }
  });

  it('with wins to hand: opens on a win, each stone sound twice, 6 in all', () => {
    for (const seed of SEEDS) {
      const rec = freshRecord();
      hit(rec, 's', 2);
      hit(rec, 'a', 2);
      rec.sittings = 3;
      const tp = step('u1-sounds-t-p');
      const plan = planStepSitting(rec, seededRng(seed), tp);
      expect(plan).toHaveLength(6);
      expect(['s', 'a']).toContain(plan[0].sound);
      expect(plan[0].kind).toBe('win');
      expect(plan.filter((p) => p.sound === 't')).toHaveLength(2);
      expect(plan.filter((p) => p.sound === 'p')).toHaveLength(2);
    }
  });

  it('plays through the Sound Bench: the stone is counted when tapped, every answer saved, stars earned', () => {
    const rec = freshRecord();
    const first = PATH[0];
    const bench = new SoundBench('easy', seededRng(7), rec, {
      plan: (r, rng) => planStepSitting(r, rng, first),
      tiles: (r) => tileSounds(r, first, introducedSounds(r)),
    });
    expect(rec.sittings).toBe(1);
    let finds = 0;
    for (let guard = 0; guard < 40 && !bench.done; guard++) {
      const r = bench.current!;
      if (r.step === 'find') finds++;
      else r.sounds.forEach((_, i) => bench.slide(i));
      expect(bench.answer(r.answer).verdict).toBe('right');
    }
    expect(finds).toBe(6);
    refreshStars(rec);
    // One sitting, however well it went, is one star: the second needs another sitting.
    expect(starsOf(rec, first)).toBe(1);
    expect(glowingStep(rec).id).toBe('u1-sounds-s-a');
    const again = new SoundBench('easy', seededRng(8), rec, {
      plan: (r, rng) => planStepSitting(r, rng, first),
      tiles: (r) => tileSounds(r, first, introducedSounds(r)),
    });
    for (let guard = 0; guard < 40 && !again.done; guard++) {
      const r = again.current!;
      if (r.step === 'blend') r.sounds.forEach((_, i) => again.slide(i));
      expect(again.answer(r.answer).verdict).toBe('right');
    }
    refreshStars(rec);
    expect(starsOf(rec, first)).toBeGreaterThanOrEqual(2);
    expect(glowingStep(rec).id).toBe('u1-sounds-t-p');
  });

  it('a find board never shows a sound that sounds the same as the answer', () => {
    const rec = freshRecord();
    for (const unit of UNITS.slice(0, 3)) master(rec, unit.sounds);
    for (const seed of SEEDS) {
      const ck = step('u3-sounds-c-k');
      const bench = new SoundBench('easy', seededRng(seed), rec, {
        plan: (r, rng) => planStepSitting(r, rng, ck),
        tiles: (r) => tileSounds(r, ck, introducedSounds(r)),
      });
      for (let guard = 0; guard < 40 && !bench.done; guard++) {
        const r = bench.current!;
        if (r.step === 'find') {
          for (const other of r.choices) if (other !== r.answer) expect(soundsAlike(other, r.answer), `${other} with ${r.answer}`).toBe(false);
        } else r.sounds.forEach((_, i) => bench.slide(i));
        bench.answer(r.answer);
      }
    }
    expect(SOUND_ALIKES.flat().every((id) => SOUNDS.some((s) => s.id === id))).toBe(true);
  });
});

describe('reading path: saved and shown to grown-ups', () => {
  it('saved stars load back; unknown stones are dropped and counts clamped', () => {
    const raw = JSON.stringify({ v: 1, children: { kid: { sittings: 2, sounds: {}, path: { 'u1-sounds-s-a': 9, 'u1-nope-x': 2, 'bad id!': 3 } } } });
    const rec = parseLadders(raw).children.kid;
    expect(rec.path!['u1-sounds-s-a']).toBe(3);
    refreshStars(rec);
    expect(Object.keys(rec.path!)).toEqual(['u1-sounds-s-a']);
    // An old save with no path loads with no stars.
    expect(parseLadders(JSON.stringify({ v: 1, children: { kid: { sittings: 1, sounds: {} } } })).children.kid.path).toBeUndefined();
  });

  it('the grown-ups line says where the child is, what they know and what they are learning', () => {
    expect(pathLine(pathSummary(freshRecord()))).toBe('Reading path: Sounds, stone 1 of 57 (s a). Knows: no sounds yet. 0 path stars.');
    const rec = freshRecord();
    master(rec, ['s', 'a']);
    hit(rec, 't', 2);
    recordAnswer(rec, 'p', false);
    refreshStars(rec);
    expect(pathLine(pathSummary(rec))).toBe('Reading path: Sounds, stone 2 of 57 (t p). Knows: s, a. Learning: t, p. 4 path stars.');
  });
});
