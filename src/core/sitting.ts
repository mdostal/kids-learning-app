/**
 * The sitting book (games deep dive, story 01; design discussion Rule 8).
 *
 * A sitting is one opening of a game, played to its star. This is what one sitting writes to the
 * child's record: how each round went (right first time, right after a hint, or it needed the
 * answer shown) and the count of wrong tries that decides it. It was part of the panel
 * (ActivityScene) until 2026-12-26; it is plain TypeScript with no Phaser so that the game and the
 * tests run the same code. The guess sweep (tools/guess, `npm run guess:sweep`) plays made-up
 * children on the real rules and writes their rounds through this book.
 *
 * How a round is written, as it has been since 1.1.2 (nothing here changed when it moved):
 *
 * - Within a round the worst answer counts: first, then hint, then glow.
 * - A wrong try makes the round "hint"; the second wrong try since the last right answer makes it
 *   "glow" (WRONGS_THAT_COUNT_AS_SHOWN), and so does the answer being shown (the ladder's "show").
 * - A round is saved when it ends, and never after the game has finished (`close`).
 * - A puzzle game (src/core/puzzleRound.ts) writes one round for the whole sitting: the panel
 *   counts the sitting and hands the round over with the answer that ends the game.
 * - A sitting that is not recorded (`unrecorded`: a question that is only a sound was put with the
 *   sound off, story 05) writes no round to her record, and says so to whoever hears it closed, so
 *   that nothing learns from answers she could only guess.
 *
 * - In a game of finding pairs (src/core/activities/pairs.ts, backlog t-118) two cards that do not
 *   match are not an answer and write nothing. Each pair found is a round: "first" when she found
 *   it without forgetting a card she had turned, "hint" when she forgot one or the look-help came
 *   before it, "glow" when her card's partner was lit (the rules say which, the view notes it with
 *   `note`, and the pair goes through `answer`). The last pair cannot be missed: it is written
 *   "hint", which moves her level neither way, and marked `unmissable`, which keeps it out of
 *   `judged`: what the sitting tells the learning engine, so that a round nobody could get wrong is
 *   never read as help she needed.
 *
 * Games answer through one of three doors, and each keeps its own count of wrong tries:
 *
 * - `answer`: the shared path for rules that return an Outcome (ActivityScene.feedback);
 * - `react`: rules that return a Feedback (the Hanukkah games, ActivityScene.react), where the
 *   whole game is one round;
 * - `note` and `endRound`: views that judge by themselves (the tunes, the writing games).
 */

import type { Feedback } from './activity';
import { WRONGS_BEFORE_SHOW, WRONGS_THAT_COUNT_AS_SHOWN, type Outcome } from './activities/rules';
import type { RoundResult } from './skills';

/** What a saved round did to the level she plays at next time. */
export type LevelStep = 'up' | 'down' | 'stay';

/** Where a finished round goes: the child's skill record for this game (Progress.recordRound). */
export type SaveRound = (result: RoundResult) => 'up' | 'down' | null;

const RANK = { first: 0, hint: 1, glow: 2 } as const;

export class SittingBook {
  /** How the round being played is going: null until the child answers, then the worst so far. */
  private round: RoundResult | null = null;
  /** Wrong tries since the last right answer, on the Feedback path (`react`). */
  private misses = 0;
  /** Wrong tries since the last right answer, on the Outcome path (`answer`). */
  private wrongTries = 0;
  private readonly written: RoundResult[] = [];
  /** The saved rounds that could have gone wrong: all of them, but a memory game's last pair. */
  private readonly missable: RoundResult[] = [];
  /** The round being played could not be missed. */
  private free = false;
  private up = false;
  private closed = false;
  private counts = true;

  /**
   * `save` writes a finished round to the child's record. `puzzle`: the round is the whole thing
   * made (a jigsaw, a maze), so single answers write nothing.
   */
  constructor(
    private readonly save: SaveRound,
    private readonly puzzle = false,
  ) {}

