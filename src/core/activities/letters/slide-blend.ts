/**
 * Slide Sled (PANT-2636, plan section 3 "C2"): a word's letters sit on a
 * snowy track. The child drags the sled along it; each sound plays (held,
 * or bounced for a stop) while it is under the sled, and the whole word pops
 * out at the end. Then the child taps the word's picture.
 *
 * Words come from the phonics ladder: the ones the child can already read
 * first, topped up with Unit 1 picture words so a brand-new child still has
 * a full ride (the sled says every sound, so nothing has to be read yet).
 * Easy: 2 pictures, 4 words. Hard: 3 pictures, 5 words.
 */

import type { Mode } from '../../progress';
import { IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { ChoiceGame, type ChoiceRound } from './choice';
import { readableWords, soundsOf, type LadderRecord } from './phonemeLadder';
import { PHONICS_WORDS, type Word } from './words';

/** How many tiles a quick finger may jump on the way: it is sampled a tile apart, and the tile is said all the same. */
export const SLIDE_SKIP = 1;

/**
 * A row of sound tiles the finger slides along, in order. The finger has to travel the word: it reads
 * the next tile, or the one after it when it jumped one, and nothing further ahead. One touch on the
 * last letter used to read the whole word (the track took any tile ahead and said the ones skipped), so
 * a book was three touches and a ride one (games deep dive audit).
 */
export class SlideTrack {
  private at = 0;

  constructor(readonly tiles: readonly string[]) {}

  /** How many tiles the slide has passed. */
  get passed(): number {
    return this.at;
  }

  get complete(): boolean {
    return this.at >= this.tiles.length;
  }

  /**
   * Tile `i` is ahead of the finger and out of its reach: more than one tile was jumped, or the word
   * would be read by a first touch on its last letter (a two-letter word, where the jump is one tile).
   * The view answers such a touch with a soft bob and nothing else.
   */
  tooFar(i: number): boolean {
    if (i < this.at || i >= this.tiles.length) return false;
    if (i > this.at + SLIDE_SKIP) return true;
    return this.at === 0 && i > 0 && i === this.tiles.length - 1;
  }

  /**
   * The finger is over tile `i`. Returns the tiles newly passed (a quick
   * slide can skip one: it is said all the same), empty if it went back or
   * landed too far ahead (tooFar).
   */
  reach(i: number): string[] {
    if (i < this.at || i >= this.tiles.length || this.tooFar(i)) return [];
    const out = this.tiles.slice(this.at, i + 1);
    this.at = i + 1;
    return [...out];
  }

  reset(): void {
    this.at = 0;
  }
}

export interface SledRound extends ChoiceRound {
  word: Word;
  sounds: string[];
}

export const SLED_LEVELS = [
  { pictures: 2, rounds: 4 },
  { pictures: 3, rounds: 5 },
] as const;

/** Picture words for a ride: readable ones first, then other Unit 1 picture words. */
export function sledWords(rec: LadderRecord, rng: Rng, count: number): Word[] {
  const readable = new Set(readableWords(rec));
  const known = shuffle(
    rng,
    PHONICS_WORDS.filter((w) => readable.has(w.word)),
  );
  const rest = shuffle(
    rng,
    PHONICS_WORDS.filter((w) => !readable.has(w.word)),
  );
  return [...known, ...rest].slice(0, count);
}

export class SlideBlend extends ChoiceGame<SledRound> {
  readonly config: (typeof SLED_LEVELS)[number];
  track: SlideTrack;
  private readonly byWord = new Map(PHONICS_WORDS.map((w) => [w.word, w]));

  constructor(mode: Mode, rng: Rng, rec: LadderRecord, level?: number) {
    super(mode);
    const c = (this.config = SLED_LEVELS[Math.min(SLED_LEVELS.length, Math.max(1, level ?? (mode === 'hard' ? SLED_LEVELS.length : 1))) - 1]);
    this.rounds = sledWords(rec, rng, c.rounds).map((word) => {
      // Other pictures never share the picture or the first sound on Easy.
      const others = shuffle(
        rng,
        PHONICS_WORDS.filter((w) => w.picture !== word.picture && (c.pictures > 2 || w.word[0] !== word.word[0])),
      )
        .slice(0, c.pictures - 1)
        .map((w) => w.word);
      return { word, sounds: soundsOf(word.word), answer: word.word, choices: shuffle(rng, [word.word, ...others]) };
    });
    this.track = new SlideTrack(this.current?.sounds ?? []);
  }

  word(w: string): Word {
    return this.byWord.get(w)!;
  }

  /** The sled is over tile `i`: the sounds to say now. */
  slide(i: number): string[] {
    return this.done ? [] : this.track.reach(i);
  }

  /** The picture tap counts only once the ride is over (the word has been heard). */
  override answer(choice: string): Outcome {
    if (!this.track.complete) return IGNORED;
    const out = super.answer(choice);
    if (out.verdict === 'right') this.track = new SlideTrack(this.current?.sounds ?? []);
    return out;
  }
}
