import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { MODES } from '../../src/core/progress';
import { SpinBlocks, makeBlock } from '../../src/core/activities/letters/spin-blocks';
import { HolidayWords } from '../../src/core/activities/letters/holiday-words';
import { LetterWheel } from '../../src/core/activities/letters/letter-wheel';
import { FindLetter, LOOK_ALIKE } from '../../src/core/activities/letters/find-letter';
import { MissingLetter, gapDistractors } from '../../src/core/activities/letters/missing-letter';
import { PictureWord } from '../../src/core/activities/letters/picture-word';
import { ALL_WORDS, ALPHABET, CVC_WORDS, FOUR_WORDS, HOLIDAY_WORDS, LEVELS, levelFor } from '../../src/core/activities/letters/words';
import { hasGlyph } from '../../src/core/letters/strokes';

const SEEDS = [1, 2, 3, 42, 1234, 99999];

/** Spin block i until it locks; returns the outcome of the locking spin. */
function spinToLock(g: SpinBlocks | HolidayWords, i: number) {
  for (let n = 0; n < 30; n++) {
    const r = g.spin(i, 1);
    if (r.out.verdict === 'right') return r;
    expect(r.out.verdict).toBe('ignored');
  }
  throw new Error('block never locked');
}

describe('word lists', () => {
  it('start with 3-letter words, each with a picture', () => {
    expect(CVC_WORDS.length).toBeGreaterThanOrEqual(20);
    for (const w of CVC_WORDS) {
      expect(w.word).toMatch(/^[a-z]{3}$/);
      expect(w.picture).toMatch(/^[a-z-]+$/);
    }
    for (const w of FOUR_WORDS) expect(w.word).toMatch(/^[a-z]{4}$/);
  });

  it('no word twice, and every letter can be drawn', () => {
    const all = [...CVC_WORDS, ...FOUR_WORDS].map((w) => w.word);
    expect(new Set(all).size).toBe(all.length);
    for (const w of [...all, ...HOLIDAY_WORDS.map((h) => h.word)]) for (const ch of w) expect(hasGlyph(ch)).toBe(true);
  });

  it('holiday words belong to a holiday world and a level', () => {
    for (const w of HOLIDAY_WORDS) {
      expect(['christmas', 'hanukkah', 'kwanzaa']).toContain(w.world);
      expect([1, 2]).toContain(w.level);
    }
    for (const lv of LEVELS['holiday-words']) expect(HOLIDAY_WORDS.filter((w) => w.level === lv.level).length).toBeGreaterThanOrEqual(lv.rounds);
  });

  it('Easy plays level 1 and Hard the last level', () => {
    expect(levelFor('spin-blocks', 'easy')).toBe(LEVELS['spin-blocks'][0]);
    expect(levelFor('spin-blocks', 'hard')).toBe(LEVELS['spin-blocks'][2]);
    expect(levelFor('spin-blocks', 'easy', 2)).toBe(LEVELS['spin-blocks'][1]);
  });
});

