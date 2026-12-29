import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DONE, RIGHT, wrong } from '../../src/core/activity';
import { IGNORED, type Outcome } from '../../src/core/activities/rules';
import { LearningSessionStore } from '../../src/core/learningSession';
import { newChild, Progress } from '../../src/core/progress';
import { PuzzleSitting } from '../../src/core/puzzleRound';
import { SittingBook } from '../../src/core/sitting';
import type { RoundResult } from '../../src/core/skills';

/*
 * The sitting book (games deep dive, story 01; design discussion Rule 8): what one opening of a game
 * writes to the child's record. It moved out of the panel (ActivityScene) with no change in what is
 * written, so these tests state the rules as they were on the day it moved.
 */

const right = (roundDone = true, done = false): Outcome => ({ verdict: 'right', hint: 'none', done, roundDone });
const miss = (hint: 'say' | 'show' = 'say'): Outcome => ({ verdict: 'wrong', hint, done: false, roundDone: false });

/** A book that keeps what it saved, and moves her as told. */
function book(puzzle = false, step: 'up' | 'down' | null = null) {
  const saved: RoundResult[] = [];
  const b = new SittingBook((r) => {
    saved.push(r);
    return step;
  }, puzzle);
  return { b, saved };
}

describe('the sitting book: what a round writes', () => {
  it('right first time is "first"; it is saved when the round ends', () => {
    const { b, saved } = book();
    expect(b.answer(right(false))).toBeNull();
    expect(saved).toEqual([]);
    expect(b.current).toBe('first');
    expect(b.answer(right(true))).toBe('stay');
    expect(saved).toEqual(['first']);
    expect(b.current).toBeNull();
  });

  it('one wrong try is "hint", two are "glow", and the worst answer of the round counts', () => {
    const one = book();
    one.b.answer(miss());
    one.b.answer(right());
    expect(one.saved).toEqual(['hint']);

    const two = book();
    two.b.answer(miss());
    two.b.answer(miss());
    two.b.answer(right());
    expect(two.saved).toEqual(['glow']);

    // A right step after a wrong one does not make the round "first" again.
    const steps = book();
    steps.b.answer(right(false));
    steps.b.answer(miss());
    steps.b.answer(right(false));
    steps.b.answer(right(true));
    expect(steps.saved).toEqual(['hint']);
  });

  it('the count of wrong tries starts again with a right answer, not with the round', () => {
    const { b, saved } = book();
    b.answer(miss());
    b.answer(right(true));
    b.answer(miss());
    b.answer(right(true));
    expect(saved).toEqual(['hint', 'hint']);

    // Two wrong tries on different steps of one round, with a right step between: each is a first wrong try.
    const steps = book();
    steps.b.answer(miss());
    steps.b.answer(right(false));
    steps.b.answer(miss());
    steps.b.answer(right(true));
    expect(steps.saved).toEqual(['hint']);
  });

  it('the answer shown is "glow" at once, whatever the count', () => {
    const { b, saved } = book();
    b.answer(miss('show'));
    b.answer(right());
    expect(saved).toEqual(['glow']);
  });

  it('a wrong try that came with the answer shown is not counted again', () => {
    // The ladder of a game that shows early (the writing games): show, then a plain "say" on the next step.
    const { b, saved } = book();
    b.answer(miss('show'));
    b.answer(right(true));
    b.answer(miss('say'));
    b.answer(right(true));
    expect(saved).toEqual(['glow', 'hint']);
  });

  it('a tap that meant nothing writes nothing', () => {
    const { b, saved } = book();
    expect(b.answer(IGNORED)).toBeNull();
    expect(b.current).toBeNull();
    expect(b.endRound()).toBeNull();
    expect(saved).toEqual([]);
  });

  it('a round with no answer in it is not saved, and "shown" marks only a round that has one', () => {
    const { b, saved } = book();
    b.shown();
    expect(b.current).toBeNull();
    expect(b.endRound()).toBeNull();
    b.note('first');
    b.shown();
    expect(b.endRound()).toBe('stay');
    expect(saved).toEqual(['glow']);
  });

  it('nothing is saved after the game has finished', () => {
    const { b, saved } = book();
    b.answer(right(true, true));
    b.close();
    b.note('glow');
    expect(b.endRound()).toBeNull();
    expect(b.answer(right(true))).toBeNull();
    expect(saved).toEqual(['first']);
    expect(b.rounds).toEqual(['first']);
  });

  it('says what a saved round did to her level, and remembers that she went up', () => {
    const up = book(false, 'up');
    expect(up.b.wentUp).toBe(false);
    expect(up.b.answer(right())).toBe('up');
    expect(up.b.wentUp).toBe(true);
    const down = book(false, 'down');
    expect(down.b.answer(right())).toBe('down');
    expect(down.b.wentUp).toBe(false);
  });
});

