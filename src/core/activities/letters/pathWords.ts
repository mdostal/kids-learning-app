/**
 * The reading path's word stones (epic reading-path, slice 2, story reading-path-5):
 * Blend and Words. Pure rules, no Phaser.
 *
 * - **Blend:** slide along a word's sounds and hear them run together into the
 *   word; when the word has a picture, then tap it (2 pictures on Easy, 3 on
 *   Hard). A word with no picture yet is slide-and-hear only: reading with
 *   nothing to get wrong.
 * - **Words:** read a whole word (no sound tiles) and tap its picture; tapping
 *   the word says its sounds and then the word (help). And the unit's
 *   **tricky words**, the few common words that don't follow the sounds taught
 *   so far: hear one, find it among 2 or 3 word cards.
 *
 * Every word on a stone is decodable there: each of its sounds was taught on a
 * Sounds stone at or before it (tests/unit/pathWords.test.ts). Tricky words
 * appear only at or after their own Words stone.
 *
 * Stars: ★ the stone finished; ★★ finished with at most one helped answer (a
 * wrong tap or a "say it for me" tap); ★★★ finished like that again in a later
 * sitting. Kept at their best in LadderRecord.path.
 */

import beats from '../../../../content/words/beats.json';
import big from '../../../../content/words/big.json';
import compound from '../../../../content/words/compound.json';
import families from '../../../../content/words/families.json';
import holiday from '../../../../content/words/holiday.json';
import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { soundsOf, type LadderRecord } from './phonemeLadder';
import { PATH, type PathStep } from './readingPath';
import { SlideTrack } from './slide-blend';
import { CVC_WORDS, FOUR_WORDS, PHONICS_WORDS } from './words';

// The words -----------------------------------------------------------------------

/**
 * Tricky words, by the unit whose Words stone teaches them (design proposal P1,
 * after Letters and Sounds: the Phase 2 set at the end of our u5, Phase 3 in u6
 * and u7). "she" waits for u7, where sh is taught. "my" and "her" wait for a
 * later unit (y as /igh/, er).
 */
export const TRICKY_WORDS: Readonly<Record<string, readonly string[]>> = {
  u5: ['the', 'to', 'I', 'no', 'go', 'into'],
  u6: ['he', 'we', 'me', 'be'],
  u7: ['she', 'was', 'you', 'they', 'all', 'are'],
};

/**
 * Pictured words that are not in a unit's word list but are decodable there,
 * using a sound new in that unit (pictures we already have; no new art).
 * Adjacent consonants (drum, milk) wait for u8, the blends unit.
 */
export const EXTRA_WORDS: Readonly<Record<string, readonly string[]>> = {
  u2: ['pig'],
  u3: ['pigpen'],
  u4: ['bug', 'bag', 'duck'],
  u6: ['box'],
  u7: ['fish', 'shell'],
  u8: ['drum', 'truck', 'milk', 'gift', 'plant', 'sled'],
  u9: ['bee', 'hive'],
};

/** How the extra words split into sounds (the units' own words split in phonemeLadder.ts). */
const EXTRA_SPLITS: Readonly<Record<string, readonly string[]>> = {
  duck: ['d', 'u', 'ck'],
  truck: ['t', 'r', 'u', 'ck'],
  fish: ['f', 'i', 'sh'],
  shell: ['sh', 'e', 'll'],
  bee: ['b', 'ee'],
  hive: ['h', 'i_e', 'v'],
};

/** A word's sounds, in order. */
export function wordSounds(word: string): string[] {
  return EXTRA_SPLITS[word] ? [...EXTRA_SPLITS[word]] : soundsOf(word);
}

