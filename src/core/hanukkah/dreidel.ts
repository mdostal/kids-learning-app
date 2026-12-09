import { DONE, IGNORED, RIGHT, Score, shuffle, wrong, type Feedback, type Rng } from '../activity';
import type { Mode } from '../progress';

/**
 * Spin the dreidel (facts and links in docs/sources.md).
 *
 * The four letters are nun, gimel, hei and shin (the dreidel used outside
 * Israel). In the game: nun, nothing happens; gimel, take the whole pot; hei,
 * take half (half plus one if the pot is odd, i.e. round up); shin, put one in.
 * Everyone puts one coin in at the start and whenever the pot is empty or has
 * only one coin left. We play with chocolate coins (gelt).
 *
 * The child taps to spin, the dreidel lands on a letter and Nubbin says its
 * name, then the child does what the letter says by tapping the right picture.
 * - Easy: four spins (each letter once), Nubbin also says what the letter
 *   means, and there are only two pictures to choose from.
 * - Hard: six spins, Nubbin only says the letter's name, all four pictures.
 */
export const LETTERS = ['nun', 'gimel', 'hei', 'shin'] as const;
export type Letter = (typeof LETTERS)[number];

export const MOVES = ['nothing', 'take-all', 'take-half', 'put-one'] as const;
export type Move = (typeof MOVES)[number];

export const LETTER_MOVE: Readonly<Record<Letter, Move>> = {
  nun: 'nothing',
  gimel: 'take-all',
  hei: 'take-half',
  shin: 'put-one',
};

/** The hint for a wrong pick names the letter, and Nubbin says what it means. */
export type DreidelHint = `means-${Letter}` | 'spin-first';

export interface Coins {
  pot: number;
  mine: number;
}

/** What a letter does to the pot and the child's coins. Never goes below zero. */
export function applyLetter(letter: Letter, c: Coins): Coins {
  switch (LETTER_MOVE[letter]) {
    case 'nothing':
      return { ...c };
    case 'take-all':
      return { pot: 0, mine: c.mine + c.pot };
    case 'take-half': {
      const take = Math.ceil(c.pot / 2);
      return { pot: c.pot - take, mine: c.mine + take };
    }
    case 'put-one':
      return c.mine > 0 ? { pot: c.pot + 1, mine: c.mine - 1 } : { ...c };
  }
}

/** Two players (the child and Nubbin). When the pot is empty or has one coin, everyone puts one in. */
export function refill(c: Coins): Coins {
  if (c.pot > 1) return { ...c };
  const fromMe = c.mine > 0 ? 1 : 0;
  return { pot: c.pot + 1 + fromMe, mine: c.mine - fromMe };
}

export const START_COINS = 5;

export type DreidelPhase = 'spin' | 'move' | 'finished';

export class Dreidel {
  readonly score = new Score();
  /** The letters the spins land on, in order (each letter at least once). */
  readonly spins: readonly Letter[];
  private spinIndex = -1;
  phase: DreidelPhase = 'spin';
  /** Both players put one in to start. */
  coins: Coins = { pot: 2, mine: START_COINS - 1 };
  /** The pictures to choose from after this spin. */
  choices: Move[] = [];

  constructor(
    readonly mode: Mode,
    private readonly rng: Rng = Math.random,
  ) {
    const all = shuffle(LETTERS, rng);
    this.spins = mode !== 'hard' ? all : [...all, ...shuffle(LETTERS, rng).slice(0, 2)];
  }

  get letter(): Letter | null {
    return this.spinIndex >= 0 && this.phase !== 'spin' ? this.spins[this.spinIndex] : null;
  }

  get spinNumber(): number {
    return this.spinIndex + 1;
  }

  /** Spin: lands on the next letter. */
  spin(): Feedback<DreidelHint> {
    if (this.phase !== 'spin') return IGNORED;
    this.spinIndex++;
    this.phase = 'move';
    const right = LETTER_MOVE[this.spins[this.spinIndex]];
    if (this.mode === 'hard') this.choices = shuffle(MOVES, this.rng);
    else {
      const others = MOVES.filter((m) => m !== right);
      const other = others[Math.floor(this.rng() * others.length)];
      this.choices = shuffle([right, other], this.rng);
    }
    return IGNORED; // spinning itself scores nothing; doing the letter's move does
  }

  /** Pick what to do for the letter the dreidel landed on. */
  choose(move: Move): Feedback<DreidelHint> {
    if (this.phase === 'spin') return this.score.apply(wrong('spin-first'));
    if (this.phase !== 'move' || !this.choices.includes(move)) return IGNORED;
    const letter = this.spins[this.spinIndex];
    if (move !== LETTER_MOVE[letter]) return this.score.apply(wrong(`means-${letter}`));
    this.coins = refill(applyLetter(letter, this.coins));
    this.choices = [];
    if (this.spinIndex === this.spins.length - 1) {
      this.phase = 'finished';
      return this.score.apply(DONE);
    }
    this.phase = 'spin';
    return this.score.apply(RIGHT);
  }
}