describe('the sitting book: a round that could not be missed (a memory game\'s last pair)', () => {
  it('is saved to her record as it was noted, and is not one of the rounds that measure her', () => {
    const saved: RoundResult[] = [];
    const book = new SittingBook((r) => {
      saved.push(r);
      return null;
    });
    book.note('first');
    book.endRound();
    book.note('hint');
    book.unmissable();
    book.endRound();
    expect(saved).toEqual(['first', 'hint']);
    expect(book.rounds).toEqual(['first', 'hint']);
    expect(book.judged).toEqual(['first']);
  });

  it('marks only the round being played: the next round is judged again', () => {
    const book = new SittingBook(() => null);
    book.note('hint');
    book.unmissable();
    book.endRound();
    book.note('glow');
    book.endRound();
    expect(book.rounds).toEqual(['hint', 'glow']);
    expect(book.judged).toEqual(['glow']);
  });

  it('a sitting with no such round is judged on every round', () => {
    const book = new SittingBook(() => null);
    for (const r of ['first', 'hint', 'glow'] as const) {
      book.note(r);
      book.endRound();
    }
    expect(book.judged).toEqual(book.rounds);
    // A copy: nobody changes the book through it.
    book.judged.push('first');
    expect(book.judged).toEqual(['first', 'hint', 'glow']);
  });
});

describe('the sitting book: games that report a Feedback (the whole game is one round)', () => {
  it('right steps save nothing until "done"; one round for the game', () => {
    const { b, saved } = book();
    expect(b.react(RIGHT)).toEqual({ point: false, step: null });
    expect(b.react(RIGHT).step).toBeNull();
    expect(b.react(DONE).step).toBe('stay');
    expect(saved).toEqual(['first']);
  });

  it('one wrong try is "hint", the second in a row "glow", and the third points at the answer', () => {
    const { b, saved } = book();
    expect(b.react(wrong('x')).point).toBe(false);
    expect(b.current).toBe('hint');
    expect(b.react(wrong('x')).point).toBe(false);
    expect(b.current).toBe('glow');
    expect(b.react(wrong('x')).point).toBe(true);
    expect(b.react(DONE).step).toBe('stay');
    expect(saved).toEqual(['glow']);
  });

  it('a right step starts the count again: two single wrong tries are "hint"', () => {
    const { b, saved } = book();
    b.react(wrong('x'));
    b.react(RIGHT);
    b.react(wrong('x'));
    b.react(DONE);
    expect(saved).toEqual(['hint']);
  });

  it('an ignored tap changes nothing', () => {
    const { b } = book();
    expect(b.react({ kind: 'ignored' })).toEqual({ point: false, step: null });
    expect(b.current).toBeNull();
  });
});

describe('the sitting book: a puzzle game writes one round for the sitting', () => {
  it('pieces write nothing; the answer that ends the game writes what the count gives', () => {
    const { b, saved } = book(true);
    const count = new PuzzleSitting();
    const play = (out: Outcome) => b.answer(out, count.note(out));
    expect(play(right(true))).toBeNull();
    expect(play(miss())).toBeNull();
    expect(play(miss())).toBeNull();
    expect(play(right(true))).toBeNull();
    expect(play(right(true))).toBeNull();
    expect(saved).toEqual([]);
    // Two wrong tries on four pieces: more than a quarter, not more than half.
    expect(play(right(true, true))).toBe('stay');
    expect(saved).toEqual(['hint']);
  });

  it('a clean sitting is "first", however many pieces', () => {
    const { b, saved } = book(true);
    const count = new PuzzleSitting();
    for (let i = 0; i < 9; i++) b.answer(right(true, i === 8), count.note(right(true, i === 8)));
    expect(saved).toEqual(['first']);
  });
});

