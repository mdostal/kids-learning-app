/**
 * SP-06 Spin the blocks: a picture (cat) above one spinning letter block per
 * letter. The child spins each block until it shows the right letter, and the
 * block locks with a click. When every block is locked the word is finished:
 * check mark, points, and the word is said and spelled.
 *
 * L1 (Easy): each block only has 3 letters on it. L2 and L3 (Hard): every block
 * has the whole alphabet (tap the top half to go back a letter, the bottom
 * half to go forward). L3 shows the word only for a moment ("peek").
 *
 * Spinning past a wrong letter is not a mistake; resting on one is. The scene
 * calls settle() when a block sits on a wrong letter for a moment, and that
 * climbs the hint ladder: first the letter's sound, then the letter glows in
 * the word.
 */

import type { Mode } from "../../progress";
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from "../rules";
import { ALPHABET, levelFor, WORD_LISTS, type Word } from "./words";

export interface SpinBlock {
  target: string;
  /** The letters on the block, in spin order. */
  ring: string[];
  /** Which letter of the ring faces the child. */
  face: number;
  locked: boolean;
}

export interface SpinRound<W extends Word = Word> {
  word: W;
  blocks: SpinBlock[];
}

export interface SpinConfig {
  choices: number;
  peek: boolean;
  rounds: number;
}

export interface SpinResult {
  /** The letter now facing the child. */
  letter: string;
  out: Outcome;
}

/** A block for one letter: the right letter plus others, never starting on the right one. */
export function makeBlock(
  rng: Rng,
  target: string,
  choices: number,
): SpinBlock {
  const ring =
    choices >= ALPHABET.length
      ? [...ALPHABET]
      : shuffle(rng, [
          target,
          ...shuffle(
            rng,
            ALPHABET.filter((l) => l !== target),
          ).slice(0, choices - 1),
        ]);
  const others = ring.map((_, i) => i).filter((i) => ring[i] !== target);
  return {
    target,
    ring,
    face: others[Math.floor(rng() * others.length)],
    locked: false,
  };
}

export class SpinGame<W extends Word = Word> extends Activity {
  readonly rounds: SpinRound<W>[];
  readonly peek: boolean;
  round = 0;

  constructor(mode: Mode, rng: Rng, words: readonly W[], config: SpinConfig) {
    super(mode);
    this.peek = config.peek;
    this.rounds = shuffle(rng, words)
      .slice(0, config.rounds)
      .map((word) => ({
        word,
        blocks: word.word
          .split("")
          .map((l) => makeBlock(rng, l, config.choices)),
      }));
  }

  get current(): SpinRound<W> | undefined {
    return this.rounds[this.round];
  }

  /** The letter block i shows. */
  letter(i: number): string {
    const b = this.current?.blocks[i];
    return b ? b.ring[b.face] : "";
  }

  /** Turn block i one letter forward (+1) or back (-1). */
  spin(i: number, dir: 1 | -1 = 1): SpinResult {
    const r = this.current;
    const b = r?.blocks[i];
    if (this.done || !r || !b || b.locked)
      return { letter: this.letter(i), out: IGNORED };
    b.face = (b.face + dir + b.ring.length) % b.ring.length;
    const letter = b.ring[b.face];
    if (letter !== b.target) return { letter, out: IGNORED };
    b.locked = true;
    const roundDone = r.blocks.every((x) => x.locked);
    if (roundDone) this.round++;
    const out = this.right(
      roundDone,
      roundDone && this.round >= this.rounds.length,
    );
    // Each letter gets its own hint ladder.
    this.hints.reset();
    return { letter, out };
  }

  /** Block i has rested on a wrong letter: give a hint. */
  settle(i: number): Outcome {
    const b = this.current?.blocks[i];
    if (this.done || !b || b.locked || b.ring[b.face] === b.target)
      return IGNORED;
    return this.wrong();
  }
}

export class SpinBlocks extends SpinGame {
  constructor(mode: Mode, rng: Rng, level?: number) {
    const c = levelFor("spin-blocks", mode, level);
    super(mode, rng, WORD_LISTS[c.words as keyof typeof WORD_LISTS], c);
  }
}
