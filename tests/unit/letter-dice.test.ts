import { describe, expect, it } from 'vitest';
import { seededRng, type Outcome } from '../../src/core/activities/rules';
import { LetterDice } from '../../src/core/activities/letters/letter-dice';
import { LOOK_ALIKE } from '../../src/core/activities/letters/find-letter';

/*
 * SP-23 Letter dice (story W10b, PANT-2155): big letter dice tumble onto the
 * table; tap the die showing the letter Nubbin names. A wrong die is a hint,
 * never a loss.
 */

function playAll(g: LetterDice): Outcome {
  let out: Outcome = { verdict: 'ignored', hint: 'none', done: false, roundDone: false };
  while (!g.done) out = g.answer(g.current!.answer);
  return out;
}

/** True when two dice on the table are a look-alike pair. */
const hasPair = (choices: string[]): boolean => choices.some((c) => LOOK_ALIKE[c] && choices.includes(LOOK_ALIKE[c]!));

describe('SP-23 Letter dice', () => {
  it('L1 rolls three dice and shows the letter on the sign; L2 four, voice only; L3 six', () => {
    const want = [
      [1, 3, true],
      [2, 4, false],
      [3, 6, false],
    ] as const;
    for (const [level, dice, sign] of want) {
      const g = new LetterDice('play', seededRng(level), level);
      expect(g.showSign, `L${level}`).toBe(sign);
      expect(g.rounds.length).toBeGreaterThan(0);
      for (const r of g.rounds) {
        expect(r.choices, `L${level}`).toHaveLength(dice);
        expect(new Set(r.choices).size).toBe(dice);
        expect(r.choices).toContain(r.answer);
        expect(r.tilts).toHaveLength(dice);
        for (const t of r.tilts) expect(Math.abs(t)).toBeLessThanOrEqual(12);
        for (const c of r.choices) expect(c).toMatch(/^[A-Z]$/);
      }
    }
  });

  it('Easy plays L1 and Hard plays L3', () => {
    expect(new LetterDice('easy', seededRng(4)).current!.choices).toHaveLength(3);
    expect(new LetterDice('hard', seededRng(4)).current!.choices).toHaveLength(6);
  });

  it('a wrong die is a hint (the name again twice, then the glow on the third), never a loss', () => {
    const g = new LetterDice('easy', seededRng(5));
    const r = g.current!;
    const wrong = r.choices.find((c) => c !== r.answer)!;
    const first = g.answer(wrong);
    expect(first.verdict).toBe('wrong');
    expect(first.hint).toBe('say');
    const second = g.answer(wrong);
    expect(second.verdict).toBe('wrong');
    expect(second.hint).toBe('say');
    const third = g.answer(wrong);
    expect(third.verdict).toBe('wrong');
    expect(third.hint).toBe('show');
    expect(g.points).toBe(0);
    expect(g.round).toBe(0);
    // A letter not on the table is ignored.
    const off = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((l) => !r.choices.includes(l))!;
    expect(g.answer(off).verdict).toBe('ignored');
    expect(g.answer(r.answer).verdict).toBe('right');
    expect(g.round).toBe(1);
    expect(playAll(g).done).toBe(true);
  });

  it('look-alikes share the table only at L3, and do show up there', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const level of [1, 2]) {
        for (const r of new LetterDice('play', seededRng(seed), level).rounds) {
          expect(hasPair(r.choices), `seed ${seed} L${level} ${r.choices.join('')}`).toBe(false);
          expect(LOOK_ALIKE[r.answer], `seed ${seed} L${level}`).toBeUndefined();
        }
      }
      const hard = new LetterDice('play', seededRng(seed), 3);
      const paired = hard.rounds.filter((r) => LOOK_ALIKE[r.answer] && r.choices.includes(LOOK_ALIKE[r.answer]!));
      expect(paired.length, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('never asks the same letter twice in a row', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const level of [1, 2, 3]) {
        const asks = new LetterDice('play', seededRng(seed), level).rounds.map((r) => r.answer);
        for (let i = 1; i < asks.length; i++) expect(asks[i], `seed ${seed} L${level}`).not.toBe(asks[i - 1]);
      }
    }
  });

  it('a right tap on every roll finishes the game with a point per roll', () => {
    const g = new LetterDice('play', seededRng(6), 2);
    const out = playAll(g);
    expect(out.done).toBe(true);
    expect(g.points).toBe(g.rounds.length);
  });
});
