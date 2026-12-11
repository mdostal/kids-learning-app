/**
 * Match the presents. One wrapped present sits on the table; the child finds
 * its twin among the presents below. A match gets wrapped up with a bow and
 * slides under the tree.
 *
 * Easy: 3 rounds, 3 choices, every bow is the same gold, so only the paper color matters.
 * Hard: 4 rounds, 4 choices: the twin, one with the same paper but another bow,
 *       one with the same bow but other paper, and one different. Paper AND bow must match.
 */

import { contentOf, type Mode } from '../progress';
import { Activity, IGNORED, shuffle, XMAS_COLORS, type Outcome, type Rng, type XmasColor } from './rules';

export type BowColor = XmasColor | 'gold';

export interface Present {
  paper: XmasColor;
  bow: BowColor;
}

export const PRESENTS = {
  easy: { rounds: 3, choices: 3 },
  hard: { rounds: 4, choices: 4 },
} as const;

export interface PresentRound {
  target: Present;
  choices: Present[];
}

/** Which part of a wrong pick didn't match, so the hint can say where to look. */
export type Mismatch = 'paper' | 'bow';

export function samePresent(a: Present, b: Present): boolean {
  return a.paper === b.paper && a.bow === b.bow;
}

export class PresentsGame extends Activity {
  readonly rounds: PresentRound[];
  round = 0;
  /** What the last wrong pick got wrong. */
  lastMismatch: Mismatch | null = null;

  constructor(mode: Mode, rng: Rng) {
    super(mode);
    const c = contentOf(PRESENTS, mode);
    const papers = shuffle(rng, XMAS_COLORS);
    this.rounds = Array.from({ length: c.rounds }, (_, i) => {
      const paper = papers[i % papers.length];
      if (mode !== 'hard') {
        const others = shuffle(
          rng,
          XMAS_COLORS.filter((p) => p !== paper),
        ).slice(0, c.choices - 1);
        const target: Present = { paper, bow: 'gold' };
        return { target, choices: shuffle(rng, [target, ...others.map((p): Present => ({ paper: p, bow: 'gold' }))]) };
      }
      const [bow, otherBow, otherPaper, thirdPaper] = shuffle(
        rng,
        XMAS_COLORS.filter((p) => p !== paper),
      );
      const target: Present = { paper, bow };
      const decoys: Present[] = [
        { paper, bow: otherBow }, // same paper, wrong bow
        { paper: otherPaper, bow }, // same bow, wrong paper
        { paper: thirdPaper, bow: otherBow }, // nothing the same
      ];
      return { target, choices: shuffle(rng, [target, ...decoys]) };
    });
  }

  get current(): PresentRound | undefined {
    return this.rounds[this.round];
  }

  /** Index of the matching present in the current choices. */
  get answerIndex(): number {
    const r = this.current;
    return r ? r.choices.findIndex((p) => samePresent(p, r.target)) : -1;
  }

  pick(index: number): Outcome {
    const r = this.current;
    const p = r?.choices[index];
    if (this.done || !r || !p) return IGNORED;
    if (!samePresent(p, r.target)) {
      this.lastMismatch = p.paper !== r.target.paper ? 'paper' : 'bow';
      return this.wrong();
    }
    this.lastMismatch = null;
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}