  /** The rounds this sitting has saved, oldest first (a copy). */
  get rounds(): RoundResult[] {
    return [...this.written];
  }

  /**
   * The rounds of this sitting that measure her, oldest first (a copy): the saved rounds, without
   * any that could not be missed. This is what the learning engine hears when the game closes.
   */
  get judged(): RoundResult[] {
    return [...this.missable];
  }

  /** The round being played could not be missed (a memory game's last pair): it is saved, and not judged. */
  unmissable(): void {
    this.free = true;
  }

  /** How the round being played stands: null when no answer has been given in it. */
  get current(): RoundResult | null {
    return this.round;
  }

  /** False once the sitting was marked "not recorded": its rounds are not to move her level or her mastery. */
  get recorded(): boolean {
    return this.counts;
  }

  /** From now on this sitting writes nothing to her record. It stays so until the game is opened again. */
  unrecorded(): void {
    this.counts = false;
  }

  /** A saved round of this sitting moved her up a level: the guide cheers at the end. */
  get wentUp(): boolean {
    return this.up;
  }

  /** Note an answer in the round being played; the worst one counts (first, then hint, then glow). */
  note(result: RoundResult): void {
    if (this.round === null || RANK[result] > RANK[this.round]) this.round = result;
  }

  /** The answer had to be shown: a round with an answer in it counts as "needed the glow". */
  shown(): void {
    if (this.round !== null) this.note('glow');
  }

  /**
   * A judged answer on the shared path. `whole` is a puzzle game's one round, given by the panel's
   * count with the answer that ends the game (PuzzleSitting.note); other games leave it out.
   * Returns what the round did to her level when this answer saved one, else null.
   */
  answer(out: Outcome, whole?: RoundResult | null): LevelStep | null {
    if (out.verdict === 'ignored') return null;
    if (out.verdict === 'right') {
      this.wrongTries = 0;
      // A piece is not a round: nothing is saved until the game is done.
      if (this.puzzle) {
        if (!whole) return null;
        this.round = whole;
        return this.endRound();
      }
      this.note('first');
      return out.roundDone ? this.endRound() : null;
    }
    // When the ladder already shows the answer the try is not counted again; the round is "glow" either way.
    const shown = out.hint === 'show' || ++this.wrongTries >= WRONGS_THAT_COUNT_AS_SHOWN;
    if (!this.puzzle) this.note(shown ? 'glow' : 'hint');
    return null;
  }

  /**
   * A judged step from rules that report a Feedback. `point`: this wrong try is the one from which
   * the quiet ring points at the answer (WRONGS_BEFORE_SHOW). `step`: what the round did to her
   * level, when "done" saved it.
   */
  react(fb: Pick<Feedback, 'kind'>): { point: boolean; step: LevelStep | null } {
    if (fb.kind === 'wrong') {
      this.misses++;
      this.note(this.misses >= WRONGS_THAT_COUNT_AS_SHOWN ? 'glow' : 'hint');
      return { point: this.misses >= WRONGS_BEFORE_SHOW, step: null };
    }
    if (fb.kind !== 'right' && fb.kind !== 'done') return { point: false, step: null };
    this.misses = 0;
    this.note('first');
    return { point: false, step: fb.kind === 'done' ? this.endRound() : null };
  }

  /**
   * The round ended: save how it went, which may move the level for the next time this game opens.
   * Returns null when there was nothing to save (no answer in the round, or the game has finished).
   */
  endRound(): LevelStep | null {
    if (this.round === null || this.closed) return null;
    this.written.push(this.round);
    if (!this.free) this.missable.push(this.round);
    const step = (this.counts ? this.save(this.round) : null) ?? 'stay';
    this.round = null;
    this.free = false;
    if (step === 'up') this.up = true;
    return step;
  }

  /** The game has finished: nothing more is saved in this sitting. */
  close(): void {
    this.closed = true;
  }
}
