/*
 * The states the train table is opened in for the check, each as the child's save that gives it
 * (src/core/lantern/train.ts TrainSave), with its numbers, its words and the shape of its state.
 * Used by all three parts, so nothing here needs a page or the game's build.
 */
import type { TrainSave } from '../../../src/core/lantern/train';
import type { Start } from '../core/adapter';
import { NUMBERS, type Numbers } from '../core/rules';
import type { TableState, Words } from '../core/types';

/** The name the known lists go by (tools/table/known/train.json and train-finger.json). */
export const NAME = 'train';

/** The words at the top of the train's known lists. */
export const ABOUT =
  'The train table: what the table check finds failing (docs/dev.md, The table check). One line per rule, child or probe, state and thing. The check passes only when what it finds is this list exactly. The list only gets shorter: a story of the train table redo that fixes a fault takes its lines off. seed is the first child who met it; found is what was seen when the line was written, for the reader, and is not compared; things are the names a line stands for, and worst holds numbers that must not grow.';

/** The numbers the core's rules are asked with here: the core's own. The train's own rules have theirs (rules.ts RIDE). */
export const TRAIN_NUMBERS: Numbers = { ...NUMBERS };

/** The game's own words, as the failing lines say them. */
export const TRAIN_WORDS: Words = { reduced: 'Calm Mode', eraser: 'the rubber', piece: 'a piece', tool: 'the rack item' };

/** The mode she is in, as the failing lines say it. */
export const modeWords = (free: boolean): string => (free ? 'free play' : 'a lesson');

/** The table's state with what only a train table has: the train, and its last ride. */
export interface TrainState extends TableState {
  /** The train: hidden, standing or running; where it stands. */
  train: 'hidden' | 'standing' | 'running';
  trainAt?: number;
  /** The last ride: the squares passed, whether it was a loop, whether it ended at a loose end. */
  ride?: { path: number[]; loop: boolean; loose: boolean };
}

export const STARTS: readonly Start[] = [
  { id: 'lesson-1', guided: true, empty: false },
  { id: 'lesson-2', guided: true, empty: false },
  { id: 'free-empty', guided: false, empty: true },
  { id: 'free-full', guided: false, empty: false },
];

const straight = (at: number): TrainSave['table'][number] => ({ at, kind: 'straight', rot: 0 });

/**
 * A free table with a railway on it: a line of eight along row 2, a small loop of four curves at
 * the bottom right, and one each of the other pieces.
 */
const FULL: TrainSave['table'] = [
  { at: 2, kind: 'cottage', rot: 0 },
  ...[8, 9, 10, 11, 12, 13, 14, 15].map(straight),
  { at: 19, kind: 'bridge', rot: 1 },
  { at: 24, kind: 'chime', rot: 0 },
  { at: 25, kind: 'switch', rot: 0, to: 0 },
  { at: 26, kind: 'tunnel', rot: 0 },
  { at: 29, kind: 'curve', rot: 1 },
  { at: 30, kind: 'curve', rot: 2 },
  { at: 37, kind: 'curve', rot: 0 },
  { at: 38, kind: 'curve', rot: 3 },
];

/** The save that opens the table in a state; undefined for a child who has never played. */
export function saveFor(start: string): TrainSave | undefined {
  if (start === 'lesson-1') return undefined;
  if (start === 'lesson-2') return { done: 1, table: [] };
  if (start === 'free-empty') return { done: 2, table: [] };
  if (start === 'free-full') return { done: 2, table: FULL.map((p) => ({ ...p })) };
  throw new Error(`the train table has no state called "${start}"`);
}
