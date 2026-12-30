/** Types for tools/hold/lifts.mjs (the held-press sweep's code check). */

/** A lift handler found in the code. */
export interface Lift {
  file: string;
  /** The function it is in: `Class.method`, a function's or a constant's name, or `(top)`. */
  in: string;
  /** What it listens on, as written (call arguments dropped). */
  on: string;
  event: string;
  /** Its number among those in the same function, on the same thing, for the same event. */
  n: number;
  /** How it listens: Phaser's `on`, the page's own events, or something a person must look at. */
  via: 'on' | 'page' | 'other';
  line: number;
}

/** A line of tools/hold/lifts.json. */
export interface Listed {
  file: string;
  in: string;
  on: string;
  event: string;
  n: number;
  kind: string;
  reason: string;
  triage?: string;
}

export const LIFT_KINDS: readonly string[];
export function scanSource(file: string, text: string): Lift[];
export function scanLifts(root: string): Lift[];
export function liftKey(l: Pick<Lift, 'file' | 'in' | 'on' | 'event' | 'n'>): string;
export function liftOn(l: Lift): 'scene' | 'thing' | 'page';
export function liftProblems(found: readonly Lift[], listed: readonly Listed[]): string[];
