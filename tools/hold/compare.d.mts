/** Types for tools/hold/compare.mjs (the held-press sweep's judgement). */

/** What the sweep reads off the page. */
export interface PageState {
  /** The running scenes. */
  scenes: string[];
  /** The #game data-* markers. */
  data: Record<string, string>;
  /** The open game's sitting book: rounds saved, whether the round has an answer in it, wrong tries. Null with no game open. */
  book: { rounds: number; answered: boolean; tries: number } | null;
}

/** Where the game is, as kinds. */
export interface Signature {
  scene: string;
  playing: boolean;
  ended: boolean;
  judged: boolean;
  open: Record<string, string>;
  scroll: Record<string, number>;
  /** How far each scroll offset went since just before the press (empty when that was not given). */
  moved: Record<string, number>;
}

/** One try: its signature 1 s and 3 s after the lift. */
export interface Try {
  s1: Signature;
  s3: Signature;
}

/** A difference the sweep found. */
export interface Difference {
  /** The screen (`place:writing`) or the game (`game:count-tap`). */
  where: string;
  thing: string;
  /** held: 150 ms against quick. again: held after closing what the quick press opened. long: 400 ms against 150 ms. */
  try: 'held' | 'again' | 'long';
  view: 'touch' | 'mouse';
  /** What differed, for the reader; not compared. */
  found: string;
}

/** A line of tools/hold/known.json. */
export interface Known extends Difference {
  verdict: 'fault' | 'drag' | 'harmless';
  triage?: string;
  reason?: string;
}

/** What a run covered. */
export interface Ran {
  wheres: readonly string[];
  view: 'touch' | 'mouse';
  tries: readonly Difference['try'][];
  /** Keys (differenceKey) of things that could not be compared in this run. */
  notCompared?: readonly string[];
}

/** A thing as the tap probe lists it (the part the sampling reads). */
export interface Listable {
  scene: string;
  type: string;
  name: string;
  texture: string;
  label?: string;
  hit?: { x: number; y: number; w: number; h: number } | null;
}

export const SCROLL_TOLERANCE: number;
export const OPEN_KEYS: readonly string[];
export const SCROLL_KEYS: readonly string[];
export const VERDICTS: readonly string[];
export function signatureOf(state: PageState, before?: Signature): Signature;
export function sameSignature(a: Signature, b: Signature): boolean;
export function compareTries(a: Try, b: Try, names?: { a: string; b: string }, how?: { scroll?: boolean }): string[];
export function openedBy(before: Signature, after: Signature): string[];
export function sampleKinds<T extends Listable>(things: readonly T[]): { thing: T; kind: string; nth: number; of: number }[];
export function differenceKey(d: Pick<Difference, 'where' | 'thing' | 'try' | 'view'>): string;
export function compareKnown<F extends Difference, K extends Known>(found: readonly F[], known: readonly K[], ran: Ran): { fresh: F[]; gone: K[] };
export function knownProblems(known: readonly Known[]): string[];
