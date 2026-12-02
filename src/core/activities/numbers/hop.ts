/**
 * The hop-counting engine (MA-05 hop-in, MA-06 fly-away): a little story with
 * a start, some that hop on (or fly away) one by one while Nubbin counts, and
 * the question "how many now?". Stories come from the level's numbers and
 * never go below zero or above the level's top number.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, randInt, type Outcome, type Rng } from '../rules';
import { numberChoices } from './levels';

export type HopOp = 'add' | 'take';

export interface HopStory {
  op: HopOp;
  /** How many sit there to start. */
  start: number;
  /** How many hop on (add) or fly away (take); at least one. */
  change: number;
  /** How many there are at the end. */
  answer: number;
}

export interface HopLimits {
  /** The biggest number in the story (a sum for add, the start for take). */
  max: number;
  /** The fewest left at the end (take only; 0 lets them all fly away). */
  minLeft: number;
}

/** One story in range: add has start >= 1, change >= 1 and start + change <= max; take never goes below minLeft. */
export function makeStory(rng: Rng, op: HopOp, lim: HopLimits): HopStory {
  if (op === 'add') {
    const answer = randInt(rng, 2, lim.max);
    const start = randInt(rng, 1, answer - 1);
    return { op, start, change: answer - start, answer };
  }
  const start = randInt(rng, Math.max(2, lim.minLeft + 1), lim.max);
  const change = randInt(rng, 1, start - lim.minLeft);
  return { op, start, change, answer: start - change };
}

/** What Nubbin says as each one hops: the start, then the new count after every hop (5, 6, 7 or 5, 4, 3). */
export function hopCounts(story: HopStory): number[] {
  const step = story.op === 'add' ? 1 : -1;
  return [story.start, ...Array.from({ length: story.change }, (_, i) => story.start + step * (i + 1))];
}

export interface HopRound {
  story: HopStory;
  /** Number buttons, smallest first, the answer among them once. */
  choices: number[];
}

export interface HopConfig extends HopLimits {
  choices: number;
  rounds: number;
}

/** Rounds of hop stories, each a different answer from the one before, then answered by tapping a number. */
export class HopGame extends Activity {
  readonly rounds: HopRound[];
  round = 0;

  constructor(
    mode: Mode,
    rng: Rng,
    readonly op: HopOp,
    readonly config: HopConfig,
  ) {
    super(mode);
    const rounds: HopRound[] = [];
    while (rounds.length < config.rounds) {
      const story = makeStory(rng, op, config);
      if (rounds.length > 0 && rounds[rounds.length - 1].story.answer === story.answer) continue;
      const min = op === 'add' ? 1 : config.minLeft;
      rounds.push({ story, choices: numberChoices(rng, story.answer, min, config.max, config.choices) });
    }
    this.rounds = rounds;
  }

  get current(): HopRound | undefined {
    return this.rounds[this.round];
  }

  answer(k: number): Outcome {
    const r = this.current;
    if (this.done || !r || !r.choices.includes(k)) return IGNORED;
    if (k !== r.story.answer) return this.wrong();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}
