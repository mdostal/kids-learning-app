/**
 * Light the kinara. The kinara holds seven candles (mishumaa saba), one for
 * each principle (Nguzo Saba) and each day of Kwanzaa: three red on the left,
 * the black one in the middle, three green on the right. The black candle is
 * lit first, on day one; the others follow from left to right on the days
 * after (officialkwanzaawebsite.org, docs/sources.md). Each new candle, the
 * guide names that day's principle and what it means.
 *
 * Easy: the next candle glows softly before it's tapped.
 * Hard: no glow. The child remembers "middle first, then left to right".
 * Tapping a candle that's already lit does nothing; tapping one out of turn
 * is a wrong answer (a hint, then the right candle glows).
 */

import { contentOf, type Mode } from '../progress';
import { Activity, IGNORED, type Outcome } from './rules';

export type CandleColor = 'red' | 'black' | 'green';

/** The candles on the kinara, left to right. */
export const CANDLES: readonly CandleColor[] = ['red', 'red', 'red', 'black', 'green', 'green', 'green'];

/** Which candle (index into CANDLES) is lit on day 1, 2, ... 7. */
export const LIGHTING_ORDER: readonly number[] = [3, 0, 1, 2, 4, 5, 6];

/** The seven principles, in day order (Swahili name, English name). */
export const PRINCIPLES = [
  { day: 1, name: 'Umoja', english: 'Unity' },
  { day: 2, name: 'Kujichagulia', english: 'Self-Determination' },
  { day: 3, name: 'Ujima', english: 'Collective Work and Responsibility' },
  { day: 4, name: 'Ujamaa', english: 'Cooperative Economics' },
  { day: 5, name: 'Nia', english: 'Purpose' },
  { day: 6, name: 'Kuumba', english: 'Creativity' },
  { day: 7, name: 'Imani', english: 'Faith' },
] as const;

export const KINARA = {
  easy: { glowNext: true },
  hard: { glowNext: false },
} as const;

export class KinaraGame extends Activity {
  /** Which candles are lit, left to right. */
  readonly lit: boolean[] = CANDLES.map(() => false);
  /** How many days are lit so far (0 to 7). */
  day = 0;

  constructor(mode: Mode) {
    super(mode);
  }

  /** Easy shows the next candle before any wrong tap. */
  get glowNext(): boolean {
    return contentOf(KINARA, this.mode).glowNext;
  }

  /** The candle to light next, or undefined when all seven are lit. */
  get next(): number | undefined {
    return LIGHTING_ORDER[this.day];
  }

  /** Tap candle i (0 is the leftmost). */
  light(i: number): Outcome {
    if (this.done || i < 0 || i >= CANDLES.length || this.lit[i]) return IGNORED;
    if (i !== this.next) return this.wrong();
    this.lit[i] = true;
    this.day++;
    return this.right(true, this.day >= CANDLES.length);
  }
}
