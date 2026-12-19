/**
 * The grown-up gate in front of the parent area (README kids-safety, ui-redo
 * slice 4). Two steps a pre-reader can't pass by chance and a grown-up passes
 * in a few seconds: hold a button for 3 seconds, then type the answer to a
 * two-step sum (like 17 + 8 + 6) on a number pad, or, when a grown-up has
 * set a PIN (PANT-2149), type the PIN instead. Holding alone never opens it.
 * Three wrong answers send it back to the hold, which then rests for half a
 * minute, so tapping at random gets nowhere (.pHive/epics/ui-redo/design-discussion.md).
 * Pure logic with an injected clock and random source, so it is tested
 * without a browser.
 */

import type { PinStore } from './pin';

export const HOLD_MS = 3000;
/** Wrong answers in a row before the gate starts over at the hold step. */
export const MAX_WRONG = 3;
/** After MAX_WRONG wrong answers, the hold doesn't start again for this long. */
export const REST_MS = 30_000;

export interface Sum {
  a: number;
  b: number;
  c: number;
  answer: number;
}

export type GateState = 'idle' | 'holding' | 'question' | 'pin' | 'open';

export type Rng = () => number;

function int(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * A two-step sum a grown-up does in their head and a young child can't:
 * a number from 12 to 19, then two from 6 to 9. The answer is always two
 * digits (24 to 37), typed on a number pad, so a random tap has a 1 in 100 chance.
 */
export function makeSum(rng: Rng = Math.random): Sum {
  const a = int(rng, 12, 19);
  const b = int(rng, 6, 9);
  const c = int(rng, 6, 9);
  return { a, b, c, answer: a + b + c };
}

/** How many digits the answer to every sum has (the pad checks once that many are typed). */
export const ANSWER_DIGITS = 2;

export class GrownUpGate {
  private _state: GateState = 'idle';
  private pressedAt = 0;
  private _sum: Sum | null = null;
  private wrong = 0;
  /** The hold works again from this time on (after too many wrong answers). Kept across close(), so closing doesn't skip the rest. */
  private restUntil = 0;

  constructor(
    private readonly rng: Rng = Math.random,
    private readonly pinStore?: PinStore,
  ) {}

  get state(): GateState {
    return this._state;
  }

  get sum(): Sum | null {
    return this._sum;
  }

  get isOpen(): boolean {
    return this._state === 'open';
  }

  /** How long until the hold works again, in ms (0: it works now). */
  restLeft(now: number): number {
    return Math.max(0, this.restUntil - now);
  }

  /** Finger down on the hold button. Ignored while the gate rests. */
  press(now: number): void {
    if (this._state !== 'idle' || this.restLeft(now) > 0) return;
    this._state = 'holding';
    this.pressedAt = now;
  }

  /** Finger lifted (or slid off). Let go too early and it starts over. */
  release(now: number): void {
    if (this._state !== 'holding') return;
    this.tick(now);
    if (this._state === 'holding') this._state = 'idle';
  }

  /** Call every frame while holding; moves on to the sum once 3 seconds have passed. */
  tick(now: number): GateState {
    if (this._state === 'holding' && now - this.pressedAt >= HOLD_MS) this.ask();
    return this._state;
  }

  /** 0 to 1, for drawing the hold ring. */
  holdProgress(now: number): number {
    if (this._state === 'holding') return Math.min(1, Math.max(0, (now - this.pressedAt) / HOLD_MS));
    return this._state === 'idle' ? 0 : 1;
  }

  /** Type an answer. Right opens the gate; wrong gives a new sum, and too many wrong starts over at the hold, which rests. */
  answer(n: number, now = 0): boolean {
    if (this._state !== 'question' || !this._sum) return false;
    if (n === this._sum.answer) {
      this._state = 'open';
      this._sum = null;
      return true;
    }
    this.wrong++;
    if (this.wrong >= MAX_WRONG) this.rest(now);
    else this._sum = makeSum(this.rng);
    return false;
  }

  /**
   * Type a PIN. Returns true when the PIN is complete and correct (gate opens).
   * Returns false for a wrong PIN. Too many wrong PINs start over at the
   * hold, which rests, same as wrong sums.
   */
  async answerPin(pin: string, now = 0): Promise<boolean> {
    if (this._state !== 'pin' || !this.pinStore) return false;
    const ok = await this.pinStore.check(pin);
    if (ok) {
      this._state = 'open';
      return true;
    }
    this.wrong++;
    if (this.wrong >= MAX_WRONG) this.rest(now);
    return false;
  }

  /** Back to the start (parent area closed or gate cancelled). A rest still running keeps running. */
  close(): void {
    this._state = 'idle';
    this._sum = null;
    this.wrong = 0;
  }

  private rest(now: number): void {
    this.close();
    this.restUntil = now + REST_MS;
  }

  private ask(): void {
    this.wrong = 0;
    if (this.pinStore?.hasPin) {
      this._state = 'pin';
      this._sum = null;
    } else {
      this._state = 'question';
      this._sum = makeSum(this.rng);
    }
  }
}
