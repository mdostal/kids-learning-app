/*
 * The words the table check is written in (docs/dev.md "The table check"). Nothing here knows a
 * game: a game's adapter (tools/table/<game>/) turns its own screen into these.
 */

/** Where a rule is asked: on the rules alone, on the dialog in a bare page, or with real touches in a browser. */
export type Part = 'rules' | 'dialog' | 'finger';

/** One thing a child can press. */
export interface Thing {
  /** A name that stays the same for as long as the screen is open ("square 12", "rack straight", "bar 2"). */
  id: string;
  /** square: a place on the table. tool: something in the rack. control: a button. leave: the button that closes the screen. */
  role: 'square' | 'tool' | 'control' | 'leave';
  /**
   * What the adapter says the thing is for; the core reads only these:
   *   line    the rack item a child lays a line with
   *   track   a rack item whose piece carries a train
   *   eraser  a rack item that takes things off
   *   go      sends the train
   *   sweep   clears the table        undo  takes the last sweep back
   */
  tags: readonly string[];
  /** What a screen reader says for it ('' when it has no name). */
  name: string;
  /** The picture it shows, in words or as the picture itself (a button; unset for a square). */
  picture?: string;
  /** It looks switched off. */
  off?: boolean;
  /** A square's place in TableState.squares, and its column and row, from 0. */
  at?: number;
  col?: number;
  row?: number;
}

/** One square of the table, as plain data. */
export interface Square {
  /** What lies on it; '' when it is empty. */
  kind: string;
  /** Quarter turns. */
  rot: number;
  /** Which way a switch is set. */
  to?: number;
  /** Marks shown on the square: 'turn' (a press turns the piece), 'end' (a ride stopped here). */
  marks: readonly string[];
}

/** The screen as plain data. */
export interface TableState {
  open: boolean;
  /** 'free' or 'lesson'. */
  mode: string;
  /** The id of the rack item in her hand ('' when none). */
  tool: string;
  /** The screen says it is busy (a celebration): presses may wait. */
  busy: boolean;
  squares: Square[];
  /** The train: hidden, standing or running; where it stands. */
  train: 'hidden' | 'standing' | 'running';
  trainAt?: number;
  /** The last ride: the squares passed, whether it was a loop, whether it ended at a loose end. */
  ride?: { path: number[]; loop: boolean; loose: boolean };
}

/** What a press was answered with, at once. */
export interface Answer {
  /** Something on screen changed. */
  seen: boolean;
  /** A sound that is not speech was played. */
  tone: boolean;
  /** Lines that began because of it. */
  words: string[];
}

/** One press of a sitting. */
export interface Press {
  n: number;
  thing: Thing;
  /** The rack item in her hand when she pressed. */
  hand?: Thing;
  /** Milliseconds since the sitting began (0 on the rules, where there is no clock). */
  at: number;
  before: TableState;
  after: TableState;
  /** Unset on the rules, where nothing is seen or heard. */
  answer?: Answer;
}

/** A seat a made-up child plays at: the rules, or the dialog. */
export interface Seat {
  things(): Thing[];
  read(): TableState;
  press(id: string): Answer | undefined;
  /** Time passes (the dialog's fake clock). Not on the rules. */
  wait?(ms: number): void;
  /** Milliseconds since the screen opened. Not on the rules. */
  now?(): number;
}

/** One line said, as the game's speech log keeps it (src/core/speechLog.ts in the game this was made for). */
export interface Said {
  id: string;
  text: string;
  spoken: boolean;
  startedAt: number;
  endedAt?: number;
  cutBy?: string;
}

/** One failing line: which rule, who met it, where, and (when the rule is asked thing by thing) on what. */
export interface Failure {
  part: Part;
  /** The rule's number, or 'names' and 'keys' for the two added rules. */
  rule: number | string;
  /** The made-up child, or the name of a fixed probe. */
  who: string;
  /** The state the screen was opened in; in the finger part, with the window's size. */
  where: string;
  /** The thing, line or picture the failure is about, when the rule is asked of each. */
  what?: string;
  /** The first seed that met it (a child), so it can be played again. */
  seed?: number;
  /** What was seen. For the reader; never compared. */
  found: string;
}

/** A figure that is shown and never fails the check. */
export interface Note {
  part: Part;
  rule: number | string;
  where: string;
  text: string;
}

export const keyOf = (f: Failure): string => [f.part, f.rule, f.who, f.where, f.what ?? ''].join(' | ');
