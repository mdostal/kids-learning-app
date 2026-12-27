/*
 * The words the table check is written in (docs/dev.md "The table check"). Nothing here knows a
 * game: a game's adapter (tools/table/<game>/) turns its own screen into these, and adds to a
 * state whatever only it has.
 */

/** Where a rule is asked: on the rules alone, on the dialog in a bare page, or with real touches in a browser. */
export type Part = 'rules' | 'dialog' | 'finger';

/**
 * When a press on the table acts: when the finger lands, or when it lifts. A game's finger adapter
 * says which (FingerTable.pressActs), and the finger part holds the screen to it: with one finger
 * resting and a second tapping, the two presses must take effect in the order that goes with it
 * (fingerPart.ts restingOrder). A screen that says 'land' and acts on the lift fails, and the
 * other way round.
 */
export type PressActs = 'land' | 'lift';

/** One thing a child can press. */
export interface Thing {
  /** A name that stays the same for as long as the screen is open ("square 12", "bar 2"). */
  id: string;
  /** square: a place on the table. tool: something she takes in hand. control: a button. leave: the button that closes the screen. */
  role: 'square' | 'tool' | 'control' | 'leave';
  /**
   * What the adapter says the thing is for; the core reads only these:
   *   line    the tool a child lays a line with
   *   path    a tool whose piece is part of a path
   *   eraser  a tool that takes things off
   *   go      sets something moving along what she built
   *   sweep   clears the table        undo  takes the last sweep back
   */
  tags: readonly string[];
  /** What a screen reader says for it ('' when it has no name). */
  name: string;
  /** The picture it shows, in words or as the picture itself (a button; unset for a square). */
  picture?: string;
  /** It looks switched off. */
  off?: boolean;
  /** The screen points at it now: it is what the game asks her for. */
  asked?: boolean;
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
  /** Which way it is set, for a piece that can be set two ways. */
  to?: number;
  /** Marks shown on the square, in the game's own words. */
  marks: readonly string[];
}

/** The screen as plain data. A game's adapter may hand back more than this; the core reads only this. */
export interface TableState {
  open: boolean;
  /** The mode she is in, in the game's own words: failing lines say it. */
  mode: string;
  /** The game asks her for one thing at a time. */
  guided: boolean;
  /** The id of the tool in her hand ('' when none). */
  tool: string;
  /** The screen says it is busy: presses may wait. */
  busy: boolean;
  /** Something she set going is still moving. */
  moving: boolean;
  squares: Square[];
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
  /** The tool in her hand when she pressed. */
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
  /** Time passes (the dialog's clock). Not on the rules. */
  wait?(ms: number): void;
  /** Milliseconds since the screen opened. Not on the rules. */
  now?(): number;
}

/** One line said, as a speech log keeps it. */
export interface Said {
  id: string;
  text: string;
  spoken: boolean;
  startedAt: number;
  endedAt?: number;
  cutBy?: string;
}

/** The words a failing line is written in, where the game has its own. */
export interface Words {
  /** The setting that asks the game for less (less motion, less waiting), as the game names it. */
  reduced: string;
  /** The tool that takes things off, in her hand. */
  eraser: string;
  /** What is laid on a square. */
  piece: string;
  /** What she takes in hand. */
  tool: string;
}

export const WORDS: Words = { reduced: 'the reduced setting', eraser: 'the eraser', piece: 'a piece', tool: 'the tool' };

/**
 * How bad a failure was, in numbers that only matter when they grow ("lock s": 10). A run that
 * finds one of them above the listed number by more than the slack is a new failure: a listed line
 * must not hide the fault getting worse.
 */
export type Worst = Record<string, number>;

/** One thing found against a rule; the part that found it adds who met it and where. */
export interface Finding {
  rule: number | string;
  /** Where it holds, when that is not the state the screen was opened in: a press is judged by the mode she was in, a line said by no state at all. */
  where?: string;
  what?: string;
  found: string;
  worst?: Worst;
  /** How far above the listed number a run may go; unset: a tenth of the listed number. */
  slack?: number;
  /** It could not be asked this time. It keeps a listed line from being called gone, and is never a new line. */
  unasked?: true;
  /**
   * It was asked of her and she passed. It is not a failure and is never a line. A rule that answers
   * `unasked` for some children of a line and can be asked of others says this for the ones it was
   * asked of and who passed: without it the check cannot tell a line every asked child passes (gone)
   * from one that no child was asked (not asked this run), and the line would stay for ever.
   */
  passed?: true;
}

/** One failing line: which rule, who met it, where, and (when the rule is asked thing by thing) on what. */
export interface Failure {
  part: Part;
  /** The rule's number, or a short name for a rule that has none. */
  rule: number | string;
  /** The made-up child, or the name of a fixed probe. */
  who: string;
  /** The state the screen was opened in, or the mode she was in; in the finger part, with the window's size. */
  where: string;
  /** The thing, line or picture the failure is about, when the rule is asked of each. */
  what?: string;
  /**
   * The things it failed on, by name, in order, when one line stands for several things of a sort.
   * They are part of what is compared: a thing that fails and is not named here is a new failure.
   */
  things?: string[];
  /** The first child who met it, so she can be played again. */
  seed?: number;
  /** What was seen. For the reader; never compared. */
  found: string;
  worst?: Worst;
  slack?: number;
}

/** A figure that is shown and never fails the check. */
export interface Note {
  part: Part;
  rule: number | string;
  where: string;
  text: string;
}

type Keyed = Pick<Failure, 'part' | 'rule' | 'who' | 'where' | 'what' | 'things'>;

/** A line without the names of the things it failed on. */
export const sortKeyOf = (f: Keyed): string => [f.part, f.rule, f.who, f.where, f.what ?? ''].join(' | ');
/** What two lines are compared by. */
export const keyOf = (f: Keyed): string => sortKeyOf(f) + (f.things ? ' | ' + f.things.join(', ') : '');
