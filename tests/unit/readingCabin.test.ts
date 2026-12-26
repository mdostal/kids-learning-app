import { describe, expect, it } from 'vitest';
import { IGNORED, seededRng } from '../../src/core/activities/rules';
import { LetterSounds } from '../../src/core/activities/letters/letter-sounds';
import { freshRecord, isMastered, recordAnswer, UNITS, type LadderRecord } from '../../src/core/activities/letters/phonemeLadder';
import { BOOK_PAGES, BOOK_PICTURES, ReadReveal, SENTENCE_PICTURES } from '../../src/core/activities/letters/read-reveal';
import { SlideBlend, SlideTrack } from '../../src/core/activities/letters/slide-blend';
import { BENCH_TILES, SCAFFOLD_TILES, SoundBench } from '../../src/core/activities/letters/sound-bench';
import { PHONICS_WORDS } from '../../src/core/activities/letters/words';
import { artSize } from '../../src/scenes/textures';

const SEEDS = [1, 2, 3, 42, 1234, 99999];
const SATPIN = UNITS[0].sounds;

function masterUnit1(): LadderRecord {
  const rec = freshRecord();
  for (const id of SATPIN) {
    for (let sitting = 0; sitting < 2; sitting++) {
      rec.sittings = sitting;
      recordAnswer(rec, id, true);
      recordAnswer(rec, id, true);
    }
  }
  return rec;
}

/** Play a whole bench sitting, always right, and return how many find rounds it had. */
function playBench(b: SoundBench): number {
  let finds = 0;
  for (let guard = 0; guard < 40 && !b.done; guard++) {
    const r = b.current!;
    if (r.step === 'find') finds++;
    else r.sounds.forEach((_, i) => b.slide(i));
    expect(b.answer(r.answer).verdict).toBe('right');
  }
  expect(b.done).toBe(true);
  return finds;
}

describe('Reading Cabin picture words (Units 1–9)', () => {
  it('cover all 9 units with valid unit words, unique pictures, and valid sentence pictures', () => {
    const pics = PHONICS_WORDS.map((w) => w.picture);
    expect(new Set(pics).size).toBe(pics.length);
    const allUnitWords = new Set(UNITS.flatMap((u) => u.words));
    const allUnitSentences = new Set(UNITS.flatMap((u) => u.sentences ?? []));
    for (const w of PHONICS_WORDS) {
      expect(allUnitWords.has(w.word), w.word).toBe(true);
      expect(artSize(w.picture).width, w.picture).toBeGreaterThan(0);
    }
    // Every phonics unit (u1..u9) has at least one pictured decodable word
    const wordSet = new Set(PHONICS_WORDS.map((w) => w.word));
    for (const u of UNITS) {
      expect(u.words.some((w) => wordSet.has(w)), `${u.id} has pictured word`).toBe(true);
    }
    for (const p of BOOK_PICTURES) expect(artSize(p).width, p).toBeGreaterThan(0);
    for (const s of Object.keys(SENTENCE_PICTURES)) expect(allUnitSentences.has(s), s).toBe(true);
  });
});

describe('slide track', () => {
  it('passes tiles in order, says skipped ones, ignores going back', () => {
    const t = new SlideTrack(['s', 'a', 't']);
    expect(t.reach(0)).toEqual(['s']);
    expect(t.reach(0)).toEqual([]);
    expect(t.reach(2)).toEqual(['a', 't']);
    expect(t.complete).toBe(true);
    expect(t.reach(1)).toEqual([]);
    expect(t.reach(9)).toEqual([]);
  });
});

