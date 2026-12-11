/**
 * SP-22 Letter tiles (Block Bridge): the word's picture sits above a tray of
 * empty slots, and the word's letters (plus a few extras from L2) lie below
 * as tiles. The child drags or taps each tile into the slot it belongs in, in
 * any order; a wrong tile is a hint, never a loss, and floats back. When the
 * tray is full the word is spelled out loud.
 *
 * L1: 3-letter words, only the word's own tiles. L2: 3-letter words with two
 * extra tiles. L3: 4-letter words with three extra tiles.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { ALPHABET, levelFor, WORD_LISTS, type WordListName } from './words';

export interface TileRound {
  word: string;
  /** Texture key of the word's picture (docs/art). */
  picture: string;
  /** One tile per letter of the word, plus the extras, shuffled. */
  tiles: string[];
  /** The slot each tile sits in, left to right; empty slots are null. */
  placed: (string | null)[];
}

/** The tiles for one word: its letters (each one once each) plus `extra` letters it doesn't have. */
export function tilesFor(rng: Rng, word: string, extra: number): string[] {
  const own = word.split('');
  const more = shuffle(
    rng,
    ALPHABET.filter((l) => !own.includes(l)),
  ).slice(0, extra);
  return shuffle(rng, [...own, ...more]);
}

export class LetterTiles extends Activity {
  readonly config: ReturnType<typeof levelFor<'letter-tiles'>>;
  readonly rounds: TileRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('letter-tiles', mode, level));
    const words = shuffle(rng, WORD_LISTS[c.list as WordListName]).slice(0, c.rounds);
    this.rounds = words.map((w) => ({ word: w.word, picture: w.picture, tiles: tilesFor(rng, w.word, c.extra), placed: w.word.split('').map(() => null) }));
  }

  get current(): TileRound | undefined {
    return this.rounds[this.round];
  }

  /** The first empty slot, left to right. */
  get openSlot(): number | undefined {
    const r = this.current;
    if (!r) return undefined;
    const i = r.placed.indexOf(null);
    return i >= 0 ? i : undefined;
  }

  /** A loose tile put on slot i: right if that slot is empty and waits for that letter. */
  place(letter: string, slot: number): Outcome {
    const r = this.current;
    if (this.done || !r || r.placed[slot] !== null) return IGNORED;
    if (r.word[slot] !== letter) return this.wrong();
    r.placed[slot] = letter;
    this.hints.reset();
    const roundDone = r.placed.every((p) => p !== null);
    const out = this.right(roundDone, roundDone && this.round === this.rounds.length - 1);
    if (roundDone) this.round++;
    return out;
  }

  /** A tile tapped (not dropped on a slot): it goes to the slot it belongs in. */
  placeLoose(letter: string): Outcome {
    const r = this.current;
    if (this.done || !r) return IGNORED;
    const slot = r.placed.findIndex((p, i) => p === null && r.word[i] === letter);
    return slot >= 0 ? this.place(letter, slot) : this.wrong();
  }
}
