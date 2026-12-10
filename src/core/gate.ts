/**
 * The grown-up gate in front of the parent area (README kids-safety):
 * hold a button for 3 seconds, then answer a sum by tapping one of four
 * numbers — or, when a grown-up has set a PIN (PANT-2149), type the PIN
 * on a keypad instead of the sum. Pure logic with an injected clock and
 * random source, so it is tested without a browser.
 */

import type { PinStore } from './pin';

export const HOLD_MS = 3000;
/** Wrong answers in a row before the gate starts over at the hold step. */
export const MAX_WRONG = 3;

export interface Sum {
  a: number;
  b: number;
  answer: number;
  /** Four different numbers to tap, the answer among them. */
  choices: number[];
}

export type GateState = 'idle' | 'holding' | 'question' | 'pin' | 'open';

export type Rng = () => number;

function int(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/** A sum a grown-up does at a glance and a pre-reader can't: two numbers from 4 to 9. */
export function makeSum(rng: Rng = Math.random): Sum {
  const a = int(rng, 4, 9);
  const b = int(rng, 4, 9);
  const answer = a + b;
  const choices = new Set<number>([answer]);
  for (let tries = 0; choices.size < 4 && tries < 40; tries++) {
    const off = int(rng, 1, 4) * (rng() < 0.5 ? -1 : 1);
    choices.add(answer + off);
  }
  for (let off = 1; choices.size < 4; off++) choices.add(answer + off); // a stuck random source can't hang the gate
  const list = [...choices];
  for (let i = list.length - 1; i > 0; i--) {
    const j = int(rng, 0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return { a, b, answer, choices: list };
}

export class GrownUpGate {
  private _state: GateState = 'idle';
  private pressedAt = 0;
  private _sum: Sum | null = null;
  private wrong = 0;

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

  /** Finger down on the hold button. */
  press(now: number): void {
    if (this._state !== 'idle') return;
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

  /** Tap a number. Right opens the gate; wrong gives a new sum, and too many wrong starts over. */
  answer(n: number): boolean {
    if (this._state !== 'question' || !this._sum) return false;
    if (n === this._sum.answer) {
      this._state = 'open';
      this._sum = null;
      return true;
    }
    this.wrong++;
    if (this.wrong >= MAX_WRONG) this.close();
    else this._sum = makeSum(this.rng);
    return false;
  }

  /**
   * Type a PIN digit. Returns true when the PIN is complete and correct (gate opens).
   * Returns false for a wrong digit or a wrong complete PIN. Too many wrong PINs
   * starts over at the hold, same as wrong sums.
   */
  async answerPin(pin: string): Promise<boolean> {
    if (this._state !== 'pin' || !this.pinStore) return false;
    const ok = await this.pinStore.check(pin);
    if (ok) {
      this._state = 'open';
      return true;
    }
    this.wrong++;
    if (this.wrong >= MAX_WRONG) this.close();
    return false;
  }

  /** Back to the start (parent area closed or gate cancelled). */
  close(): void {
    this._state = 'idle';
    this._sum = null;
    this.wrong = 0;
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
