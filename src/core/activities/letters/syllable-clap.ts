/**
 * SP-15 Clap the beats: Nubbin says a word in beats with its picture
 * (ba-na-na); the child taps the drum once per beat and each tap lights a
 * dot. The round is checked a second after the last tap, so slow taps are fine.
 *
 * L1: one- and two-beat words. L2: up to three. L3: up to four.
 * No letters.
 */

import beats from '../../../../content/words/beats.json';
import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { levelFor } from './words';

export interface BeatWord {
  word: string;
  picture: string;
  beats: string[];
}

export const BEAT_WORDS: readonly BeatWord[] = beats.words;

/** Most taps the drum counts (more than any word has). */
export const MAX_TAPS = 6;
/** How long after the last tap the round is checked. */
export const SETTLE_MS = 1000;

export class SyllableClap extends Activity {
  readonly rounds: BeatWord[];
  round = 0;
  /** Taps in this try. */
  taps = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = levelFor('syllable-clap', mode, level);
    const fits = BEAT_WORDS.filter((w) => w.beats.length <= c.maxBeats);
    // At least one word with the most beats of the level, so it is practiced.
    const top = shuffle(
      rng,
      fits.filter((w) => w.beats.length === c.maxBeats),
    ).slice(0, 1);
    const rest = shuffle(
      rng,
      fits.filter((w) => !top.includes(w)),
    );
    const picked: BeatWord[] = [...top];
    for (const w of rest) {
      if (picked.length >= c.rounds) break;
      picked.push(w);
    }
    this.rounds = shuffle(rng, picked);
  }

  get current(): BeatWord | undefined {
    return this.rounds[this.round];
  }

  /** One tap on the drum. Returns false when the drum is full or the game is over. */
  tap(): boolean {
    if (this.done || !this.current || this.taps >= MAX_TAPS) return false;
    this.taps++;
    return true;
  }

  /** The child stopped tapping: check the count. A wrong count starts the try over. */
  settle(): Outcome {
    const w = this.current;
    if (this.done || !w || this.taps === 0) return IGNORED;
    const taps = this.taps;
    this.taps = 0;
    if (taps !== w.beats.length) return this.wrong();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}
