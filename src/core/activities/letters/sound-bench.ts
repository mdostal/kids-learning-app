/**
 * The Sound Bench, the Reading Cabin's core call-out (PANT-2636, plan
 * sections 2 and 3). One sitting runs the ladder's steps at the child's own
 * place in the skill tree:
 *
 * 1. Hear it and find it: a sound plays with its mouth card; the child taps
 *    the tile that makes it. 5 to 6 of these, planned by the ladder (mostly
 *    wins, one or two stretches, a step down after two misses in a row). The
 *    number is fixed when the sitting is planned: a step down takes the place
 *    of rounds still to come, so every sitting ends (PhonicsSitting).
 * 2. Blend it: once the child can read two picture words, the sitting ends
 *    on one slide-and-pick word.
 *
 * Every answer is written to the child's ladder record (phonemeLadder.ts),
 * so the next sitting starts where this one left off.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { introducedSounds, PhonicsSitting, readableWords, soundsAlike, soundsOf, type LadderRecord, type Prompt } from './phonemeLadder';
import { SlideTrack } from './slide-blend';
import { PHONICS_WORDS, type Word } from './words';

export interface FindRound {
  step: 'find';
  prompt: Prompt;
  answer: string;
  /** Sound ids on the tiles, in the order shown. */
  choices: string[];
}

export interface BlendRound {
  step: 'blend';
  word: Word;
  sounds: string[];
  answer: string;
  /** Picture words, in the order shown. */
  choices: string[];
}

export type BenchRound = FindRound | BlendRound;

/** Tiles on a find board: 3, or 2 when the ladder asks for more help. */
export const BENCH_TILES = 3;
export const SCAFFOLD_TILES = 2;

/** A sitting aimed somewhere (a reading path stone): who plans its prompts and which sounds its tiles may show. */
export interface BenchFocus {
  /** Plans the prompts, after the sitting was counted (readingPath.ts planStepSitting). */
  plan: (rec: LadderRecord, rng: Rng) => Prompt[];
  /** Sounds the find boards may show (default: the ladder's introduced sounds). */
  tiles?: (rec: LadderRecord) => string[];
}

export class SoundBench extends Activity {
  readonly sitting: PhonicsSitting;
  /** The slide for the blend round. */
  track = new SlideTrack([]);
  private round?: BenchRound;
  private misses = 0;
  private blended = false;
  private readonly blendWords: Word[];
  private readonly byWord = new Map(PHONICS_WORDS.map((w) => [w.word, w]));

  constructor(
    mode: Mode,
    private readonly rng: Rng,
    readonly rec: LadderRecord,
    private readonly focus?: BenchFocus,
  ) {
    super(mode);
    // A new sitting: sounds asked today count once towards "seen in 2 sittings".
    rec.sittings++;
    this.sitting = new PhonicsSitting(rec, rng, focus?.plan(rec, rng));
    const readable = new Set(readableWords(rec));
    this.blendWords = shuffle(
      rng,
      PHONICS_WORDS.filter((w) => readable.has(w.word)),
    );
    this.round = this.findRound();
  }

  get current(): BenchRound | undefined {
    return this.round;
  }

  /** Find-the-sound rounds still to come (a miss never adds one). */
  get remaining(): number {
    return this.sitting.remaining;
  }

  word(w: string): Word {
    return this.byWord.get(w)!;
  }

  private findRound(): FindRound | undefined {
    const prompt = this.sitting.current;
    if (!prompt) return undefined;
    const size = prompt.scaffold ? SCAFFOLD_TILES : BENCH_TILES;
    // Never a tile that sounds the same as the answer (c and k are both /k/): tapping it would not be a mistake.
    const pool = this.focus?.tiles?.(this.rec) ?? introducedSounds(this.rec);
    const others = shuffle(
      this.rng,
      pool.filter((id) => !soundsAlike(id, prompt.sound)),
    ).slice(0, size - 1);
    return { step: 'find', prompt, answer: prompt.sound, choices: shuffle(this.rng, [prompt.sound, ...others]) };
  }

  private blendRound(): BlendRound | undefined {
    if (this.blended || this.blendWords.length < 2) return undefined;
    this.blended = true;
    const [word, other] = this.blendWords;
    const sounds = soundsOf(word.word);
    this.track = new SlideTrack(sounds);
    return { step: 'blend', word, sounds, answer: word.word, choices: shuffle(this.rng, [word.word, other.word]) };
  }

  /** The finger is over blend tile `i`: the sounds to say now. */
  slide(i: number): string[] {
    return this.round?.step === 'blend' ? this.track.reach(i) : [];
  }

  answer(choice: string): Outcome {
    const r = this.round;
    if (this.done || !r || !r.choices.includes(choice)) return IGNORED;
    if (r.step === 'blend' && !this.track.complete) return IGNORED;
    if (choice !== r.answer) {
      this.misses++;
      return this.wrong();
    }
    if (r.step === 'find') this.sitting.answer(this.misses);
    this.misses = 0;
    this.round = this.findRound() ?? this.blendRound();
    return this.right(true, !this.round);
  }
}
