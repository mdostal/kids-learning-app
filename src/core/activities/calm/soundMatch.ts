/**
 * CA-06 Sound match (docs/plan/activities.md 5.6): hear an animal or thing
 * sound, then tap its picture. L1 two pictures, L2 four, L3 sound memory
 * pairs (face-down cards that each play a sound; find the two that sound
 * the same). Every sound is made in code (src/core/tune.ts) and has a
 * caption (the view shows it).
 *
 * - Choice levels: right picture → a point and the next sound; the last
 *   round earns the star. A wrong picture climbs the hint ladder (second
 *   miss: the right picture glows) and the sound plays again.
 * - Pairs: like Memory match, but the cards show a speaker until matched. Two
 *   cards that sound different are a miss, and a miss is listening, not a
 *   wrong answer (../pairs.ts, backlog t-118): nothing is judged, and help
 *   comes at 11 misses on the 6 cards.
 */

import type { Mode } from '../../progress';
import { PairBoard, type Press } from '../pairs';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { SOUND_IDS, type SoundThing } from '../../tune';
import { calmLevel } from './levels';

export class SoundMatch extends Activity {
  readonly config: ReturnType<typeof calmLevel<'sound-match'>>;
  round = 0;
  /** The sound to find this round (choice levels). */
  answer: SoundThing = SOUND_IDS[0];
  /** The pictures to pick from this round (choice levels). */
  choices: SoundThing[] = [];
  /** The sound on each card (pairs level). */
  readonly cards: SoundThing[] = [];
  /** Pairs level: which cards are open, matched and heard, and when help is due (the rules all pair games share). */
  readonly board: PairBoard;

  constructor(
    mode: Mode,
    private readonly rng: Rng,
    level?: number,
  ) {
    super(mode);
    const c = (this.config = calmLevel('sound-match', mode, level));
    if (c.pairs > 0) {
      const ids = shuffle(rng, SOUND_IDS).slice(0, c.pairs);
      this.cards = shuffle(rng, [...ids, ...ids]);
    } else {
      this.nextRound();
    }
    this.board = new PairBoard(this.cards.length, (i) => this.partner(i));
  }

  get matched(): Set<number> {
    return this.board.matched;
  }

  /** Cards open this turn (one, or the two of a miss). */
  get open(): number[] {
    return this.board.open;
  }

  get pairs(): boolean {
    return this.config.pairs > 0;
  }

  get rounds(): number {
    return this.pairs ? this.config.pairs : this.config.rounds;
  }

  private nextRound(): void {
    // Never the same sound twice in a row.
    const pool = SOUND_IDS.filter((id) => id !== this.answer || this.round === 0);
    const picks = shuffle(this.rng, pool).slice(0, this.config.choices);
    this.answer = picks[0];
    this.choices = shuffle(this.rng, picks);
  }

  pick(id: SoundThing): Outcome {
    if (this.done || this.pairs || !this.choices.includes(id)) return IGNORED;
    if (id !== this.answer) return this.wrong();
    this.round++;
    const done = this.round >= this.config.rounds;
    const out = this.right(true, done);
    if (!done) this.nextRound();
    return out;
  }

  /** Two unmatched cards are showing (they turn back next). */
  get missShowing(): boolean {
    return this.board.missShowing;
  }

  partner(i: number): number {
    return this.cards.findIndex((f, j) => j !== i && f === this.cards[i]);
  }

  /** A pair to turn next: the partner of the open card, or a whole unmatched pair. */
  get hint(): number[] {
    if (this.open.length === 1) return [this.partner(this.open[0])];
    const i = this.cards.findIndex((_, j) => !this.matched.has(j));
    return i < 0 ? [] : [i, this.partner(i)];
  }

  /** Pairs level. A finger went down on card i: what it did on the board, and the answer when it found a pair. */
  press(i: number): Press & { out: Outcome } {
    const press = this.done || !this.pairs ? this.board.press(-1) : this.board.press(i);
    if (press.kind !== 'match') return { ...press, out: IGNORED };
    this.round++;
    return { ...press, out: this.right(true, this.board.done) };
  }

  /** The same press, as the answer alone: only a pair is judged (a first card and a miss are not). */
  turn(i: number): Outcome {
    return this.press(i).out;
  }

  /** The look is over: the two cards that did not match turn back (and whatever the look-help showed). */
  hideMiss(): void {
    this.board.endLook();
  }
}
