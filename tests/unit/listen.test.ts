import { describe, expect, it } from 'vitest';
import {
  answerAt,
  CLIP_MARGIN_MS,
  GROW_MS,
  GROW_TIMES,
  guessMs,
  HASTY_MS,
  HEARD_SHARE,
  HINT_LONGEST_MS,
  Hold,
  lineMs,
  listeningOn,
  opensQuestion,
  QUIET_MS,
  SAME_ANSWER_PX,
  sayingMs,
  SOUND_OFF_MS,
  WRONG_LONGEST_MS,
  wrongHold,
  hintDue,
  SLOW_DOWN_OVERRUN_MS,
  WrongPace,
} from '../../src/core/listen';
import { HintLadder, WRONGS_BEFORE_SHOW } from '../../src/core/activities/rules';

const noClips = () => null;

describe('listening first: taps wait while the guide explains, and the answer shows on the third wrong try', () => {
  it('the wait is on unless a test pins it off', () => {
    expect(listeningOn(undefined)).toBe(true);
    expect(listeningOn(null)).toBe(true);
    expect(listeningOn('on')).toBe(true);
    expect(listeningOn('off')).toBe(false);
  });

  it('the answer is shown on the third wrong try, not before, and a right answer starts the count again', () => {
    expect(WRONGS_BEFORE_SHOW).toBe(3);
    const hints = new HintLadder();
    expect(hints.wrong()).not.toBe('show');
    expect(hints.wrong()).not.toBe('show');
    expect(hints.wrong()).toBe('show');
    hints.reset();
    expect(hints.wrong()).not.toBe('show');
  });
});

