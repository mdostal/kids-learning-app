import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { EXTRA_WORDS, SentenceBuilder, SENTENCES, sentenceText } from '../../src/core/activities/letters/sentence-builder';
import { BEE_WORDS, BOARD_ROWS, SpellingBee, subsetRow } from '../../src/core/activities/letters/spelling-bee';
import { ALPHABET } from '../../src/core/activities/letters/words';
import { glyphStrokes, LETTER_AT } from '../../src/core/activities/writing/geometry';
import type { TraceActivity } from '../../src/core/activities/writing/tracing';
import { CARD_FRONTS, CARD_STICKERS, CARD_WORDS, GreetingCard, MyName, nameFor, nameLetters, WORD_WIDTH, WriteWords } from '../../src/core/activities/writing/words';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { hasGlyph } from '../../src/core/letters/strokes';

/*
 * Story K9: SP-14 sentence builder, SP-18 spelling bee (Word Tree), WR-18
 * write words, WR-19 my name, WR-20 greeting card (Paper Porch).
 */

function playItem(a: TraceActivity) {
  if (a.item.kind === 'free') return a.write(a.item.strokes);
  let out = a.trace(a.due!);
  while (!out.roundDone) out = a.trace(a.due!);
  return out;
}

function playAll(a: TraceActivity) {
  let out = playItem(a);
  while (!out.done) {
    expect(a.nextItem()).toBe(true);
    out = playItem(a);
  }
  return out;
}

const inPanel = (p: { x: number; y: number }, pad = 24) => p.x >= 60 + pad && p.x <= GAME_WIDTH - 60 - pad && p.y >= 230 + pad && p.y <= GAME_HEIGHT - 30 - pad;

describe('SP-14 Sentence builder', () => {
  it('has sentences of 3, 4 and 5 words with a capital first word, and extras that are not in them', () => {
    for (const n of [3, 4, 5]) expect(SENTENCES.filter((s) => s.words.length === n).length, `${n} words`).toBeGreaterThanOrEqual(3);
    for (const s of SENTENCES) {
      expect(s.words[0][0], s.id).toMatch(/[A-Z]/);
      for (const w of s.words.slice(1)) expect(w === 'I' || w === w.toLowerCase(), `${s.id} ${w}`).toBe(true);
      expect(sentenceText(s).endsWith('.')).toBe(true);
    }
    expect(new Set(SENTENCES.map((s) => s.id)).size).toBe(SENTENCES.length);
    for (const e of EXTRA_WORDS) expect(e).toBe(e.toLowerCase());
  });

  it('L1 3 words with the first tile glowing, L2 4 words, L3 5 words plus an extra; tiles never start in order', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const l1 = new SentenceBuilder('easy', seededRng(seed), 1);
      expect(l1.rounds).toHaveLength(3);
      for (const r of l1.rounds) expect(r.tiles).toHaveLength(3);
      expect(l1.glowTile).toBe(l1.dueTile);
      const l2 = new SentenceBuilder('easy', seededRng(seed), 2);
      for (const r of l2.rounds) expect(r.tiles).toHaveLength(4);
      expect(l2.glowTile).toBe(-1);
      const l3 = new SentenceBuilder('hard', seededRng(seed));
      for (const r of l3.rounds) {
        expect(r.tiles).toHaveLength(6);
        const extra = r.tiles.filter((t) => !r.sentence.words.includes(t));
        expect(extra).toHaveLength(1);
        expect(r.sentence.words.map((w) => w.toLowerCase())).not.toContain(extra[0]);
      }
      for (const a of [l1, l2, l3]) for (const r of a.rounds) expect(r.tiles.slice(0, r.sentence.words.length).join(' ')).not.toBe(r.sentence.words.join(' '));
    }
  });

  it('is seeded: the same seed builds the same rounds', () => {
    expect(new SentenceBuilder('easy', seededRng(7), 2).rounds).toEqual(new SentenceBuilder('easy', seededRng(7), 2).rounds);
  });

  it('a tile out of order is a hint twice, then a glow on the third; the right tile scores; the star comes once at the end', () => {
    const a = new SentenceBuilder('hard', seededRng(3));
    const r = a.current!;
    const wrongTile = r.tiles.findIndex((t) => t !== a.due);
    expect(a.place(wrongTile)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.place(wrongTile)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.place(wrongTile)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(a.points).toBe(0);
    expect(a.place(a.dueTile)).toMatchObject({ verdict: 'right', roundDone: false });
    expect(a.place(-1).verdict).toBe('ignored');
    let out = a.place(a.dueTile);
    while (!out.done) out = a.place(a.dueTile);
    expect(a.star).toBe(true);
    expect(a.points).toBe(a.rounds.reduce((n, x) => n + x.sentence.words.length, 0));
    expect(a.place(0).verdict).toBe('ignored');
  });

  it('a placed tile cannot be placed again', () => {
    const a = new SentenceBuilder('easy', seededRng(1), 1);
    const i = a.dueTile;
    a.place(i);
    expect(a.place(i).verdict).toBe('ignored');
  });
});

