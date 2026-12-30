import { describe, expect, it } from 'vitest';
import { IGNORED, seededRng } from '../../src/core/activities/rules';
import { BigBlocks, BIG_WORDS } from '../../src/core/activities/letters/big-blocks';
import { COMPOUNDS, CompoundWords, SECOND_HALVES } from '../../src/core/activities/letters/compound-words';
import { LOOK_ALIKES, lookAlike, PRE_PRIMER, PRIMER, SIGHT_PICTURES, sightLineId, SOUND_ALIKES, soundsAlike } from '../../src/core/activities/letters/sight';
import { SightMemory } from '../../src/core/activities/letters/sight-memory';
import { SightPop } from '../../src/core/activities/letters/sight-pop';
import { CHANGES, changedAt, FAMILIES, familyPicture, TREE_WORDS, WordFamily } from '../../src/core/activities/letters/word-family';
import { ALPHABET, LEVELS, VOWELS } from '../../src/core/activities/letters/words';
import { KINDS } from '../../src/core/skills';
import wordLines from '../../content/lines/words.json';
import { artSize } from '../../src/scenes/textures';
import * as L from '../../src/scenes/activities/letters/layout';
import { ACTIVITY_AREA } from '../../src/core/layout';

const SEEDS = [1, 2, 3, 42, 1234, 99999];
const lines = wordLines.lines as Record<string, { text: string }>;

/** Turn the word-family block forward until it spells the asked-for word. */
function spinToTarget(g: WordFamily) {
  const r = g.current!;
  for (let k = 0; k < r.ring.length; k++) {
    const res = g.spin(1);
    if (res.out.verdict === 'right') return res;
  }
  throw new Error('never reached the target');
}

describe('word lists (K11)', () => {
  it('Dolch pre-primer has 40 words and primer 52, none repeated', () => {
    expect(PRE_PRIMER).toHaveLength(40);
    expect(PRIMER).toHaveLength(52);
    expect(new Set([...PRE_PRIMER, ...PRIMER]).size).toBe(92);
  });

  it('every sight word, family word and compound has a spoken line', () => {
    for (const w of [...PRE_PRIMER, ...PRIMER]) expect(lines[sightLineId(w).replace('words.', '')]?.text, w).toBeTruthy();
    for (const w of TREE_WORDS) expect(lines[w]?.text, w).toBeTruthy();
    for (const c of COMPOUNDS) for (const w of [c.word, c.first.word, c.second.word]) expect(lines[w]?.text, w).toBeTruthy();
    for (const w of BIG_WORDS) expect(lines[w.word]?.text, w.word).toBeTruthy();
  });

  it('look-alikes and sound-alikes are real sight words', () => {
    const all = new Set([...PRE_PRIMER, ...PRIMER]);
    for (const g of [...LOOK_ALIKES, ...SOUND_ALIKES]) for (const w of g) expect(all.has(w), w).toBe(true);
    expect(lookAlike('was')).toBe('saw');
    expect(soundsAlike('to', 'two')).toBe(true);
    expect(soundsAlike('to', 'to')).toBe(false);
  });

  it('sight pictures are a known color or 1 to 5 dots', () => {
    for (const [w, p] of Object.entries(SIGHT_PICTURES)) {
      expect([...PRE_PRIMER, ...PRIMER]).toContain(w);
      expect(Boolean(p.color) !== Boolean(p.dots), w).toBe(true);
      if (p.dots) expect(p.dots).toBeGreaterThanOrEqual(1);
    }
  });

  it('families rhyme, changes change one letter, pictures have art', () => {
    for (const f of FAMILIES) for (const w of f.words) expect(w.endsWith(f.rime), w).toBe(true);
    for (const c of CHANGES) expect(() => changedAt(c.from, c.to)).not.toThrow();
    for (const w of TREE_WORDS) {
      const key = familyPicture(w);
      if (key) expect(artSize(key).width, key).toBeGreaterThan(0);
    }
  });

  it('big words are 4 or 5 letters, compounds are first + second', () => {
    for (const w of BIG_WORDS) expect([4, 5]).toContain(w.word.length);
    for (const c of COMPOUNDS) expect(c.word).toBe(c.first.word + c.second.word);
  });

  it('the new activities are in the skills list', () => {
    for (const k of ['word-family', 'sight-pop', 'sight-memory', 'big-blocks', 'compound-words'] as const) {
      expect(KINDS[k]).toBeTruthy();
      expect(KINDS[k].levels).toBe(LEVELS[k].length);
    }
  });
});

