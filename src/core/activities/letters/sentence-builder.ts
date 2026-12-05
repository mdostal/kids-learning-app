/**
 * SP-14 Sentence builder (Word Tree): word tiles are dragged (or tapped) into
 * a row of slots to build a sentence about a picture. Only the one right
 * order counts: a tile placed out of order slides back, with a hint. The
 * first word carries its capital and the full stop is drawn after the last
 * slot. When the sentence is built it is read aloud and the picture moves.
 *
 * L1 3 words, the first tile glows; L2 4 words; L3 5 words plus one extra
 * word that is not in the sentence.
 */

import data from '../../../../content/words/sentences.json';
import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { levelFor } from './words';

export type Motion = 'hop' | 'run' | 'spin' | 'wiggle' | 'grow' | 'float' | 'nap';

export interface Sentence {
  id: string;
  /** The words in order; the first keeps its capital. */
  words: string[];
  /** A docs/art texture key. */
  picture: string;
  motion: Motion;
}

export const SENTENCES: readonly Sentence[] = data.sentences as Sentence[];
export const EXTRA_WORDS: readonly string[] = data.extras;

/** The line that reads a sentence aloud. */
export const sentenceLineId = (s: Sentence): string => `letters.sentence.${s.id}`;

/** The sentence as text, with its full stop. */
export const sentenceText = (s: Sentence): string => `${s.words.join(' ')}.`;

export interface SentenceRound {
  sentence: Sentence;
  /** The tiles in the order they are laid out. */
  tiles: string[];
  /** Tiles already in a slot. */
  used: boolean[];
  /** Slots filled so far (the next word due is words[placed]). */
  placed: number;
}

export class SentenceBuilder extends Activity {
  readonly config: ReturnType<typeof levelFor<'sentence-builder'>>;
  readonly rounds: SentenceRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = levelFor('sentence-builder', mode, level);
    this.config = c;
    const pool = SENTENCES.filter((s) => s.words.length === c.words);
    this.rounds = shuffle(rng, pool)
      .slice(0, c.rounds)
      .map((sentence) => {
        const lower = sentence.words.map((w) => w.toLowerCase());
        const extras = shuffle(
          rng,
          EXTRA_WORDS.filter((w) => !lower.includes(w)),
        ).slice(0, c.extra);
        // Never lay the tiles out already in order.
        let tiles = shuffle(rng, [...sentence.words, ...extras]);
        for (let i = 0; i < 5 && tiles.slice(0, sentence.words.length).join(' ') === sentence.words.join(' '); i++) tiles = shuffle(rng, tiles);
        return { sentence, tiles, used: tiles.map(() => false), placed: 0 };
      });
  }

  get current(): SentenceRound | undefined {
    return this.rounds[this.round];
  }

  /** The word due in the next slot. */
  get due(): string | undefined {
    const r = this.current;
    return r ? r.sentence.words[r.placed] : undefined;
  }

  /** The tile that holds the word due next (the first free one with that word). */
  get dueTile(): number {
    const r = this.current;
    if (!r) return -1;
    return r.tiles.findIndex((t, i) => !r.used[i] && t === this.due);
  }

  /** L1: the tile of the first word glows until it is placed. */
  get glowTile(): number {
    return this.config.firstGlow && this.current?.placed === 0 ? this.dueTile : -1;
  }

  /** Put tile `i` in the next slot. Right: it stays (a point); wrong: it goes back, with a hint. */
  place(i: number): Outcome {
    const r = this.current;
    if (this.done || !r || i < 0 || i >= r.tiles.length || r.used[i]) return IGNORED;
    if (r.tiles[i] !== this.due) return this.wrong();
    r.used[i] = true;
    r.placed++;
    this.hints.reset();
    const roundDone = r.placed === r.sentence.words.length;
    const out = this.right(roundDone, roundDone && this.round === this.rounds.length - 1);
    if (roundDone) this.round++;
    return out;
  }
}