describe('SP-18 Spelling bee', () => {
  it('L1 3-letter words on one row of their letters plus 2; L2 the full board; L3 4 and 5 letter and sight words', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const l1 = new SpellingBee('easy', seededRng(seed), 1);
      for (const r of l1.rounds) {
        expect(r.word).toHaveLength(3);
        expect(r.board).toHaveLength(1);
        expect(r.board[0]).toHaveLength(new Set(r.word).size + 2);
        for (const ch of r.word) expect(r.board[0]).toContain(ch);
        expect([...r.board[0]].sort()).toEqual(r.board[0]);
      }
      const l2 = new SpellingBee('easy', seededRng(seed), 2);
      for (const r of l2.rounds) {
        expect(r.word).toHaveLength(3);
        expect(r.board.flat()).toEqual(ALPHABET);
      }
      const l3 = new SpellingBee('hard', seededRng(seed));
      for (const r of l3.rounds) {
        expect(r.word.length).toBeGreaterThanOrEqual(4);
        expect(r.word.length).toBeLessThanOrEqual(5);
      }
    }
    expect(BOARD_ROWS.flat()).toEqual(ALPHABET);
    for (const w of [...BEE_WORDS.cvc, ...BEE_WORDS.long]) expect(w, w).toMatch(/^[a-z]{3,5}$/);
    expect(subsetRow(seededRng(1), 'pot', 2)).toHaveLength(5);
  });

  it('a wrong key is a hint twice, then a glow on the third; right keys spell the word; the star comes once', () => {
    const a = new SpellingBee('easy', seededRng(5), 2);
    const wrong = ALPHABET.find((l) => l !== a.due)!;
    expect(a.tap(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.tap(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.tap(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(a.typedSoFar).toBe('');
    expect(a.tap('?').verdict).toBe('ignored');
    const word = a.current!.word;
    expect(a.tap(word[0])).toMatchObject({ verdict: 'right', roundDone: false });
    expect(a.typedSoFar).toBe(word[0]);
    let out = a.tap(a.due!);
    while (!out.done) out = a.tap(a.due!);
    expect(a.star).toBe(true);
    expect(a.tap('a').verdict).toBe('ignored');
  });

  it('a key that is not on the L1 board is not a try', () => {
    const a = new SpellingBee('easy', seededRng(2), 1);
    const off = ALPHABET.find((l) => !a.current!.board[0].includes(l))!;
    expect(a.tap(off).verdict).toBe('ignored');
    expect(a.hints.tries).toBe(0);
  });
});

describe('WR-18 Write words', () => {
  it('L1 traces a 3-letter word, L2 traces then writes it, L3 writes it from hearing it', () => {
    const l1 = new WriteWords('easy', seededRng(1), 1);
    expect(l1.items.map((i) => i.kind)).toEqual(['trace', 'trace']);
    for (const it of l1.items) expect(it.label).toHaveLength(3);
    const l2 = new WriteWords('easy', seededRng(1), 2);
    expect(l2.items.map((i) => i.kind)).toEqual(['trace', 'free', 'trace', 'free']);
    expect(l2.items[0].label).toBe(l2.items[1].label);
    const l3 = new WriteWords('hard', seededRng(1));
    expect(l3.items.map((i) => i.kind)).toEqual(['free', 'free']);
    expect(l3.hearOnly).toBe(true);
    for (const a of [l1, l2, l3]) for (const it of a.items) expect(it.lines, it.label).toBeDefined();
  });

  it('plays to its star; each word has its picture', () => {
    const a = new WriteWords('easy', seededRng(4), 2);
    expect(a.word.picture).toMatch(/^word-|^frog$|^star$|^tree$/);
    expect(playAll(a)).toMatchObject({ done: true });
    expect(a.star).toBe(true);
    expect(a.written).toEqual(a.words.map((w) => w.word));
  });

  it('a not-yet word shows the model; the third not-yet counts once the model writes itself', () => {
    const a = new WriteWords('hard', seededRng(2));
    const other = glyphStrokes('zz', LETTER_AT, 3);
    expect(a.write(other)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.write(other)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(a.write(other)).toMatchObject({ verdict: 'right', roundDone: true });
    expect(a.modelled).toBe(true);
  });

  it('keeps every word, in print and cursive, inside the panel', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8])
      for (const level of [1, 2, 3])
        for (const style of ['print', 'cursive'] as const)
          for (const it of new WriteWords('easy', seededRng(seed), level, style).items) for (const p of it.strokes.flat()) expect(inPanel(p), `${style} ${it.label}`).toBe(true);
  });
});