describe('SP-11 word families', () => {
  it('L1 and L2 change the first letter in one family; L3 changes the last letter or the vowel', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new WordFamily('easy', seededRng(seed), level);
        expect(g.rounds).toHaveLength(g.config.rounds);
        for (const r of g.rounds) {
          expect(r.target).not.toBe(r.from);
          expect(changedAt(r.from, r.target)).toBe(r.at);
          expect(r.ring).toContain(r.target[r.at]);
          expect(r.ring).toContain(r.from[r.at]);
          expect(new Set(r.ring).size).toBe(r.ring.length);
          if (level < 3) {
            expect(r.at).toBe(0);
            expect(g.family!.words).toContain(r.target);
          }
          if (level === 1) expect(r.ring).toHaveLength(3);
          if (level === 2) expect(r.ring).toEqual(ALPHABET);
          if (level === 3 && VOWELS.includes(r.target[r.at])) expect(r.ring).toEqual(VOWELS);
        }
        // Each round starts on the word the last one made (L1/L2).
        if (level < 3) for (let i = 1; i < g.rounds.length; i++) expect(g.rounds[i].from).toBe(g.rounds[i - 1].target);
      }
  });

  it('spinning is never wrong; making every word gives the star and one fruit each', () => {
    for (const seed of SEEDS) {
      const g = new WordFamily('easy', seededRng(seed), 1);
      expect(g.word).toBe(g.start);
      for (let i = 0; i < g.rounds.length; i++) {
        const { out } = spinToTarget(g);
        expect(out.done).toBe(i === g.rounds.length - 1);
      }
      expect(g.done).toBe(true);
      expect(g.made).toEqual(g.rounds.map((r) => r.target));
      expect(g.points).toBe(g.rounds.length);
      expect(g.spin(1).out).toBe(IGNORED);
    }
  });

  it('resting on another word climbs the hint ladder and says whether it is a real word', () => {
    const g = new WordFamily('easy', seededRng(1), 2);
    // Resting on the starting word is not a try.
    expect(g.settle().out).toBe(IGNORED);
    const r = g.current!;
    while (g.word === r.target || g.word === r.from) g.spin(1);
    const first = g.settle();
    expect(first.out.verdict).toBe('wrong');
    expect(first.real).toBe(TREE_WORDS.has(g.word));
    expect(first.out.hint).toBe('say');
    // The ladder: a hint on the first wrong rest, the glow on the second (RESTING_TRIES_BEFORE_SHOW).
    expect(g.settle().out.hint).toBe('show');
    expect(g.points).toBe(0);
  });
});

describe('SP-12 sight word pop', () => {
  it('bubbles per level, one right bubble, no sound-alikes together', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new SightPop('easy', seededRng(seed), level);
        const list = level === 3 ? PRIMER : PRE_PRIMER;
        expect(g.rounds).toHaveLength(g.config.rounds);
        for (const r of g.rounds) {
          expect(r.choices).toHaveLength(level === 1 ? 2 : 4);
          expect(new Set(r.choices).size).toBe(r.choices.length);
          expect(r.choices.filter((c) => c === r.answer)).toHaveLength(1);
          expect(list).toContain(r.answer);
          for (const a of r.choices) for (const b of r.choices) expect(soundsAlike(a, b), `${a}/${b}`).toBe(false);
          const alike = lookAlike(r.answer);
          if (level === 3 && alike) expect(r.choices).toContain(alike);
        }
      }
  });

  it('a wrong bubble hints; popping every word gives the star', () => {
    const g = new SightPop('easy', seededRng(42), 1);
    const r = g.current!;
    const wrong = r.choices.find((c) => c !== r.answer)!;
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.answer('not-a-bubble')).toBe(IGNORED);
    let last = g.answer(r.answer);
    while (!last.done) last = g.answer(g.current!.answer);
    expect(g.done).toBe(true);
    expect(g.points).toBe(g.config.rounds);
  });
});