describe('a wait lasts as long as what is said', () => {
  it('a line with a measured clip takes its real length; any other line a generous guess from its words', () => {
    const clip = (audio: string | undefined) => (audio === 'audio/voice/leda/00000001.ogg' ? 2350 : null);
    expect(lineMs({ text: 'Which net has more fish?', audio: 'audio/voice/leda/00000001.ogg' }, clip)).toBe(2350);
    expect(lineMs({ text: 'Which net has more fish?' }, clip)).toBe(guessMs('Which net has more fish?'));
    expect(guessMs('p')).toBe(1200 + 450);
    expect(guessMs('')).toBe(guessMs('p')); // a line with no words still takes a moment
    expect(guessMs('one two three four five six seven eight')).toBeGreaterThan(guessMs('one two three'));
  });

  it('the longest a wait lasts is the lines one after another and a margin, with no fixed ceiling', () => {
    const clip = () => 2000;
    expect(sayingMs([], noClips)).toBe(CLIP_MARGIN_MS);
    expect(sayingMs([{ text: 'a', audio: 'x' }, { text: 'b', audio: 'y' }], clip)).toBe(4000 + CLIP_MARGIN_MS);
    // Forty long lines are forty long lines: the wait is not cut at 12 or 25 seconds.
    const many = Array.from({ length: 40 }, () => ({ text: 'x', audio: 'x' }));
    expect(sayingMs(many, clip)).toBe(80_000 + CLIP_MARGIN_MS);
  });

  it('the wait ends a quiet moment after the voice ends, and that is a hearing', () => {
    const hold = new Hold(0, { capMs: 5000 });
    hold.began(0, 3000);
    expect(hold.tick(2999)).toBeNull();
    hold.ended(3000);
    expect(hold.tick(3000 + QUIET_MS - 1)).toBeNull();
    expect(hold.tick(3000 + QUIET_MS)).toBe('heard');
  });

  it('the next line of a chain keeps the wait going', () => {
    const hold = new Hold(0, { capMs: 10_000 });
    hold.began(0, 2000);
    hold.ended(2000);
    hold.began(2000, 2000);
    expect(hold.tick(2000 + QUIET_MS + 50)).toBeNull();
    hold.ended(4000);
    expect(hold.tick(4000 + QUIET_MS)).toBe('heard');
  });

  it('a clip that never ends holds taps for its real length and the margin, and that is not a hearing', () => {
    const lines = [{ text: 'Find the letter.', audio: 'a' }];
    const cap = sayingMs(lines, () => 2400);
    const hold = new Hold(0, { capMs: cap });
    hold.began(0, 2400);
    expect(hold.tick(2400 + CLIP_MARGIN_MS - 1)).toBeNull();
    expect(hold.tick(2400 + CLIP_MARGIN_MS)).toBe('cap');
    // Nowhere near the old fixed waits of 12 and 25 seconds.
    expect(cap).toBeLessThan(5000);
  });

  it('saying it again during a wait moves the end out, so the line asked for is said in full', () => {
    const hold = new Hold(0, { capMs: 3000 });
    hold.began(0, 1500);
    hold.ended(2500);
    hold.began(2500, 1500); // the guide was tapped: the line starts again
    expect(hold.tick(3500)).toBeNull();
    hold.ended(4000);
    expect(hold.tick(4000 + QUIET_MS)).toBe('heard');
  });

  it('a voice that ends at once is not a hearing: a clip of known length has to last most of it', () => {
    expect(HEARD_SHARE).toBe(0.8);
    // The clip failed and there is no voice on the device: the line "ends" the moment it begins.
    const failed = new Hold(0, { capMs: 6000 });
    failed.began(0, 3000, 3000);
    failed.ended(20);
    expect(failed.tick(20 + QUIET_MS)).toBe('short');
    // Just under four fifths of it is still not the end; four fifths is.
    const nearly = new Hold(0, { capMs: 6000 });
    nearly.began(0, 3000, 3000);
    nearly.ended(3000 * HEARD_SHARE - 1);
    expect(nearly.tick(6000)).toBe('short');
    const most = new Hold(0, { capMs: 6000 });
    most.began(0, 3000, 3000);
    most.ended(3000 * HEARD_SHARE);
    expect(most.tick(3000 * HEARD_SHARE + QUIET_MS)).toBe('heard');
  });

  it('the share is of all the lines together: one of two that ends at once spoils the hearing, a slow start does not make up for it', () => {
    const hold = new Hold(0, { capMs: 10_000 });
    hold.began(0, 2000, 2000);
    hold.ended(10);
    // The second clip took a while to load and then played to its end: it counts as its own length, no more.
    hold.began(10, 2000, 2000);
    hold.ended(5010);
    expect(hold.tick(5010 + QUIET_MS)).toBe('short');
  });

  it('a short line the game itself cut into does not unsay an opening that was otherwise said', () => {
    const hold = new Hold(0, { capMs: 20_000 });
    hold.began(0, 1000, 1000);
    hold.ended(500); // the next line began half way through this one
    hold.began(500, 4000, 4000);
    hold.ended(4500);
    hold.began(4500, 4000, 4000);
    hold.ended(8500);
    expect(hold.tick(8500 + QUIET_MS)).toBe('heard');
  });

  it('a line whose length is only a guess (the device speaks it) is heard when it ends, however soon', () => {
    const hold = new Hold(0, { capMs: 6000 });
    hold.began(0, guessMs('Find the letter.'));
    hold.ended(50);
    expect(hold.tick(50 + QUIET_MS)).toBe('heard');
  });

  it('how long a line was said is taken from the wall clock when the panel gives it: a slow frame does not unsay a clip', () => {
    // The panel's clock moved 1000 ms while the 3000 ms clip played to its end.
    const hold = new Hold(0, { capMs: 6000 });
    hold.began(0, 3000, 3000);
    hold.ended(1000, 3000);
    expect(hold.tick(1000 + QUIET_MS)).toBe('heard');
  });

  it('with the sound off nothing is said and taps wait one second', () => {
    expect(SOUND_OFF_MS).toBe(1000);
    const hold = new Hold(0, { capMs: 6000, quietMs: SOUND_OFF_MS });
    expect(hold.tick(999)).toBeNull();
    expect(hold.tick(1000)).toBe('quiet');
    expect(hold.spoke).toBe(false);
  });
});

