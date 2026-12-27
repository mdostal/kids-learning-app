/*
 * What a game gives the table check (docs/dev.md "The table check"): how its screen is opened in a
 * chosen state, what can be pressed, how the state is read, its own words, and the rules only it
 * has. The core (this folder) knows nothing else of the game.
 */
import type { ChildKind } from './children';
import type { Numbers, Rule } from './rules';
import type { Finding, Press, Said, Seat, Square, TableState, Words } from './types';

/** A state the screen can be opened in. */
export interface Start {
  id: string;
  /** The game asks for one thing at a time here; otherwise she builds as she likes. */
  guided: boolean;
  /** A table she builds as she likes, with nothing on it: where the row layer and the coverer play. */
  empty: boolean;
}

/** The rules alone, with how a made-up child presses them. */
export interface RulesTable extends Seat {
  /** The table after it is saved and opened again; null when what is on screen is not kept. */
  kept(): Square[] | null;
  /** What the game asked for is done. */
  finished(): boolean;
}

/** The real dialog in a bare page, on a clock that moves only when told. */
export interface DialogTable extends Seat {
  wait(ms: number): void;
  /** Every line asked for since it opened, timed from the opening. */
  speech(): Said[];
  /** Milliseconds since it opened. */
  now(): number;
  /** Errors the page reported since it opened. */
  errors(): string[];
  kept(): Square[] | null;
  /** From its first square, how many squares the arrow keys reach, and how many there are. */
  arrowReach(): { reached: number; of: number };
  /** Take the page back to how it was found. Call it when done, open or not. */
  dispose(): void;
}

/** One thing a child can do, and what on screen shows that she can. */
export interface Action {
  id: string;
  /** How it is done. */
  how: string;
  /** Opens the screen as it needs (each opening puts the last away), and says what shows the action, or null when nothing does. */
  shown(open: (start: string) => DialogTable): string | null;
}

/** One child's play, when she is done, for the rules only the game has. */
export interface Sitting<T extends Seat> {
  kind: ChildKind;
  start: Start;
  table: T;
  played: readonly Press[];
  /** What this child chose (the coverer's piece: the id of the tool she took). */
  chose?: string;
  /** The way she went over the squares (the coverer's order), in words. */
  how?: string;
}

/** A finding about all the children of one kind; `child` is one who shows it. */
export type KindFinding = Finding & { child?: number };

/** The rules only this game has, and how they are asked. */
export interface OwnRules {
  rules: readonly Rule[];
  /** How a kind of child plays a state on the rules alone, where these rules need more than the core's way. */
  plays?(kind: ChildKind, start: Start): { children?: number; presses?: number; until?: (state: TableState) => boolean } | undefined;
  /** Asked when a child is done on the rules alone. `figure` is one number of her play, handed to `ofAll`. */
  onRules?(sitting: Sitting<RulesTable>): { findings: Finding[]; figure?: number };
  /** Asked once of all the children of one kind in one state on the rules alone. */
  ofAll?(kind: ChildKind, start: Start, figures: readonly number[]): { findings: KindFinding[]; notes: { rule: number | string; text: string }[] };
  /** Asked when a child is done on the dialog, before she is taken home. It may let time pass. */
  onDialog?(sitting: Sitting<DialogTable>): Finding[];
}

export interface TableAdapter {
  /** The screen's name. */
  name: string;
  starts: readonly Start[];
  numbers: Numbers;
  words: Words;
  /** The lines that tell her what to do (rule 8). */
  instructions: readonly string[];
  /** What sort of line an id is: lines of one sort share one line of the known list. Default: the id. */
  lineSort?(id: string): string;
  actions: readonly Action[];
  own?: OwnRules;
  /** A seat at the rules alone. */
  seat(start: string): RulesTable;
  /** The dialog, with the game's reduced setting off or on. */
  screen(start: string, opts: { reduced: boolean }): DialogTable;
}