describe('SP-13 sight word memory', () => {
  it('pairs per level, each word twice, no sound-alikes; L3 pairs words with pictures', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new SightMemory('easy', seededRng(seed), level);
        expect(g.pairs).toBe(level === 1 ? 4 : 6);
        const words = [...new Set(g.cards.map((c) => c.word))];
        expect(words).toHaveLength(g.pairs);
        for (const w of words) expect(g.cards.filter((c) => c.word === w)).toHaveLength(2);
        for (const a of words) for (const b of words) expect(soundsAlike(a, b)).toBe(false);
        const pics = g.cards.filter((c) => c.face === 'picture');
        if (level < 3) expect(pics).toHaveLength(0);
        else {
          expect(pics.length).toBeGreaterThan(0);
          for (const p of pics) expect(SIGHT_PICTURES[p.word]).toBeTruthy();
        }
        expect(g.config.speak).toBe(level === 1);
      }
  });

  it('a miss is not wrong: it is ignored, flips back, and no hint ladder; no glow after three misses, help only at the threshold', () => {
    const g = new SightMemory('easy', seededRng(3), 2);
    const missPair = (m: number) => {
      // Cards she has not turned yet first: by the 21st miss she has seen every one.
      const all = g.cards.map((_, i) => (i + 2 * m) % g.cards.length).filter((i) => !g.matched.has(i));
      const down = [...all.filter((i) => !g.board.seen.has(i)), ...all.filter((i) => g.board.seen.has(i))];
      const a = down[0];
      return [a, down.find((i) => i !== a && g.cards[i].word !== g.cards[a].word)!];
    };
    // Twelve cards: help is due at 21 misses (before t-118 the partner glowed from the third).
    expect(g.board.helpAt).toBe(21);
    for (let m = 1; m <= 20; m++) {
      const [a, b] = missPair(m);
      expect(g.press(a)).toMatchObject({ kind: 'first', help: null, out: IGNORED });
      expect(g.press(b)).toMatchObject({ kind: 'miss', help: null, out: IGNORED });
      expect(g.missShowing).toBe(true);
      // While the miss shows, a tap on one of the two does nothing.
      expect(g.press(a).out).toBe(IGNORED);
      expect(g.open).toEqual([a, b]);
      g.hideMiss();
      expect(g.open).toEqual([]);
      expect(g.board.misses).toBe(m);
    }
    expect(g.hints.tries).toBe(0); // The ladder was never climbed.
    expect(g.hints.wrong()).toBe('say');
    // The 21st: the look-help, every card she has turned.
    const [a, b] = missPair(21);
    g.press(a);
    expect(g.press(b)).toMatchObject({ kind: 'miss', help: 'look' });
    for (let i = 0; i < g.cards.length; i++) expect(g.faceUp(i)).toBe(true);
    g.hideMiss();
    const first = g.cards.findIndex((_, i) => !g.matched.has(i));
    expect(g.press(first)).toMatchObject({ kind: 'first', help: null });
    expect(g.press(g.partner(first)).out).toMatchObject({ verdict: 'right', done: false });
    expect(g.board.misses).toBe(0);
  });

  it('finding every pair gives the star; turning a card twice does nothing', () => {
    for (const seed of SEEDS) {
      const g = new SightMemory('easy', seededRng(seed), 1);
      expect(g.press(0).out).toBe(IGNORED);
      expect(g.press(0).out).toBe(IGNORED);
      expect(g.open).toEqual([0]);
      let out = g.press(g.partner(0)).out;
      for (let i = 0; i < g.cards.length; i++) {
        if (g.matched.has(i)) continue;
        g.press(i);
        out = g.press(g.partner(i)).out;
      }
      expect(out.done).toBe(true);
      expect(g.done).toBe(true);
      expect(g.points).toBe(g.pairs);
    }
  });
});

describe('SP-17 bigger words', () => {
  it('4 letters at L1 and L2, 5 at L3; only L1 keeps the word shown', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new BigBlocks('easy', seededRng(seed), level);
        expect(g.rounds).toHaveLength(LEVELS['big-blocks'][level - 1].rounds);
        for (const r of g.rounds) {
          expect(r.word.word).toHaveLength(level === 3 ? 5 : 4);
          r.blocks.forEach((b, i) => expect(b.ring).toContain(r.word.word[i]));
        }
        expect(g.peek).toBe(level > 1);
      }
  });

  it('spelling every word gives the star', () => {
    const g = new BigBlocks('easy', seededRng(1), 1);
    let done = false;
    while (!done) {
      const r = g.current!;
      r.blocks.forEach((b, i) => {
        for (let k = 0; k < b.ring.length && !b.locked; k++) done = g.spin(i).out.done || done;
      });
    }
    expect(g.done).toBe(true);
  });
});