describe('WR-19 My name', () => {
  it('writes only the letters we have strokes for, capital first, accents taken off', () => {
    expect(nameLetters('mia')).toBe('Mia');
    expect(nameLetters('  José Luis ')).toBe('Jose');
    expect(nameLetters("Zoë-Ann")).toBe('Zoe');
    expect(nameLetters('Ø7x')).toBe('X');
    expect(nameLetters('李')).toBe('');
    expect(nameLetters(undefined)).toBe('');
    expect(nameLetters('Maximilianus')).toBe('Maximilian');
    for (const ch of nameLetters('Ångström').toLowerCase()) expect(hasGlyph(ch)).toBe(true);
  });

  it('with no name set (or none we can draw), uses the badge animal and says so', () => {
    expect(nameFor({ badge: 'owl' })).toEqual({ name: 'Owl', fromBadge: true });
    expect(nameFor({ badge: 'fox', name: '李' })).toEqual({ name: 'Fox', fromBadge: true });
    expect(nameFor({ badge: 'fox', name: 'sam' })).toEqual({ name: 'Sam', fromBadge: false });
  });

  it('L1 finds the first letter among three, then traces it; L2 traces every letter; L3 writes it with no model', () => {
    const l1 = new MyName('easy', seededRng(1), 1, 'Mia');
    expect(l1.items.map((i) => `${i.kind}:${i.label}`)).toEqual(['trace:M']);
    expect(l1.choices).toHaveLength(3);
    expect(l1.choices).toContain('M');
    expect(new Set(l1.choices).size).toBe(3);
    // Tracing waits for the letter to be found.
    expect(l1.trace(l1.due!).verdict).toBe('ignored');
    const wrong = l1.choices.find((c) => c !== 'M')!;
    expect(l1.pick(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(l1.pick('Q') .verdict).toBe(l1.choices.includes('Q') ? 'wrong' : 'ignored');
    expect(l1.pick('M').verdict).toBe('right');
    expect(l1.finding).toBe(false);
    expect(l1.pick('M').verdict).toBe('ignored');
    expect(playAll(l1)).toMatchObject({ done: true });
    const l2 = new MyName('easy', seededRng(1), 2, 'Mia');
    expect(l2.items.map((i) => `${i.kind}:${i.label}`)).toEqual(['trace:M', 'trace:i', 'trace:a']);
    expect(l2.finding).toBe(false);
    const l3 = new MyName('hard', seededRng(1), undefined, 'Mia');
    expect(l3.items.map((i) => `${i.kind}:${i.label}`)).toEqual(['free:M', 'free:i', 'free:a']);
    expect(playAll(l3)).toMatchObject({ done: true });
    expect(l3.shown).toBe('Mia');
  });

  it('keeps every letter of a name inside the panel', () => {
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz') {
      const a = new MyName('hard', seededRng(1), undefined, `A${ch}`);
      for (const it of a.items) for (const p of it.strokes.flat()) expect(inPanel(p), it.label).toBe(true);
    }
  });
});

describe('WR-20 Greeting card', () => {
  it('picks a front, then a word, then writes it; stickers and saving come after the star', () => {
    const a = new GreetingCard('easy', 1, 'Sam');
    expect(a.step).toBe('front');
    expect(a.pickWord('love')).toBe(false);
    expect(a.trace(a.due!).verdict).toBe('ignored');
    expect(a.pickFront('moon')).toBe(false);
    expect(a.pickFront('winter')).toBe(true);
    expect(a.pickWord('name')).toBe(true);
    expect(a.item).toMatchObject({ label: 'Sam', kind: 'trace' });
    expect(a.addSticker()).toBe(false);
    expect(playAll(a)).toMatchObject({ done: true });
    expect(a.star).toBe(true);
    expect(a.step).toBe('decorate');
    for (let i = 0; i < CARD_STICKERS; i++) expect(a.addSticker()).toBe(true);
    expect(a.addSticker()).toBe(false);
    expect(a.save()).toBe(true);
    expect(a.step).toBe('saved');
    expect(a.save()).toBe(false);
  });

  it('L1 traces, L2 writes with a tiny model in the corner, L3 writes free', () => {
    const levels = [1, 2, 3].map((l) => {
      const a = new GreetingCard('easy', l, 'Sam');
      a.pickFront('flowers');
      a.pickWord('joy');
      return a;
    });
    expect(levels.map((a) => `${a.item.kind}:${a.corner}`)).toEqual(['trace:false', 'free:true', 'free:false']);
  });

  it('has a front for winter, flowers, animals and each holiday, and the four words', () => {
    expect(CARD_FRONTS).toEqual(['winter', 'flowers', 'animals', 'christmas', 'hanukkah', 'kwanzaa']);
    expect(CARD_WORDS).toEqual(['love', 'joy', 'hi', 'name']);
  });

  it('fits every word, and the longest name, inside the panel', () => {
    for (const w of CARD_WORDS)
      for (const style of ['print', 'cursive'] as const) {
        const a = new GreetingCard('easy', 1, 'Maximilian', style);
        a.pickFront('animals');
        a.pickWord(w);
        const xs = a.item.strokes.flat().map((p) => p.x);
        expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(WORD_WIDTH + 1);
        for (const p of a.item.strokes.flat()) expect(inPanel(p), `${style} ${w}`).toBe(true);
      }
  });
});