/** Every word we have a picture for (texture keys from the word lists). */
export const PATH_PICTURES: ReadonlyMap<string, string> = (() => {
  const m = new Map<string, string>();
  const add = (word: string, picture: string | undefined) => {
    if (picture && !m.has(word)) m.set(word, picture);
  };
  for (const w of [...PHONICS_WORDS, ...CVC_WORDS, ...FOUR_WORDS]) add(w.word, w.picture);
  for (const w of [...beats.words, ...big.words, ...holiday.words] as { word: string; picture?: string }[]) add(w.word, w.picture);
  for (const c of compound.words as { word: string; picture: string; first: { word: string; picture: string }; second: { word: string; picture: string } }[]) {
    add(c.word, c.picture);
    add(c.first.word, c.first.picture);
    add(c.second.word, c.second.picture);
  }
  for (const [w, p] of Object.entries(families.pictures as Record<string, string>)) add(w, p);
  return m;
})();

export const pictureOf = (word: string): string | undefined => PATH_PICTURES.get(word);

/** The sounds taught on Sounds stones at or before this stone. */
export function taughtSounds(step: PathStep): Set<string> {
  return new Set(PATH.filter((s) => s.stage === 'sounds' && s.index <= step.index).flatMap((s) => s.sounds));
}

/** Tricky words taught at or before this stone (on Words stones). */
export function taughtTricky(step: PathStep): string[] {
  return PATH.filter((s) => s.stage === 'words' && s.index <= step.index).flatMap((s) => TRICKY_WORDS[s.unit.id] ?? []);
}

/** A word can be read at this stone: every sound in it taught by then ("a" counts from the start, as in Letters and Sounds). */
export function decodableAt(word: string, step: PathStep): boolean {
  if (word === 'a') return true;
  const taught = taughtSounds(step);
  return wordSounds(word).every((id) => taught.has(id));
}

/** Vowel sounds (the rest are consonant sounds). */
const VOWEL_SOUNDS = new Set(['a', 'e', 'i', 'o', 'u', 'a_e', 'i_e', 'o_e', 'u_e', 'ai', 'ee', 'oa', 'oo']);

/** Units before this one read no adjacent consonants at a word's start or end (ant, spin): those are u8's job. */
export const CLUSTERS_FROM = 8;

/** Two consonant sounds side by side at the start or the end of a word (spin, ant; not the middle of pigpen). */
export function hasCluster(word: string): boolean {
  const ss = wordSounds(word);
  const cons = (i: number) => i >= 0 && i < ss.length && !VOWEL_SOUNDS.has(ss[i]);
  return (cons(0) && cons(1)) || (cons(ss.length - 1) && cons(ss.length - 2));
}

/** The words a Blend or Words stone is about: its unit's words and the unit's extra pictured words, decodable there. */
export function stoneWords(step: PathStep): string[] {
  return [...new Set([...step.unit.words, ...(EXTRA_WORDS[step.unit.id] ?? [])])].filter(
    (w) => decodableAt(w, step) && (step.unit.unit >= CLUSTERS_FROM || !hasCluster(w)),
  );
}

/** Pictured words from earlier units, decodable here: review when a unit has too few pictures. */
function reviewPictured(step: PathStep): string[] {
  const mine = new Set(stoneWords(step));
  return PATH.filter((s) => s.stage === 'blend' && s.index < step.index)
    .flatMap((s) => stoneWords(s))
    .filter((w) => !mine.has(w) && pictureOf(w) && decodableAt(w, step));
}

// The rounds ------------------------------------------------------------------------

export interface BlendWordRound {
  kind: 'blend';
  word: string;
  sounds: string[];
  /** Picture words to choose from (the answer is `word`); empty for a slide-and-hear word. */
  choices: string[];
}

export interface ReadWordRound {
  kind: 'read';
  word: string;
  sounds: string[];
  choices: string[];
}

export interface TrickyRound {
  kind: 'tricky';
  word: string;
  /** Written words to choose from. */
  choices: string[];
}

export type WordRound = BlendWordRound | ReadWordRound | TrickyRound;