describe('after a wrong try', () => {
  it('the parts add up: a hint of 4 seconds at most, growth of 2 seconds twice at most, 8 seconds in all', () => {
    expect(HINT_LONGEST_MS).toBe(4000);
    expect(GROW_MS).toBe(2000);
    expect(GROW_TIMES).toBe(2);
    expect(HASTY_MS).toBe(1500);
    expect(WRONG_LONGEST_MS).toBe(8000);
    expect(QUIET_MS).toBeLessThanOrEqual(500);
  });

  it('the wait lasts as long as the hint, and never longer than 4 seconds however long the hint is', () => {
    expect(wrongHold(1800, 0)).toEqual({ capMs: 1800 + CLIP_MARGIN_MS, floorMs: 0 });
    expect(wrongHold(5600, 0).capMs).toBe(HINT_LONGEST_MS);
    for (const extra of [0, GROW_MS, GROW_MS * GROW_TIMES]) expect(wrongHold(60_000, extra).capMs).toBeLessThanOrEqual(WRONG_LONGEST_MS);
    // A hint that goes on past 4 seconds does not hold the next tap past 4 seconds.
    const hold = new Hold(0, { ...wrongHold(5600, 0), fixedCap: true });
    hold.began(0, 5600);
    expect(hold.tick(3999)).toBeNull();
    expect(hold.tick(4000)).toBe('cap');
  });

  it('a grown wait does not end before the growth is over, even when "Slow down" has been said', () => {
    const hold = new Hold(0, { ...wrongHold(2000, GROW_MS), fixedCap: true });
    hold.began(0, 1400); // "Slow down. Listen first."
    hold.ended(1400);
    expect(hold.tick(1400 + QUIET_MS)).toBeNull();
    hold.began(GROW_MS, 2000); // the hint, once the growth is over
    hold.ended(GROW_MS + 2000);
    expect(hold.tick(GROW_MS + 2000 + QUIET_MS)).toBe('heard');
  });

  it('a careful wrong try waits no longer than its hint', () => {
    const pace = new WrongPace();
    expect(pace.wrong(4000, { key: 'a', x: 100, y: 100 })).toBe(0);
    expect(pace.wrong(3000, { key: 'b', x: 400, y: 100 })).toBe(0);
  });

  it('a wrong tap within 1.5 seconds of taps opening grows the wait by 2 seconds, then 4, and no further', () => {
    const pace = new WrongPace();
    expect(pace.wrong(HASTY_MS - 1, { key: 'a', x: 100, y: 100 })).toBe(GROW_MS);
    expect(pace.wrong(200, { key: 'b', x: 400, y: 100 })).toBe(2 * GROW_MS);
    expect(pace.wrong(200, { key: 'c', x: 700, y: 100 })).toBe(2 * GROW_MS);
    expect(pace.wrong(HASTY_MS, { key: 'd', x: 900, y: 100 })).toBe(0);
  });

  it('the same wrong answer again grows the wait, however slowly it is tapped', () => {
    const pace = new WrongPace();
    expect(pace.wrong(5000, { key: 'net-left', x: 300, y: 400 })).toBe(0);
    expect(pace.wrong(5000, { key: 'net-left', x: 300 + SAME_ANSWER_PX - 1, y: 400 })).toBe(GROW_MS);
    // Another thing, or the same big thing far from the first tap, is another answer.
    expect(pace.wrong(5000, { key: 'net-right', x: 300, y: 400 })).toBe(0);
    expect(pace.wrong(5000, { key: 'board', x: 800, y: 400 })).toBe(0);
  });

  it('where the view names the answer, the answer is the pair: another flag on the same bucket is another answer', () => {
    const pace = new WrongPace();
    // Flag 5 on the bucket of two, then flag 10 on that same bucket: two answers, tapped in one place.
    expect(pace.wrong(5000, answerAt('5>0'))).toBe(0);
    expect(pace.wrong(5000, answerAt('10>0'))).toBe(0);
    // Flag 5 on that bucket once more is the same wrong answer again.
    expect(pace.wrong(5000, answerAt('5>0'))).toBe(GROW_MS);
    // A named answer is never "the same" as a tap, even one on the same value.
    expect(pace.wrong(5000, { key: '5>0', x: 0, y: 0 })).toBe(0);
    expect(answerAt(3)).toEqual(answerAt('3'));
  });

  it('the 1.5 seconds are counted from the end of a question, not from the end of every wait', () => {
    expect(opensQuestion('opening')).toBe(true);
    expect(opensQuestion('ask')).toBe(true);
    // A card's word, "A match!", a view's own sounds: she listened to the end, and that is not a question.
    expect(opensQuestion('other')).toBe(false);
    expect(opensQuestion('wrong')).toBe(false);
  });

  it('the growth starts again with each question', () => {
    const pace = new WrongPace();
    pace.wrong(100, { key: 'a', x: 0, y: 0 });
    pace.wrong(100, { key: 'a', x: 0, y: 0 });
    pace.newQuestion();
    expect(pace.wrong(5000, { key: 'a', x: 0, y: 0 })).toBe(0);
    expect(pace.wrong(100, { key: 'b', x: 500, y: 0 })).toBe(GROW_MS);
  });

  it('a wrong try the game judged by itself (nobody tapped) can be hasty but is never "the same answer"', () => {
    const pace = new WrongPace();
    expect(pace.wrong(null, null)).toBe(0);
    expect(pace.wrong(null, null)).toBe(0);
  });
});

describe('the hint after "Slow down. Listen first."', () => {
  it('is said at its time when nothing is being said', () => {
    expect(hintDue(1999, 2000, false)).toBe(false);
    expect(hintDue(2000, 2000, false)).toBe(true);
  });

  it('waits for the line to end, so a clip that started late is not cut', () => {
    expect(hintDue(2000, 2000, true)).toBe(false);
    expect(hintDue(2600, 2000, true)).toBe(false);
    expect(hintDue(2600, 2000, false)).toBe(true);
  });

  it('does not wait for ever on a line whose end is never reported', () => {
    expect(hintDue(2000 + SLOW_DOWN_OVERRUN_MS - 1, 2000, true)).toBe(false);
    expect(hintDue(2000 + SLOW_DOWN_OVERRUN_MS, 2000, true)).toBe(true);
  });
});