describe('SP-19 word puzzles', () => {
  it('pieces per level; the other pieces never make another word with the first half', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new CompoundWords('easy', seededRng(seed), level);
        expect(g.pictures).toBe(level < 3);
        for (const r of g.rounds) {
          expect(r.choices).toHaveLength(level === 1 ? 2 : 3);
          expect(new Set(r.choices).size).toBe(r.choices.length);
          expect(r.answer).toBe(r.compound.second.word);
          for (const c of r.choices) {
            if (c === r.answer) continue;
            expect(
              COMPOUNDS.some((x) => x.first.word === r.compound.first.word && x.second.word === c),
              `${r.compound.first.word}+${c}`,
            ).toBe(false);
            expect(SECOND_HALVES.map((w) => w.word)).toContain(c);
          }
        }
      }
  });

  it('a wrong piece hints; the right pieces give the star', () => {
    const g = new CompoundWords('easy', seededRng(2), 1);
    const r = g.current!;
    expect(g.answer(r.choices.find((c) => c !== r.answer)!)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    let out = g.answer(r.answer);
    while (!out.done) out = g.answer(g.current!.answer);
    expect(g.points).toBe(g.config.rounds);
  });

  it('every picture has art', () => {
    for (const c of COMPOUNDS) for (const w of [c, c.first, c.second]) if (w.picture) expect(artSize(w.picture).width, w.picture).toBeGreaterThan(0);
  });
});

describe('K11 layouts (targets at least 64 px and 24 px apart, inside the play area)', () => {
  type Box = { x: number; y: number; w: number; h: number };
  const inArea = (b: Box) => {
    expect(b.x - b.w / 2).toBeGreaterThanOrEqual(ACTIVITY_AREA.left);
    expect(b.x + b.w / 2).toBeLessThanOrEqual(ACTIVITY_AREA.right);
    expect(b.y - b.h / 2).toBeGreaterThanOrEqual(ACTIVITY_AREA.top);
    expect(b.y + b.h / 2).toBeLessThanOrEqual(ACTIVITY_AREA.bottom);
  };
  const check = (boxes: Box[]) => {
    for (const b of boxes) {
      expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(64);
      inArea(b);
    }
    for (const a of boxes)
      for (const b of boxes) {
        if (a === b) continue;
        const gapX = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
        const gapY = Math.abs(a.y - b.y) - (a.h + b.h) / 2;
        expect(Math.max(gapX, gapY), `${a.x},${a.y} / ${b.x},${b.y}`).toBeGreaterThanOrEqual(24);
      }
  };

  it('word family blocks and picture', () => {
    for (const n of [3, 4]) {
      const blocks = Array.from({ length: n }, (_, i) => ({ ...L.familyBlockAt(i, n), w: L.FAMILY_BLOCK, h: L.FAMILY_BLOCK }));
      check([...blocks, { ...L.FAMILY_PICTURE, w: L.FAMILY_PICTURE_BOX.width, h: L.FAMILY_PICTURE_BOX.height }]);
    }
  });

  it('sight bubbles, with their sway', () => {
    for (const n of [2, 4]) check(Array.from({ length: n }, (_, i) => ({ ...L.sightBubbleAt(i, n), w: L.SIGHT_BUBBLE_R * 2, h: L.SIGHT_BUBBLE_R * 2 + L.SIGHT_DRIFT * 2 })));
  });

  it('memory cards', () => {
    for (const pairs of [4, 6]) {
      const n = pairs * 2;
      const { width, height } = L.memoryCard(n);
      check(Array.from({ length: n }, (_, i) => ({ ...L.memoryCardAt(i, n), w: width, h: height })));
    }
  });

  it('puzzle pieces and the gap', () => {
    const { width: w, height: h } = L.COMPOUND_PIECE;
    for (const n of [2, 3]) {
      const pieces = Array.from({ length: n }, (_, i) => ({ ...L.compoundPieceAt(i, n), w, h }));
      check([{ ...L.COMPOUND_FIRST, w, h }, { ...L.COMPOUND_SLOT, w, h }, ...pieces]);
    }
  });
});
