/*
 * What a game gives the table check (docs/dev.md "The table check"): how its screen is opened in a
 * chosen state, what can be pressed, how the state is read, and the few things only the game knows.
 * The core (this folder) knows nothing else of the game.
 */
import type { Numbers } from './rules';
import type { Said, Seat, Square } from './types';

/** A state the screen can be opened in. */
export interface Start {
  id: string;
  /** Free play, or a lesson that asks for one thing at a time. */
  mode: 'free' | 'lesson';
  /** A free table with nothing on it: where the row layer and the coverer play. */
  empty: boolean;
}

/** The rules alone, with how a made-up child presses them. */
export interface RulesTable extends Seat {
  /** The squares the train would pass if it were sent now ([] when there is no train to send). */
  ride(): number[];
  /** How many joins there are between the squares of a row. */
  joinsAlong(row: number): number;
  /** The table after it is saved and opened again; null when what is on screen is not kept (a lesson). */
  kept(): Square[] | null;
  /** A lesson: it is finished. */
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
  joinsAlong(row: number): number;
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

export interface TableAdapter {
  /** The screen's name, as the known list is named (tools/table/known/<name>.json). */
  name: string;
  starts: readonly Start[];
  numbers: Numbers;
  /** The lines that tell her what to do (rule 8). */
  instructions: readonly string[];
  /** What sort of line an id is ("a lesson cue"): lines of one sort share one line of the known list. Default: the id. */
  lineSort?(id: string): string;
  actions: readonly Action[];
  rules(start: string): RulesTable;
  dialog(start: string, opts: { calm: boolean }): DialogTable;
}