describe('spin the blocks', () => {
  it.each(SEEDS)('seed %i: a 3-letter block has the right letter and never starts on it', (seed) => {
    const rng = seededRng(seed);
    for (const l of ALPHABET) {
      const b = makeBlock(rng, l, 3);
      expect(b.ring).toHaveLength(3);
      expect(new Set(b.ring).size).toBe(3);
      expect(b.ring).toContain(l);
      expect(b.ring[b.face]).not.toBe(l);
    }
  });

  it('Easy blocks have 3 letters; Hard blocks have the whole alphabet and only peek at the word', () => {
    const easy = new SpinBlocks('easy', seededRng(1));
    const hard = new SpinBlocks('hard', seededRng(1));
    expect(easy.current!.blocks.every((b) => b.ring.length === 3)).toBe(true);
    expect(hard.current!.blocks.every((b) => b.ring.join('') === ALPHABET.join(''))).toBe(true);
    expect(easy.peek).toBe(false);
    expect(hard.peek).toBe(true);
  });

  it('a block spins forward and back through its letters', () => {
    const g = new SpinBlocks('hard', seededRng(7));
    const b = g.current!.blocks[0];
    b.face = ALPHABET.indexOf(b.target === 'a' ? 'm' : 'a');
    const start = b.face;
    const fwd = g.spin(0, 1);
    expect(fwd.letter).toBe(ALPHABET[(start + 1) % 26]);
    // Back twice from there, wrapping around the ring if needed.
    if (fwd.out.verdict !== 'right') {
      const back = g.spin(0, -1);
      expect(back.letter).toBe(ALPHABET[start]);
    }
  });

  it('landing on the right letter locks the block, and a locked block does not spin', () => {
    const g = new SpinBlocks('easy', seededRng(3));
    const r = spinToLock(g, 0);
    expect(r.letter).toBe(g.current!.blocks[0].target);
    expect(r.out).toMatchObject({
      verdict: 'right',
      roundDone: false,
      done: false,
    });
    expect(g.current!.blocks[0].locked).toBe(true);
    expect(g.spin(0).out.verdict).toBe('ignored');
    expect(g.letter(0)).toBe(g.current!.blocks[0].target);
    expect(g.points).toBe(1);
  });

  it('resting on a wrong letter says the sound twice, then shows it in the word on the third; it costs nothing', () => {
    const g = new SpinBlocks('easy', seededRng(5));
    // Blocks never start on their letter.
    expect(g.settle(1)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.settle(1)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.settle(1)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.points).toBe(0);
    expect(g.current!.blocks[1].locked).toBe(false);
    // The next letter starts with a fresh ladder.
    spinToLock(g, 1);
    expect(g.settle(0)).toMatchObject({ hint: 'say' });
    expect(g.settle(0)).toMatchObject({ hint: 'say' });
    expect(g.settle(0)).toMatchObject({ hint: 'show' });
    // Resting on the right letter, or on a locked block, is no mistake.
    expect(g.settle(1).verdict).toBe('ignored');
  });

  it.each(MODES)('%s: a finished word gives the check and points, and the last word the star', (mode) => {
    for (const seed of SEEDS) {
      const g = new SpinBlocks(mode, seededRng(seed));
      const words = g.rounds.length;
      let letters = 0;
      for (let w = 0; w < words; w++) {
        const r = g.current!;
        r.blocks.forEach((_, i) => {
          const out = spinToLock(g, i).out;
          letters++;
          const last = i === r.blocks.length - 1;
          expect(out).toMatchObject({
            verdict: 'right',
            roundDone: last,
            done: last && w === words - 1,
          });
        });
        expect(r.blocks.every((b) => b.locked)).toBe(true);
      }
      expect(g.points).toBe(letters);
      expect(g.star).toBe(true);
      expect(g.spin(0).out.verdict).toBe('ignored');
      expect(g.settle(0).verdict).toBe('ignored');
    }
  });

  it('words in one game are all different', () => {
    for (const seed of SEEDS) {
      const words = new SpinBlocks('easy', seededRng(seed)).rounds.map((r) => r.word.word);
      expect(new Set(words).size).toBe(words.length);
    }
  });
});

describe('holiday words', () => {
  it('Easy uses level-1 holiday words on 3-letter blocks; Hard longer words, 4-letter blocks, peek', () => {
    for (const seed of SEEDS) {
      const easy = new HolidayWords('easy', seededRng(seed));
      const hard = new HolidayWords('hard', seededRng(seed));
      expect(easy.rounds.every((r) => r.word.level === 1 && r.blocks.every((b) => b.ring.length === 3))).toBe(true);
      expect(hard.rounds.every((r) => r.word.level === 2 && r.blocks.every((b) => b.ring.length === 4))).toBe(true);
      expect(hard.peek).toBe(true);
    }
  });

  it.each(MODES)('%s: plays to the star', (mode) => {
    const g = new HolidayWords(mode, seededRng(11));
    while (!g.done) g.current!.blocks.forEach((_, i) => spinToLock(g, i));
    expect(g.star).toBe(true);
  });
});

