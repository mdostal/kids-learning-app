/**
 * Sight words: the Dolch pre-primer and primer lists (public domain; source
 * in docs/sources.md), shared by SP-12 sight word pop and SP-13 sight word
 * memory. Words are kept as written ("I" is a capital); their lines are
 * words.sight.<word, lowercase>.
 */

import sight from '../../../../content/words/sight.json';

export type SightList = 'prePrimer' | 'primer';

export const PRE_PRIMER: readonly string[] = sight.prePrimer;
export const PRIMER: readonly string[] = sight.primer;
export const SIGHT_LISTS: Record<SightList, readonly string[]> = { prePrimer: PRE_PRIMER, primer: PRIMER };
export const LOOK_ALIKES: readonly (readonly string[])[] = sight.lookAlikes;
export const SOUND_ALIKES: readonly (readonly string[])[] = sight.soundAlikes;

/** What a memory card can show instead of a word: a color patch or some dots. */
export interface SightPicture {
  color?: string;
  dots?: number;
}
export const SIGHT_PICTURES: Readonly<Record<string, SightPicture>> = sight.pictures;

/** The words a list name stands for ('both' is the two lists together). */
export function sightWords(list: SightList | 'both'): readonly string[] {
  return list === 'both' ? [...PRE_PRIMER, ...PRIMER] : SIGHT_LISTS[list];
}

/** The line id for a sight word. */
export function sightLineId(word: string): string {
  return `words.sight.${word.toLowerCase()}`;
}

/** The word that looks like this one (was -> saw), if it has one. */
export function lookAlike(word: string): string | undefined {
  const pair = LOOK_ALIKES.find((p) => p.includes(word));
  return pair?.find((w) => w !== word);
}

/** Two words that sound the same when spoken (to, two, too) are never asked side by side. */
export function soundsAlike(a: string, b: string): boolean {
  return a !== b && SOUND_ALIKES.some((g) => g.includes(a) && g.includes(b));
}