/** Rounds per stone. */
export const WORD_SITTING = { blend: 4, read: 4, trickyMax: 3, total: 5 } as const;

const choiceCount = (mode: Mode): number => (mode === 'hard' ? 3 : 2);

/** Other pictures for a round: decodable here, a different picture, and on Easy a different first letter. */
function pictureChoices(rng: Rng, step: PathStep, word: string, mode: Mode): string[] {
  const pool = [...new Set([...stoneWords(step), ...reviewPictured(step)])].filter(
    (w) => w !== word && pictureOf(w) && pictureOf(w) !== pictureOf(word) && (mode === 'hard' || w[0] !== word[0]),
  );
  return shuffle(rng, [word, ...shuffle(rng, pool).slice(0, choiceCount(mode) - 1)]);
}

/** A Blend stone: mostly pictured words, one slide-and-hear word when the unit has some, review pictures when it has too few. */
export function planBlend(rng: Rng, step: PathStep, mode: Mode): BlendWordRound[] {
  const words = stoneWords(step);
  const pictured = shuffle(rng, words.filter((w) => pictureOf(w)));
  const plain = shuffle(rng, words.filter((w) => !pictureOf(w)));
  const n = WORD_SITTING.blend;
  const nPlain = plain.length === 0 ? 0 : pictured.length >= n - 1 ? 1 : Math.min(plain.length, n - Math.max(2, pictured.length));
  const chosen = [...pictured.slice(0, n - nPlain)];
  for (const w of shuffle(rng, reviewPictured(step))) if (chosen.length < n - nPlain) chosen.push(w);
  const out = [...chosen, ...plain.slice(0, n - chosen.length)];
  return shuffle(rng, out).map((word) => ({
    kind: 'blend',
    word,
    sounds: wordSounds(word),
    choices: pictureOf(word) ? pictureChoices(rng, step, word, mode) : [],
  }));
}

/**
 * A Words stone: up to 3 of the unit's new tricky words (the next few each
 * time the stone is played, so every one comes round: `plays` is how many
 * times it was played before), one earlier tricky word for review, and
 * read-the-word-and-tap-its-picture rounds (at least 2) to fill.
 */
export function planWords(rng: Rng, step: PathStep, mode: Mode, plays: number): WordRound[] {
  const fresh = TRICKY_WORDS[step.unit.id] ?? [];
  const earlier = taughtTricky(step).filter((w) => !fresh.includes(w));
  const from = fresh.length > 0 ? (Math.max(0, plays) * WORD_SITTING.trickyMax) % fresh.length : 0;
  const newOnes = [...fresh.slice(from), ...fresh.slice(0, from)].slice(0, WORD_SITTING.trickyMax);
  const tricky = [...newOnes, ...shuffle(rng, earlier).slice(0, 1)];
  const readN = Math.max(2, (tricky.length > 0 ? WORD_SITTING.total : WORD_SITTING.read) - tricky.length);
  const pictured = shuffle(rng, stoneWords(step).filter((w) => pictureOf(w)));
  const readWords = [...pictured, ...shuffle(rng, reviewPictured(step))].slice(0, readN);
  const cards = (w: string): string[] => {
    const pool = shuffle(rng, [...new Set([...taughtTricky(step), ...stoneWords(step)])].filter((x) => x.toLowerCase() !== w.toLowerCase()));
    return shuffle(rng, [w, ...pool.slice(0, choiceCount(mode) - 1)]);
  };
  const rounds: WordRound[] = [
    ...readWords.map((word): ReadWordRound => ({ kind: 'read', word, sounds: wordSounds(word), choices: pictureChoices(rng, step, word, mode) })),
    ...tricky.map((word): TrickyRound => ({ kind: 'tricky', word, choices: cards(word) })),
  ];
  // Open on a read round (a word the child can sound out), then mix.
  const [first, ...rest] = rounds;
  return [first, ...shuffle(rng, rest)].filter(Boolean);
}

