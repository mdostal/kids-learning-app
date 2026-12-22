/**
 * Story Book (PANT-2636, plan section 3 "C3"): a page shows one decodable
 * word. The child slides a finger under it to read it, sound by sound, and
 * the picture paints itself in. There is nothing to get wrong: reading the
 * page is the answer. 3 pages a visit; on Hard the last page is a tiny
 * sentence ("an ant sat"), read a word at a time, with its picture.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { readableSentences, soundsOf, type LadderRecord } from './phonemeLadder';
import { SlideTrack, sledWords } from './slide-blend';
import { PHONICS_WORDS } from './words';

export interface BookPage {
  /** The word or sentence on the page. */
  text: string;
  /** What the finger slides along: a word's sounds, or a sentence's words. */
  tiles: string[];
  sentence: boolean;
  /** Texture key of the picture that paints in. */
  picture: string;
}

export const BOOK_PAGES = 3;

/** Decodable sentences (Units 1–9) and the picture each one paints. */
export const SENTENCE_PICTURES: Readonly<Record<string, string>> = {
  'an ant sat': 'word-ant',
  'tap a pan': 'word-pan',
  'a pin in a tin': 'word-tin',
  'a dog on a mat': 'word-dog',
  'dig in a pit': 'word-pit',
  'a cat in a net': 'word-cat',
  'a pet cat sat': 'word-cat',
  'a hen in a hat': 'word-hen',
  'a cup on a rug': 'word-cup',
  'a dog on a log': 'word-log',
  'a fox in a van': 'word-fox',
  'a big ship': 'word-ship',
  'a frog on a log': 'frog',
  'a cake on a mat': 'word-cake',
  'a tree on a hill': 'tree',
};

export class ReadReveal extends Activity {
  readonly pages: BookPage[];
  page = 0;
  track: SlideTrack;

  constructor(mode: Mode, rng: Rng, rec: LadderRecord) {
    super(mode);
    const sentences = mode === 'hard' ? readableSentences(rec).filter((s) => SENTENCE_PICTURES[s]) : [];
    const words = sledWords(rec, rng, sentences.length > 0 ? BOOK_PAGES - 1 : BOOK_PAGES);
    this.pages = words.map((w) => ({ text: w.word, tiles: soundsOf(w.word), sentence: false, picture: w.picture }));
    if (sentences.length > 0) {
      const s = shuffle(rng, sentences)[0];
      this.pages.push({ text: s, tiles: s.split(' '), sentence: true, picture: SENTENCE_PICTURES[s] });
    }
    this.track = new SlideTrack(this.current?.tiles ?? []);
  }

  get current(): BookPage | undefined {
    return this.pages[this.page];
  }

  /** The finger is over tile `i`: the sounds (or words) to say now. */
  slide(i: number): string[] {
    return this.done ? [] : this.track.reach(i);
  }

  /** The finger lifted: a page read to the end paints its picture and turns. Otherwise nothing happens. */
  finishPage(): Outcome {
    if (this.done || !this.track.complete) return IGNORED;
    this.page++;
    this.track = new SlideTrack(this.current?.tiles ?? []);
    return this.right(true, this.page >= this.pages.length);
  }
}

/** Every page's picture exists as a word picture (checked by the unit test). */
export const BOOK_PICTURES: readonly string[] = [...new Set([...PHONICS_WORDS.map((w) => w.picture), ...Object.values(SENTENCE_PICTURES)])];
