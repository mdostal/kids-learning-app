/**
 * The two lessons on the new screen, by today's rules (train table redo, story tt-05; design discussion
 * 3.5). The rules themselves are today's (`TrainTable` in src/core/lantern/train.ts) and are not changed
 * here: the mats, the pieces, the seven steps, their order and their finish. What this file adds is how
 * a press on the new screen reaches them:
 *
 * - Nothing is in her hand until she picks a piece from the lesson's rack.
 * - A press on the gap lays the piece in her hand; with nothing in her hand it lays the piece the step
 *   asks for (as today). The wrong piece is not laid, and her hand is emptied (as today).
 * - A press on the switch flips it when the step asks for that.
 * - A press anywhere else lays nothing and leaves her hand as it is: the square gives its own answer.
 *
 * Story tt-07 adds the wrong-try ladder, the shown move and the hold to this file.
 */
import { TrainTable, type Board, type Piece } from '../../core/lantern/train';
import type { Answer } from '../../core/lantern/trainPress';

/** Each lesson's rack: the pieces its cues name, straight and curve as two pieces. No tools. */
export const LESSON_RACKS: readonly (readonly Piece[])[] = [
  ['straight', 'curve', 'bridge', 'tunnel'],
  ['straight', 'curve'],
];

/** What a press in a lesson did. */
export type LessonPress =
  /** The right piece went into the gap. */
  | { did: 'laid'; at: number; kind: Piece }
  /** The wrong piece on the gap: nothing is laid, her hand is emptied and the cue is said again. */
  | { did: 'wrong'; at: number }
  /** The switch the step asks for was flipped. */
  | { did: 'flipped'; at: number }
  /** Not the gap: the square's own answer, and nothing changes. `empty`: nothing lies there. */
  | { did: 'answer'; at: number; answer: Answer; empty: boolean };

/** One lesson, as it stands for this visit. */
export class Lesson {
  /** The piece in her hand; none until she picks. */
  hand: Piece | undefined;
  private readonly game: TrainTable;

  /** `level`: 0 for Lesson 1 (the loop), 1 for Lesson 2 (the three stops). */
  constructor(readonly level: number) {
    this.game = new TrainTable(level === 0 ? undefined : { done: 1, table: [] });
  }

  get board(): Board {
    return this.game.board;
  }

  /** The step being taught, counted from 0. */
  get step(): number {
    return this.game.step;
  }

  /** The cue of the step being taught (a key under train.), or undefined when the lesson is finished. */
  get cue(): string | undefined {
    return this.game.lesson?.cue;
  }

  /** What the step waits for next: a gap and its piece, or the switch to flip. */
  get goal(): { at: number; kind: Piece | 'flip' } | undefined {
    return this.game.goal;
  }

  get finished(): boolean {
    return this.game.finished;
  }

  get rack(): readonly Piece[] {
    return LESSON_RACKS[this.level];
  }

  /** A press on a square, with what is in her hand. */
  press(at: number): LessonPress {
    return this.use(this.hand, at);
  }

  /** A piece dragged from the rack and let go on a square. Her hand is emptied, as after any try. */
  drop(kind: Piece, at: number): LessonPress {
    return this.use(kind, at);
  }

  private use(kind: Piece | undefined, at: number): LessonPress {
    const tile = this.board.tiles[at];
    if (tile?.kind === 'switch' && this.game.flip(at)) return { did: 'flipped', at };
    const gap = tile ? undefined : this.game.lesson?.gaps.find((g) => g.at === at);
    if (!gap) {
      const answer: Answer = tile?.kind === 'chime' ? 'ring' : tile?.kind === 'cottage' ? 'door' : 'wobble';
      return { did: 'answer', at, answer, empty: !tile };
    }
    const piece = kind ?? gap.kind;
    this.hand = undefined;
    return this.game.place(piece, at) === 'laid' ? { did: 'laid', at, kind: piece } : { did: 'wrong', at };
  }
}