describe('Sound Bench', () => {
  it('a new child gets a sitting of 5-6 finds on s and a, two tiles each, no blend yet', () => {
    for (const seed of SEEDS) {
      const rec = freshRecord();
      const b = new SoundBench('easy', seededRng(seed), rec);
      expect(rec.sittings).toBe(1);
      const r = b.current!;
      expect(r.step).toBe('find');
      expect(r.choices).toHaveLength(2);
      expect(new Set(r.choices)).toEqual(new Set(['s', 'a']));
      const finds = playBench(b);
      expect(finds).toBeGreaterThanOrEqual(5);
      expect(finds).toBeLessThanOrEqual(6);
      expect(rec.sounds.s.attempts + rec.sounds.a.attempts).toBe(finds);
    }
  });

  it('a wrong tile hints (twice, then the glow on the third) and never moves on; the ladder records the miss', () => {
    const rec = masterUnit1();
    const b = new SoundBench('easy', seededRng(7), rec);
    const r = b.current!;
    expect(r.choices).toHaveLength(BENCH_TILES);
    const wrongTile = r.choices.find((c) => c !== r.answer)!;
    expect(b.answer(wrongTile)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(b.answer(wrongTile)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(b.current).toBe(r);
    expect(b.answer(wrongTile)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(b.current).toBe(r);
    expect(b.answer('zz')).toBe(IGNORED);
    expect(b.answer(r.answer).verdict).toBe('right');
    expect(rec.sounds[r.answer].lastHit).toBe(false);
  });

  it('two misses step down: an easy win, then the sound again on a 2-tile board', () => {
    const rec = masterUnit1();
    const b = new SoundBench('easy', seededRng(11), rec);
    // Find the first stretch prompt (a Unit 2 sound) and miss it twice.
    while (b.current?.step === 'find' && b.current.prompt.kind !== 'stretch') b.answer(b.current.answer);
    const r = b.current!;
    expect(r.step).toBe('find');
    const missed = r.answer;
    const wrongTile = r.choices.find((c) => c !== missed)!;
    // The step-down is its own rule (phonemeLadder): it still comes after two misses, before the glow on the third.
    expect(b.answer(wrongTile).hint).toBe('say');
    expect(b.answer(wrongTile).hint).toBe('say');
    b.answer(missed);
    const next = b.current!;
    expect(next.step === 'find' && next.prompt.kind).toBe('confidence');
    expect(isMastered(rec.sounds[next.answer])).toBe(true);
    b.answer(next.answer);
    let back = b.current!;
    while (back.step === 'find' && back.answer !== missed) {
      b.answer(back.answer);
      back = b.current!;
    }
    expect(back.step === 'find' && back.prompt.scaffold).toBe(true);
    expect(back.choices).toHaveLength(SCAFFOLD_TILES);
  });

  it('ends on a blend once two picture words are readable; the picture waits for the slide', () => {
    const rec = masterUnit1();
    const b = new SoundBench('easy', seededRng(5), rec);
    while (b.current?.step === 'find') b.answer(b.current.answer);
    const r = b.current!;
    expect(r.step).toBe('blend');
    expect(r.choices).toHaveLength(2);
    expect(b.answer(r.answer)).toBe(IGNORED);
    expect(b.slide(r.sounds.length - 1)).toEqual(r.sounds);
    expect(b.answer(r.answer)).toMatchObject({ verdict: 'right', done: true });
    expect(b.star).toBe(true);
  });
});

describe('Sound Bee', () => {
  it('asks SATPIN sounds only: 3 tiles on Easy, 4 on Hard', () => {
    for (const seed of SEEDS) {
      const easy = new LetterSounds('easy', seededRng(seed), undefined, 'sound-bee');
      const hard = new LetterSounds('hard', seededRng(seed), undefined, 'sound-bee');
      for (const r of easy.rounds) {
        expect(r.choices).toHaveLength(3);
        for (const c of r.choices) expect(SATPIN).toContain(c);
      }
      for (const r of hard.rounds) expect(r.choices).toHaveLength(4);
    }
  });
});

describe('Slide Sled', () => {
  it('a full ride of Unit 1 words; the picture tap waits for the slide', () => {
    for (const seed of SEEDS) {
      const g = new SlideBlend('easy', seededRng(seed), freshRecord());
      expect(g.rounds).toHaveLength(4);
      for (const r of g.rounds) {
        expect(r.choices).toHaveLength(2);
        expect(new Set(r.choices.map((c) => g.word(c).picture)).size).toBe(2);
        const other = r.choices.find((c) => c !== r.answer)!;
        expect(other[0]).not.toBe(r.answer[0]);
      }
      while (!g.done) {
        const r = g.current!;
        expect(g.answer(r.answer)).toBe(IGNORED);
        r.sounds.forEach((_, i) => expect(g.slide(i)).toEqual([r.sounds[i]]));
        const other = r.choices.find((c) => c !== r.answer)!;
        expect(g.answer(other).verdict).toBe('wrong');
        expect(g.answer(r.answer).verdict).toBe('right');
      }
      expect(g.points).toBe(4);
    }
  });

  it('Hard has 3 pictures and 5 rides; readable words come first', () => {
    const rec = freshRecord();
    for (const id of ['s', 'a', 't', 'p']) recordAnswer(rec, id, true);
    const g = new SlideBlend('hard', seededRng(3), rec);
    expect(g.rounds).toHaveLength(5);
    for (const r of g.rounds) expect(r.choices).toHaveLength(3);
    expect(['tap', 'pat']).toContain(g.rounds[0].answer);
  });
});

describe('Story Book', () => {
  it('3 pages; a page turns only when read to the end; nothing is ever wrong', () => {
    for (const seed of SEEDS) {
      const b = new ReadReveal('easy', seededRng(seed), freshRecord());
      expect(b.pages).toHaveLength(BOOK_PAGES);
      expect(b.pages.every((p) => !p.sentence)).toBe(true);
      while (!b.done) {
        const p = b.current!;
        expect(b.finishPage()).toBe(IGNORED);
        b.slide(0);
        expect(b.finishPage()).toBe(IGNORED);
        b.slide(p.tiles.length - 1);
        const out = b.finishPage();
        expect(out.verdict).toBe('right');
      }
      expect(b.points).toBe(BOOK_PAGES);
    }
  });

  it('on Hard, once Unit 1 is read, the last page is a sentence with its picture', () => {
    const b = new ReadReveal('hard', seededRng(2), masterUnit1());
    const last = b.pages[b.pages.length - 1];
    expect(last.sentence).toBe(true);
    expect(last.tiles).toEqual(last.text.split(' '));
    expect(last.picture).toBe(SENTENCE_PICTURES[last.text]);
    expect(new ReadReveal('hard', seededRng(2), freshRecord()).pages.some((p) => p.sentence)).toBe(false);
  });
});