// Stars --------------------------------------------------------------------------------

/** Helped answers a stone may have and still earn two (or three) stars. */
export const CLEAN_HELPS = 1;

/**
 * A word stone was finished with `helped` helped answers in sitting
 * rec.sittings: work out its stars and keep the best. A clean finish (at most
 * one help) is two stars; a clean finish in a later sitting than an earlier
 * clean one is three. Returns the stone's stars now.
 */
export function awardWordStars(rec: LadderRecord, step: PathStep, helped: number): number {
  const clean = helped <= CLEAN_HELPS;
  let stars = clean ? 2 : 1;
  if (clean) {
    const before = rec.pathClean?.[step.id];
    if (before !== undefined && before !== rec.sittings) stars = 3;
    rec.pathClean = { ...(rec.pathClean ?? {}), [step.id]: before ?? rec.sittings };
  }
  const best = Math.max(rec.path?.[step.id] ?? 0, stars);
  rec.path = { ...(rec.path ?? {}), [step.id]: best };
  return best;
}

// A sitting --------------------------------------------------------------------------

/** One Blend or Words stone, played: rounds, answers, the helped count and the stars at the end. */
export class PathWordsGame extends Activity {
  readonly rounds: WordRound[];
  private index = 0;
  track: SlideTrack;
  /** Wrong taps and "say it for me" taps (one per round), for the stars. */
  helped = 0;
  private helpedThisRound = false;
  /** The stone's stars once it is done. */
  stars = 0;

  constructor(
    mode: Mode,
    rng: Rng,
    readonly rec: LadderRecord,
    readonly step: PathStep,
  ) {
    super(mode);
    if (step.stage !== 'blend' && step.stage !== 'words') throw new Error(`Not a word stone: ${step.id}`);
    // A new sitting, counted when the stone is tapped (like the Sound Bench), and one more play of this stone.
    rec.sittings++;
    const plays = rec.pathPlays?.[step.id] ?? 0;
    rec.pathPlays = { ...(rec.pathPlays ?? {}), [step.id]: plays + 1 };
    this.rounds = step.stage === 'blend' ? planBlend(rng, step, mode) : planWords(rng, step, mode, plays);
    this.track = new SlideTrack(this.trackTiles());
  }

  get current(): WordRound | undefined {
    return this.rounds[this.index];
  }

  get count(): number {
    return this.rounds.length;
  }

  private trackTiles(): string[] {
    const r = this.current;
    return r && r.kind === 'blend' ? r.sounds : [];
  }

  /** The finger is over blend tile `i`: the sounds to say now. */
  slide(i: number): string[] {
    return this.current?.kind === 'blend' ? this.track.reach(i) : [];
  }

  /** "Say it for me" on a read round: the word's sounds, then the word. Counts as one help per round. */
  help(): string[] {
    const r = this.current;
    if (!r || r.kind !== 'read') return [];
    if (!this.helpedThisRound) {
      this.helpedThisRound = true;
      this.helped++;
    }
    return r.sounds;
  }

  /** A slide-and-hear word was read to the end: the round is done. */
  slideDone(): Outcome {
    const r = this.current;
    if (this.done || !r || r.kind !== 'blend' || r.choices.length > 0 || !this.track.complete) return IGNORED;
    return this.next();
  }

  answer(choice: string): Outcome {
    const r = this.current;
    if (this.done || !r || !r.choices.includes(choice)) return IGNORED;
    if (r.kind === 'blend' && !this.track.complete) return IGNORED;
    if (choice !== r.word) {
      this.helped++;
      return this.wrong();
    }
    return this.next();
  }

  private next(): Outcome {
    this.index++;
    this.helpedThisRound = false;
    this.track = new SlideTrack(this.trackTiles());
    const done = this.index >= this.rounds.length;
    if (done) this.stars = awardWordStars(this.rec, this.step, this.helped);
    return this.right(true, done);
  }
}
