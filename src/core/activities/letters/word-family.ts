/**
 * SP-11 Word families (Word Tree): a block word sits on the tree ("cat").
 * Nubbin asks for a new word in the same family ("hat"), and the child spins
 * one block until the word is made. Each new word grows a fruit on the tree.
 *
 * L1: only the first letter changes, and its block has 3 letters on it.
 * L2: only the first letter changes, and its block has the whole alphabet.
 * L3: the last letter or the vowel changes (cat -> cap, cat -> cut).
 *
 * Spinning past letters is never a mistake. When the block rests on a letter
 * that is not the asked-for word, the scene calls settle(): that climbs the
 * hint ladder, and tells the scene whether the block now spells a real word
 * from our lists or not (a non-word gets a soft "hmm" first). Only real words
 * from content/words/families.json and the spelling lists count as words.
 */

import families from '../../../../content/words/families.json';
import type { Mode } from '../../progress';
import { Activity, IGNORED, RESTING_TRIES_BEFORE_SHOW, shuffle, type Outcome, type Rng } from '../rules';
import { ALL_WORDS, ALPHABET, levelFor, VOWELS } from './words';

export interface Family {
  rime: string;
  words: string[];
}

export const FAMILIES: readonly Family[] = families.families;
export const CHANGES: readonly { from: string; to: string }[] = families.changes;
const PICTURES: Record<string, string> = families.pictures;

/** Every word the word tree accepts as a real word. */
export const TREE_WORDS: ReadonlySet<string> = new Set([
  ...ALL_WORDS,
  ...FAMILIES.flatMap((f) => f.words),
  ...CHANGES.flatMap((c) => [c.from, c.to]),
]);

/** A word's picture (docs/art texture key), or undefined when it has none. */
export function familyPicture(word: string): string | undefined {
  return PICTURES[word];
}

export interface FamilyRound {
  /** The word on the tree before the spin. */
  from: string;
  /** The word Nubbin asks for. */
  target: string;
  /** Which letter changes (its block spins; the others stay still). */
  at: number;
  /** The letters on the spinning block, in spin order. */
  ring: string[];
}

export interface FamilySpin {
  /** The word the blocks spell now. */
  word: string;
  out: Outcome;
}

export interface FamilySettle {
  out: Outcome;
  /** The blocks spell a word from our lists (false: a soft "hmm"). */
  real: boolean;
}

/** The ring for one changing letter: the right letter, the one it starts on, and others. */
function makeRing(rng: Rng, target: string, start: string, choices: number, pool: readonly string[]): string[] {
  if (choices >= pool.length) return [...pool];
  const others = shuffle(
    rng,
    pool.filter((l) => l !== target && l !== start),
  ).slice(0, Math.max(0, choices - 2));
  return shuffle(rng, [target, start, ...others]);
}

/** The index of the one letter that differs between two words of the same length. */
export function changedAt(a: string, b: string): number {
  const diffs = a.split('').map((ch, i) => (ch === b[i] ? -1 : i)).filter((i) => i >= 0);
  if (a.length !== b.length || diffs.length !== 1) throw new Error(`${a} -> ${b} must change exactly one letter`);
  return diffs[0];
}

export class WordFamily extends Activity {
  readonly config: ReturnType<typeof levelFor<'word-family'>>;
  readonly rounds: FamilyRound[];
  /** The family on the tree (levels 1 and 2). */
  readonly family?: Family;
  /** The first word on the tree. */
  readonly start: string;
  round = 0;
  /** Which letter of the ring faces the child. */
  face = 0;
  /** Words made so far: one fruit each. */
  readonly made: string[] = [];

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode, RESTING_TRIES_BEFORE_SHOW);
    const c = (this.config = levelFor('word-family', mode, level));
    if (c.change === 'first') {
      const family = (this.family = FAMILIES[Math.floor(rng() * FAMILIES.length)]);
      const [start, ...rest] = family.words;
      this.start = start;
      let from = start;
      this.rounds = shuffle(rng, rest)
        .slice(0, c.rounds)
        .map((target) => {
          const r: FamilyRound = { from, target, at: 0, ring: makeRing(rng, target[0], from[0], c.choices, ALPHABET) };
          from = target;
          return r;
        });
    } else {
      this.rounds = shuffle(rng, CHANGES)
        .slice(0, c.rounds)
        .map(({ from, to }) => {
          const at = changedAt(from, to);
          // A vowel turns through the vowels; a last letter through the whole alphabet.
          const pool = VOWELS.includes(to[at]) ? VOWELS : ALPHABET;
          return { from, target: to, at, ring: makeRing(rng, to[at], from[at], c.choices, pool) };
        });
      this.start = this.rounds[0].from;
    }
    this.resetFace();
  }

  get current(): FamilyRound | undefined {
    return this.rounds[this.round];
  }

  /** The word the blocks spell now. */
  get word(): string {
    const r = this.current;
    if (!r) return this.rounds[this.rounds.length - 1]?.target ?? this.start;
    return r.from.slice(0, r.at) + r.ring[this.face] + r.from.slice(r.at + 1);
  }

  /** The letter the spinning block shows. */
  get letter(): string {
    const r = this.current;
    return r ? r.ring[this.face] : '';
  }

  private resetFace(): void {
    const r = this.current;
    if (r) this.face = r.ring.indexOf(r.from[r.at]);
  }

  /** Turn the block one letter forward (+1) or back (-1). Reaching the asked-for word is right. */
  spin(dir: 1 | -1 = 1): FamilySpin {
    const r = this.current;
    if (this.done || !r) return { word: this.word, out: IGNORED };
    this.face = (this.face + dir + r.ring.length) % r.ring.length;
    const word = this.word;
    if (word !== r.target) return { word, out: IGNORED };
    this.made.push(word);
    this.round++;
    const out = this.right(true, this.round >= this.rounds.length);
    this.resetFace();
    return { word, out };
  }

  /** The block has rested on a word that is not the asked-for one. */
  settle(): FamilySettle {
    const r = this.current;
    const word = this.word;
    if (this.done || !r || word === r.target || word === r.from) return { out: IGNORED, real: true };
    return { out: this.wrong(), real: TREE_WORDS.has(word) };
  }
}