describe('letter wheel', () => {
  it('Easy repeats the sound after a wrong letter and uses 3-letter words; Hard does not, with 4-letter words', () => {
    const easy = new LetterWheel('easy', seededRng(1));
    const hard = new LetterWheel('hard', seededRng(1));
    expect(easy.sayAgain).toBe(true);
    expect(hard.sayAgain).toBe(false);
    expect(easy.rounds.every((r) => r.word.word.length === 3)).toBe(true);
    expect(hard.rounds.every((r) => r.word.word.length === 4)).toBe(true);
  });

  it('a wrong letter never fills a block: hint twice, then show-me on the third', () => {
    const g = new LetterWheel('easy', seededRng(2));
    const wrong = ALPHABET.find((l) => l !== g.next)!;
    expect(g.pick(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.pick(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.pick(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.current!.filled).toBe(0);
    expect(g.points).toBe(0);
    expect(g.pick('?').verdict).toBe('ignored');
  });

  it.each(MODES)('%s: letters in order fill the word, finish it, and earn the star', (mode) => {
    const g = new LetterWheel(mode, seededRng(4));
    let n = 0;
    while (!g.done) {
      const r = g.current!;
      for (let i = 0; i < r.word.word.length; i++) {
        const out = g.pick(g.next);
        n++;
        expect(out).toMatchObject({
          verdict: 'right',
          roundDone: i === r.word.word.length - 1,
        });
      }
    }
    expect(g.points).toBe(n);
    expect(g.pick('a').verdict).toBe('ignored');
  });
});

describe('find the letter', () => {
  it.each(SEEDS)('seed %i: Easy has 3 flowers and a sign; Hard 6 flowers, voice only, with look-alikes', (seed) => {
    const easy = new FindLetter('easy', seededRng(seed));
    const hard = new FindLetter('hard', seededRng(seed));
    expect(easy.showSign).toBe(true);
    expect(hard.showSign).toBe(false);
    for (const r of easy.rounds) {
      expect(r.choices).toHaveLength(3);
      expect(r.choices).toContain(r.answer);
      // No look-alike pair on the same screen in Easy.
      for (const c of r.choices) expect(r.choices).not.toContain(LOOK_ALIKE[c] ?? '-');
    }
    for (const r of hard.rounds) {
      expect(r.choices).toHaveLength(6);
      expect(new Set(r.choices).size).toBe(6);
    }
    expect(hard.rounds.some((r) => LOOK_ALIKE[r.answer] && r.choices.includes(LOOK_ALIKE[r.answer]))).toBe(true);
  });

  it.each(SEEDS)('seed %i: never the same letter twice in a row', (seed) => {
    for (const mode of MODES) {
      const t = new FindLetter(mode, seededRng(seed)).rounds.map((r) => r.answer);
      for (let i = 1; i < t.length; i++) expect(t[i]).not.toBe(t[i - 1]);
    }
  });

  // The same in every way of playing (Play too): a hint twice, then the glow on the third wrong try.
  it.each(MODES)('%s: wrong flower hints twice and glows on the third, right flower moves on, last earns the star', (mode) => {
    const g = new FindLetter(mode, seededRng(9));
    const r = g.current!;
    const wrong = r.choices.find((c) => c !== r.answer)!;
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.points).toBe(0);
    expect(g.current).toBe(r);
    expect(g.answer('not-there').verdict).toBe('ignored');
    while (!g.done) expect(g.answer(g.current!.answer).verdict).toBe('right');
    expect(g.points).toBe(g.rounds.length);
  });
});

describe('missing letter', () => {
  it('the gap is the first letter in Easy and the middle letter in Hard', () => {
    for (const seed of SEEDS) {
      expect(new MissingLetter('easy', seededRng(seed)).rounds.every((r) => r.gap === 0)).toBe(true);
      expect(new MissingLetter('hard', seededRng(seed)).rounds.every((r) => r.gap === 1)).toBe(true);
      expect(new MissingLetter('easy', seededRng(seed), 2).rounds.every((r) => r.gap === 2)).toBe(true);
    }
  });

  it('a wrong bubble never makes another real word', () => {
    expect(gapDistractors('cat', 0)).not.toContain('h'); // hat
    expect(gapDistractors('pan', 1)).not.toContain('e'); // pen
    for (const seed of SEEDS)
      for (const mode of MODES)
        for (const r of new MissingLetter(mode, seededRng(seed)).rounds) {
          expect(r.choices).toHaveLength(3);
          expect(r.choices).toContain(r.answer);
          for (const c of r.choices.filter((x) => x !== r.answer)) {
            const made = r.word.word.slice(0, r.gap) + c + r.word.word.slice(r.gap + 1);
            expect(ALL_WORDS.has(made)).toBe(false);
          }
        }
  });

  it.each(MODES)('%s: plays to the star with a hint on a wrong bubble (twice, then the glow on the third)', (mode) => {
    const g = new MissingLetter(mode, seededRng(2));
    const r = g.current!;
    const wrong = r.choices.find((c) => c !== r.answer)!;
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.points).toBe(0);
    while (!g.done) g.answer(g.current!.answer);
    expect(g.star).toBe(true);
  });
});

describe('picture and word', () => {
  it('Easy and the middle level use words with different first letters; Hard differs in the middle letter', () => {
    for (const seed of SEEDS) {
      for (const r of new PictureWord('easy', seededRng(seed)).rounds) expect(new Set(r.cards.map((w) => w.word[0])).size).toBe(3);
      for (const r of new PictureWord('hard', seededRng(seed)).rounds) {
        expect(new Set(r.cards.map((w) => w.word[1])).size).toBe(3);
        expect(new Set(r.cards.map((w) => w.word[0] + w.word[2])).size).toBe(1);
      }
    }
    expect(new PictureWord('easy', seededRng(1)).spoken).toBe(true);
    expect(new PictureWord('hard', seededRng(1)).spoken).toBe(false);
  });

  it.each(MODES)('%s: a card on the wrong picture hints twice, then glows on the third; matching all three finishes the round', (mode) => {
    const g = new PictureWord(mode, seededRng(6));
    const [a, b] = g.current!.cards;
    expect(g.place(a.word, b.word)).toMatchObject({
      verdict: 'wrong',
      hint: 'say',
    });
    expect(g.place(a.word, b.word)).toMatchObject({
      verdict: 'wrong',
      hint: 'say',
    });
    expect(g.place(a.word, b.word)).toMatchObject({
      verdict: 'wrong',
      hint: 'show',
    });
    expect(g.points).toBe(0);
    let n = 0;
    while (!g.done) {
      const r = g.current!;
      r.cards.forEach((c, i) => {
        const out = g.place(c.word, c.word);
        n++;
        expect(out).toMatchObject({ verdict: 'right', roundDone: i === 2 });
      });
      expect(g.place(r.cards[0].word, r.cards[0].word).verdict).toBe('ignored');
    }
    expect(g.points).toBe(n);
    expect(g.star).toBe(true);
  });
});
