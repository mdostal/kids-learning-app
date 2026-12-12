import { describe, expect, it } from 'vitest';
import { GrownUpGate, HOLD_MS, makeSum, MAX_WRONG } from '../../src/core/gate';
import { PinStore } from '../../src/core/pin';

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

describe('GrownUpGate with a PIN', () => {
  function memoryStore() {
    const data = new Map<string, string>();
    return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  }

  async function pinGate(pin = '1234') {
    const mem = memoryStore();
    const store = new PinStore(mem);
    await store.set(pin);
    const gate = new GrownUpGate(seeded(), store);
    return { gate, store, mem };
  }

  function toPin(gate: GrownUpGate) {
    gate.press(0);
    gate.tick(HOLD_MS);
  }

  it('with a PIN set, the hold leads to the pin state, not a sum', async () => {
    const { gate } = await pinGate();
    toPin(gate);
    expect(gate.state).toBe('pin');
    expect(gate.sum).toBeNull();
  });

  it('the right PIN opens the gate', async () => {
    const { gate } = await pinGate('5678');
    toPin(gate);
    expect(await gate.answerPin('5678')).toBe(true);
    expect(gate.isOpen).toBe(true);
  });

  it('a wrong PIN does not open; too many wrong goes back to the hold', async () => {
    const { gate } = await pinGate('1234');
    toPin(gate);
    for (let i = 1; i < MAX_WRONG; i++) {
      expect(await gate.answerPin('9999')).toBe(false);
      expect(gate.state).toBe('pin');
    }
    expect(await gate.answerPin('9999')).toBe(false);
    expect(gate.state).toBe('idle');
    expect(gate.isOpen).toBe(false);
  });

  it('answerPin returns false when not in pin state', async () => {
    const { gate } = await pinGate();
    expect(await gate.answerPin('1234')).toBe(false); // idle, not pin
  });

  it('close() locks it again after PIN opens', async () => {
    const { gate } = await pinGate('1234');
    toPin(gate);
    await gate.answerPin('1234');
    expect(gate.isOpen).toBe(true);
    gate.close();
    expect(gate.state).toBe('idle');
  });

  it('without a PIN store, the gate uses the sum (unchanged)', () => {
    const gate = new GrownUpGate(seeded());
    gate.press(0);
    gate.tick(HOLD_MS);
    expect(gate.state).toBe('question');
    expect(gate.sum).not.toBeNull();
  });

  it('with a PIN store but no PIN set, the gate uses the sum', () => {
    const store = new PinStore(memoryStore());
    const gate = new GrownUpGate(seeded(), store);
    gate.press(0);
    gate.tick(HOLD_MS);
    expect(gate.state).toBe('question');
    expect(gate.sum).not.toBeNull();
  });

  it('corrupt PIN data falls back to the sum (never a lockout)', () => {
    const mem = memoryStore();
    mem.data.set('kla.pin', 'corrupt!');
    const store = new PinStore(mem);
    const gate = new GrownUpGate(seeded(), store);
    gate.press(0);
    gate.tick(HOLD_MS);
    expect(gate.state).toBe('question');
    expect(gate.sum).not.toBeNull();
  });
});
