/*
 * The states the train table is opened in for the check, each as the child's save that gives it
 * (src/core/lantern/train.ts TrainSave), and the numbers its rules are asked with. Used by all
 * three parts, so nothing here needs a page or the game's build.
 */
import { FREE_ROWS, type TrainSave } from '../../../src/core/lantern/train';
import type { Start } from '../core/adapter';
import { NUMBERS, type Numbers } from '../core/rules';

/** The name the known list goes by (tools/table/known/train.json). */
export const NAME = 'train';

/**
 * The numbers the rules are asked with here. One differs from the core's: a child who covers the
 * table column by column lays lines as long as the table is tall, so "a ride after the coverer"
 * is a whole line of this table, not eight squares.
 */
export const TRAIN_NUMBERS: Numbers = { ...NUMBERS, rideAfterCover: FREE_ROWS };

export const STARTS: readonly Start[] = [
  { id: 'lesson-1', mode: 'lesson', empty: false },
  { id: 'lesson-2', mode: 'lesson', empty: false },
  { id: 'free-empty', mode: 'free', empty: true },
  { id: 'free-full', mode: 'free', empty: false },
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