describe('the sitting book and the record', () => {
  it('four rounds right first time of five move her up, through the real record', () => {
    const progress = new Progress(null);
    const b = new SittingBook((r) => progress.recordRound('numbers', 'more-or-less', 'more-or-less', r));
    const steps = [right(), miss(), right(), right(), right(), right()].map((o) => b.answer(o));
    expect(steps).toEqual(['stay', null, 'stay', 'stay', 'stay', 'up']);
    expect(b.rounds).toEqual(['first', 'hint', 'first', 'first', 'first']);
    expect(progress.levelOf('numbers', 'more-or-less', 'more-or-less')).toBe(1);
    expect(b.wentUp).toBe(true);
  });

  it('a sitting that is not recorded moves neither her level nor what the game knows of her (a question that is only a sound, with the sound off)', () => {
    // Her level: five clean rounds would move her up; in a sitting that is not recorded they move nothing.
    const progress = new Progress(null);
    const b = new SittingBook((r) => progress.recordRound('letters', 'letter-sounds', 'letter-sounds', r));
    expect(b.recorded).toBe(true);
    b.unrecorded();
    expect(b.recorded).toBe(false);
    for (let i = 0; i < 5; i++) expect(b.answer(right(true))).toBe('stay');
    expect(progress.levelOf('letters', 'letter-sounds', 'letter-sounds')).toBe(0);
    expect(progress.snapshot().children[0].skills).toEqual({});
    expect(b.wentUp).toBe(false);

    // What the game knows of her: the same closed sitting, told as recorded and as not.
    const closed = { worldId: 'letters', activityId: 'letter-sounds', kind: 'letter-sounds', earned: true, durationMs: 60_000, rounds: ['glow', 'glow', 'glow'], firstCount: 0, hintCount: 0, glowCount: 3 } as const;
    const child = newChild('c1', 'owl', { band: 'a' });
    const t0 = 1_700_000_000_000;
    const told = new LearningSessionStore(null);
    const before = JSON.stringify(told.ensureChild(child, undefined, t0).skills);
    expect(told.recordClosed(child, { ...closed, recorded: false }, undefined, false, t0).struggled).toBe(false);
    const after = told.ensureChild(child, undefined, t0);
    expect(JSON.stringify(after.skills)).toBe(before);
    expect(after.struggleStreak).toBe(0);
    expect(after.recoveryActive).toBe(false);
    // An empty list of rounds would not do: the model then makes up a round of its own.
    const made = new LearningSessionStore(null);
    made.recordClosed(child, { ...closed, rounds: [], glowCount: 0 }, undefined, false, t0);
    expect(JSON.stringify(made.ensureChild(child, undefined, t0).skills)).not.toBe(before);
    // Told as recorded, the same sitting does move it.
    const counted = new LearningSessionStore(null);
    expect(counted.recordClosed(child, closed, undefined, false, t0).struggled).toBe(true);
    expect(JSON.stringify(counted.ensureChild(child, undefined, t0).skills)).not.toBe(before);
    // The game was still played: it is in what she played lately, so the trail does not offer it straight again.
    expect(after.recentKeys).toEqual(['letters/letter-sounds']);
  });

  it('is plain TypeScript, and the panel keeps no round of its own', () => {
    const src = readFileSync('src/core/sitting.ts', 'utf8');
    expect(src).not.toMatch(/from 'phaser'|Phaser\./);
    const panel = readFileSync('src/scenes/activities/ActivityScene.ts', 'utf8');
    expect(panel).toMatch(/new SittingBook\(/);
    expect(panel).not.toMatch(/private (round|misses|wrongTries|recordedRounds)\b/);
    expect(panel).not.toMatch(/progress\.recordRound\([^)]*\);\s*\n\s*this\.round/);
  });
});
