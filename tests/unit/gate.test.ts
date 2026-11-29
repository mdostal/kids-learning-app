import { describe, expect, it } from 'vitest';
import { GrownUpGate, HOLD_MS, makeSum, MAX_WRONG } from '../../src/core/gate';

/** A repeatable random source. */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function toQuestion(gate: GrownUpGate) {
  gate.press(0);
  gate.tick(HOLD_MS);
  return gate.sum!;
}

describe('makeSum', () => {
  it('two numbers from 4 to 9, four different choices including the answer', () => {
    const rng = seeded(7);
    for (let i = 0; i < 500; i++) {
      const s = makeSum(rng);
      expect(s.a).toBeGreaterThanOrEqual(4);
      expect(s.b).toBeLessThanOrEqual(9);
      expect(s.answer).toBe(s.a + s.b);
      expect(new Set(s.choices).size).toBe(4);
      expect(s.choices).toContain(s.answer);
    }
  });

  it('a stuck random source still gives four choices (no hang)', () => {
    expect(new Set(makeSum(() => 0).choices).size).toBe(4);
    expect(new Set(makeSum(() => 0.999).choices).size).toBe(4);
  });
});

describe('GrownUpGate', () => {
  it('starts closed', () => {
    const gate = new GrownUpGate(seeded());
    expect(gate.state).toBe('idle');
    expect(gate.isOpen).toBe(false);
    expect(gate.answer(10)).toBe(false); // nothing to answer yet
  });

  it('letting go before 3 seconds starts over', () => {
    const gate = new GrownUpGate(seeded());
    gate.press(1000);
    expect(gate.holdProgress(2500)).toBeCloseTo(0.5);
    gate.release(1000 + HOLD_MS - 1);
    expect(gate.state).toBe('idle');
    expect(gate.holdProgress(9999)).toBe(0);
    expect(gate.sum).toBeNull();
  });

  it('holding 3 seconds shows a sum, even before the finger lifts', () => {
    const gate = new GrownUpGate(seeded());
    gate.press(0);
    expect(gate.tick(HOLD_MS - 1)).toBe('holding');
    expect(gate.tick(HOLD_MS)).toBe('question');
    expect(gate.sum).not.toBeNull();
    gate.release(HOLD_MS + 50); // lifting now changes nothing
    expect(gate.state).toBe('question');
  });

  it('a long hold that only ends on release also counts', () => {
    const gate = new GrownUpGate(seeded());
    gate.press(0);
    gate.release(HOLD_MS + 10);
    expect(gate.state).toBe('question');
  });

  it('the right answer opens it', () => {
    const gate = new GrownUpGate(seeded());
    const sum = toQuestion(gate);
    expect(gate.answer(sum.answer)).toBe(true);
    expect(gate.isOpen).toBe(true);
  });

  it('a wrong answer gives a new sum; too many wrong starts over at the hold', () => {
    const gate = new GrownUpGate(seeded(3));
    for (let i = 1; i < MAX_WRONG; i++) {
      const sum = gate.sum ?? toQuestion(gate);
      expect(gate.answer(sum.answer + 100)).toBe(false);
      expect(gate.state).toBe('question');
    }
    gate.answer(gate.sum!.answer + 100);
    expect(gate.state).toBe('idle');
    expect(gate.isOpen).toBe(false);
  });

  it('close() locks it again', () => {
    const gate = new GrownUpGate(seeded());
    gate.answer(toQuestion(gate).answer);
    gate.close();
    expect(gate.state).toBe('idle');
    gate.press(0);
    expect(gate.isOpen).toBe(false);
  });
});
