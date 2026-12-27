import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { Xylophone } from '../../src/core/activities/calm/xylophone';
import { SoundMatch } from '../../src/core/activities/calm/soundMatch';
import { LONG_SHORT, RhythmDrums } from '../../src/core/activities/calm/rhythm';
import { BreathingBuddy } from '../../src/core/activities/calm/breathing';
import { CALM_LEVELS } from '../../src/core/activities/calm/levels';
import { TEMPO, beatTimes } from '../../src/core/tune';

/** A pair to turn next in a pair game: the partner of the open card, or a whole pair still face down. */
function nextPair(g: { cards: readonly unknown[]; open: number[]; matched: Set<number>; partner(i: number): number }): number[] {
  if (g.open.length === 1) return [g.partner(g.open[0]!)];
  const i = g.cards.findIndex((_, j) => !g.matched.has(j));
  return i < 0 ? [] : [i, g.partner(i)];
}

describe('CA-05 rainbow xylophone', () => {
  it('free play: each new bar is a point, all eight earn the star, nothing is wrong', () => {
    const x = new Xylophone('easy', seededRng(1), 1);
    expect(x.free).toBe(true);
    expect(x.tap(3).verdict).toBe('right');
    expect(x.tap(3).verdict).toBe('ignored');
    expect(x.target).toBe(0);
    for (let b = 0; b < 8; b++) x.tap(b);
    expect(x.points).toBe(8);
    expect(x.star).toBe(true);
  });

  it('echo: copy the tune note by note; a wrong note keeps your place and climbs the hints (say, say, then show on the third)', () => {
    const x = new Xylophone('hard', seededRng(2), 2);
    expect(x.tune).toHaveLength(2);
    expect(x.rounds).toBe(4);
    const wrong = (x.tune[0] + 1) % 8;
    expect(x.tap(wrong).hint).toBe('say');
    expect(x.tap(wrong).hint).toBe('say');
    expect(x.pos).toBe(0);
    expect(x.tap(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(x.pos).toBe(0);
    expect(x.target).toBe(x.tune[0]);
    expect(x.points).toBe(0);
    for (let r = 0; r < 4; r++) {
      const tune = [...x.tune];
      for (let i = 0; i < tune.length; i++) expect(x.tap(x.target).verdict).toBe('right');
      expect(tune.every((b, i) => i === 0 || b !== tune[i - 1])).toBe(true);
    }
    expect(x.points).toBe(4);
    expect(x.done).toBe(true);
  });

  it('L3 echoes four notes', () => {
    expect(new Xylophone('hard', seededRng(3), 3).tune).toHaveLength(4);
  });
});

describe('CA-06 sound match', () => {
  it('L1 shows two pictures, L2 four, and the answer is always one of them', () => {
    for (const [level, n] of [[1, 2], [2, 4]] as const) {
      const m = new SoundMatch('easy', seededRng(level), level);
      for (let r = 0; r < m.rounds; r++) {
        expect(m.choices).toHaveLength(n);
        expect(m.choices).toContain(m.answer);
        const prev = m.answer;
        m.pick(m.answer);
        if (!m.done) expect(m.answer).not.toBe(prev);
      }
      expect(m.star).toBe(true);
    }
  });

  it('a wrong picture gives a hint, never a point', () => {
    const m = new SoundMatch('easy', seededRng(4), 1);
    const other = m.choices.find((c) => c !== m.answer)!;
    expect(m.pick(other)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(m.points).toBe(0);
  });

  it('L3 pairs cards that sound the same, and every sound is on exactly two cards; a miss is not judged', () => {
    const m = new SoundMatch('hard', seededRng(5), 3);
    expect(m.pairs).toBe(true);
    expect(m.cards).toHaveLength(6);
    for (const c of m.cards) expect(m.cards.filter((d) => d === c)).toHaveLength(2);
    const miss = m.cards.findIndex((c) => c !== m.cards[0]);
    m.press(0);
    // Two that sound different are a miss, not a wrong answer (t-118): nothing is judged.
    expect(m.press(miss)).toMatchObject({ kind: 'miss', help: null, out: { verdict: 'ignored' } });
    expect(m.hints.tries).toBe(0);
    // One of the two that are open does nothing; a third card closes them and opens.
    expect(m.press(0).kind).toBe('none');
    const third = m.cards.findIndex((_, i) => i !== 0 && i !== miss);
    expect(m.press(third)).toMatchObject({ kind: 'first', closed: [0, miss] });
    expect(m.press(m.partner(third)).out.verdict).toBe('right');
    m.hideMiss();
    while (!m.done) {
      const [a, b] = nextPair(m);
      m.press(a);
      m.press(b);
    }
    expect(m.points).toBe(3);
  });
});

describe('CA-07 rhythm drums', () => {
  it('L1: any tap counts, eight taps earn the star', () => {
    const d = new RhythmDrums('easy', seededRng(1), 'normal', 1);
    for (let i = 0; i < 8; i++) expect(d.tap(i * 3000).verdict).toBe('right');
    expect(d.star).toBe(true);
  });

  it('L2: copy three even beats within ±250 ms', () => {
    const d = new RhythmDrums('easy', seededRng(2), 'normal', 2);
    expect(d.pattern).toEqual([1, 1, 1]);
    expect(d.tap(0).verdict).toBe('ignored');
    d.tap(150);
    expect(d.tap(300)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    for (let r = 0; r < 4; r++) {
      d.listen();
      const t0 = 10_000 * (r + 1);
      d.tap(t0);
      d.tap(t0 + 900);
      expect(d.tap(t0 + 1500).verdict).toBe('right');
    }
    expect(d.done).toBe(true);
  });

  it('a long pause starts the copy again instead of calling it wrong', () => {
    const d = new RhythmDrums('easy', seededRng(3), 'normal', 2);
    d.tap(0);
    d.tap(700);
    expect(d.tap(9000).verdict).toBe('ignored');
    d.tap(9700);
    expect(d.tap(10400).verdict).toBe('right');
  });

  it('slow tempo forgives taps the normal tempo would not', () => {
    const slow = new RhythmDrums('easy', seededRng(4), 'slow', 2);
    expect(slow.beatMs).toBe(TEMPO.slow.beatMs);
    slow.tap(0);
    slow.tap(1300);
    expect(slow.tap(2000).verdict).toBe('right');
  });

  it('L3: rhythms mix long and short beats', () => {
    const d = new RhythmDrums('hard', seededRng(5), 'normal', 3);
    for (let r = 0; r < d.rounds; r++) {
      expect(d.pattern).toContain(2);
      expect(LONG_SHORT.map((p) => p.join())).toContain(d.pattern.join());
      const t0 = 20_000 * (r + 1);
      for (const t of beatTimes(d.pattern, d.beatMs)) d.tap(t0 + t);
    }
    expect(d.done).toBe(true);
  });
});

describe('CA-08 breathing buddy', () => {
  it('counts the grown-up\'s breaths after the child taps to start, with nothing to get wrong', () => {
    const b = new BreathingBuddy('easy', 3);
    expect(b.breathe().verdict).toBe('ignored');
    expect(b.start()).toBe(true);
    expect(b.start()).toBe(false);
    b.breathe();
    b.breathe();
    expect(b.done).toBe(false);
    expect(b.breathe().done).toBe(true);
    expect(b.points).toBe(3);
  });

  it('falls back to five breaths for an unknown setting', () => {
    expect(new BreathingBuddy('easy', 7).count).toBe(5);
    expect(new BreathingBuddy('easy').count).toBe(5);
    expect(new BreathingBuddy('easy', 10).count).toBe(10);
  });
});

describe('Music Pond levels', () => {
  it('have band A sized targets where band A plays', () => {
    for (const k of ['xylophone', 'rhythm', 'breathing'] as const) for (const l of CALM_LEVELS[k]) expect(l.target).toBe(96);
    expect(CALM_LEVELS['sound-match'].map((l) => l.target)).toEqual([96, 96, 80]);
  });
});
