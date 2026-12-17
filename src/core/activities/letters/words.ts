/**
 * The Letter Garden's word lists (content/words/*.json) and levels
 * (content/letters/levels.json). Levels are data, not code (plan section 1):
 * Easy starts at level 1 and Hard at the last level.
 */

import cvc from '../../../../content/words/cvc.json';
import four from '../../../../content/words/four.json';
import holiday from '../../../../content/words/holiday.json';
import satpin from '../../../../content/words/satpin.json';
import levels from '../../../../content/letters/levels.json';
import type { Mode } from '../../progress';

export interface Word {
  word: string;
  /** Texture key of its picture (docs/art). */
  picture: string;
}

export type HolidayWorld = 'christmas' | 'hanukkah' | 'kwanzaa';

export interface HolidayWord extends Word {
  world: HolidayWorld;
  level: number;
}

export const CVC_WORDS: readonly Word[] = cvc.words;
export const FOUR_WORDS: readonly Word[] = four.words;
export const HOLIDAY_WORDS: readonly HolidayWord[] = holiday.words as HolidayWord[];
/** The Reading Cabin's picture words, sound by sound (phonemeLadder.ts). Not spelling words: kept out of ALL_WORDS. */
export const PHONICS_WORDS: readonly Word[] = satpin.words;

export const WORD_LISTS = { cvc: CVC_WORDS, four: FOUR_WORDS } as const;
export type WordListName = keyof typeof WORD_LISTS;

/** Every spelling word the app knows (to keep distractors from making a real word). */
export const ALL_WORDS: ReadonlySet<string> = new Set([...CVC_WORDS, ...FOUR_WORDS, ...HOLIDAY_WORDS].map((w) => w.word));

export const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');
export const VOWELS = ['a', 'e', 'i', 'o', 'u'];

export const LEVELS = levels;
export type LetterActivity = Exclude<keyof typeof levels, 'about'>;

/** Easy plays the first level, Hard the last (the child can switch in the panel). */
export function levelIndex(mode: Mode, count: number): number {
  return mode === 'hard' ? count - 1 : 0;
}

export function levelFor<K extends LetterActivity>(activity: K, mode: Mode, level?: number): (typeof levels)[K][number] {
  const all = levels[activity] as (typeof levels)[K];
  const i = level === undefined ? levelIndex(mode, all.length) : Math.min(all.length, Math.max(1, level)) - 1;
  return all[i] as (typeof levels)[K][number];
}
