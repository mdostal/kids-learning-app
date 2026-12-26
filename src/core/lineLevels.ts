/**
 * The lowest level at which a game can say a spoken line (story gdd-00, "room in the first download").
 *
 * The first download has a size limit, so a voice line that no first level can say may come with the
 * later download instead (content/voice-later.json). This file works out which lines those are, from
 * the games' own rules and level tables, never from a hand-kept list.
 *
 * How. Most lines are named one by one in the code (`line('cove.count-tap.intro')`). Nothing here can
 * tell at which level such a line is said, so every one of them counts as a first-level line. The rest
 * belong to a family: one line per word, number or sentence, picked by what the rules deal
 * ("words.cat", "letters.bee.say.ship"). For the families below, this file plays each game that says
 * them, at every level, many times with fixed seeds, and collects the lines its screen can say from
 * what the rules dealt. A family line is "above a first level" only when some game can say it and no
 * game can say it at its first level.
 *
 * It errs on the side of the first download: where a screen might say a line (a word that is only a
 * wrong choice on screen, say), the line counts as said.
 *
 * Used by tools/voice/line-levels.mjs and tests/unit/lineLevels.test.ts. The game does not import it.
 * When a screen starts to say a family line, add it here: tests/unit/lineLevels.test.ts fails until
 * the file that calls the family's helper is listed in FAMILY_CALLERS.
 */

import type { Mode } from './progress';
import type { Rng } from './activities/rules';
import { KINDS } from './skills';
import type { ActivityKind } from './worlds';
import { LetterWheel } from './activities/letters/letter-wheel';
import { SpinBlocks } from './activities/letters/spin-blocks';
import { BigBlocks } from './activities/letters/big-blocks';
import { HolidayWords } from './activities/letters/holiday-words';
import { LetterTiles } from './activities/letters/letter-tiles';
import { BlendIt } from './activities/letters/blend-it';
import { RhymeTime } from './activities/letters/rhyme-time';
import { PictureWord } from './activities/letters/picture-word';
import { FirstSound } from './activities/letters/first-sound';
import { CompoundWords } from './activities/letters/compound-words';
import { LookFindGame } from './activities/letters/look-find';
import { MissingLetter } from './activities/letters/missing-letter';
import { WordFamily } from './activities/letters/word-family';
import { SyllableClap } from './activities/letters/syllable-clap';
import { SightMemory } from './activities/letters/sight-memory';
import { SightPop } from './activities/letters/sight-pop';
import { SpellingBee, beeSentenceLineId } from './activities/letters/spelling-bee';
import { SentenceBuilder, sentenceLineId } from './activities/letters/sentence-builder';
import { SLED_LEVELS, SlideBlend } from './activities/letters/slide-blend';
import { ReadReveal, SENTENCE_PICTURES } from './activities/letters/read-reveal';
import { PathWordsGame, EXTRA_WORDS, stoneWords, TRICKY_WORDS } from './activities/letters/pathWords';
import { openSteps, PATH, type PathStep } from './activities/letters/readingPath';
import { freshRecord, readableWords } from './activities/letters/phonemeLadder';
import { sightLineId } from './activities/letters/sight';
import { PHONICS_WORDS } from './activities/letters/words';
import { LOWER_SETS, PrintLetters, TraceNumbers, UPPER_SETS, type PrintSet } from './activities/writing/tracing';
import { WriteWords } from './activities/writing/words';
import { TenFrame } from './activities/numbers/games';
import { NumberLine } from './activities/numbers/sense';
import { FIREFLY_LEVELS, fireflyNumbers } from './activities/finds/woods';
import { LETTER_LEAF_LEVELS, letterLeafSetup, RHYME_LEVELS, RHYME_WORDS, rhymeSetup, SOUND_HUNT_LEVELS, SOUND_WORDS, soundHuntSetup } from './activities/finds/walks';

/** The families worked out here: every line whose id starts with one of these. */
export const FAMILIES = [
  'words.',
  'letters.bee.say.',
  'letters.sentence.',
  'letters.clap.beats.',
  'writing.word.',
  'writing.digit.',
  'woods.firefly-numbers.after.',
  'woods.firefly-numbers.twos.',
  'cove.ten-frame.ask.',
  'cove.number-line.ask.',
] as const;

/**
 * The files under src/scenes/activities that say a family line, by the helper they call; a key that
 * starts with "group:" is a line group whose ids start with the rest. tests/unit/lineLevels.test.ts
 * reads src/ and fails when a file calls one and is not listed here. Every file here has its games in
 * SAYERS below.
 */
export const FAMILY_CALLERS: Readonly<Record<string, readonly string[]>> = {
  'wordLine(': [
    'letters/BlendItView.ts',
    'letters/CompoundWordsView.ts',
    'letters/FirstSoundView.ts',
    'letters/LetterTilesView.ts',
    'letters/LetterWheelView.ts',
    'letters/LookFindView.ts',
    'letters/MissingLetterView.ts',
    'letters/PictureWordView.ts',
    'letters/RhymeTimeView.ts',
    'letters/SlideSledView.ts',
    'letters/SoundBenchView.ts',
    'letters/SpinBlocksView.ts',
    'letters/SyllableClapView.ts',
    'letters/WordFamilyView.ts',
    'letters/pathWordsView.ts',
    'WalksViews.ts',
    'writing/WriteWordsView.ts',
  ],
  'anyWordLine(': ['letters/ReadRevealView.ts', 'letters/SpellingBeeView.ts'],
  'spelledLines(': ['letters/LetterTilesView.ts', 'letters/LetterWheelView.ts', 'letters/SpellingBeeView.ts', 'letters/SpinBlocksView.ts', 'WalksViews.ts'],
  'sightLine(': ['letters/SightMemoryView.ts', 'letters/SightPopView.ts', 'letters/pathWordsView.ts'],
  'meaningLine(': ['letters/SpinBlocksView.ts'],
  'beatsLine(': ['letters/SyllableClapView.ts'],
  'beeSentenceLineId(': ['letters/SpellingBeeView.ts'],
  'sentenceLineId(': ['letters/SentenceBuilderView.ts'],
  'group:writing.word.': ['writing/PrintLettersView.ts'],
  'digitLine(': [],
  'glyphLines(': ['writing/LetterPartnersView.ts', 'writing/MyNameView.ts', 'writing/PrintLettersView.ts', 'writing/TraceNumbersView.ts'],
  'group:woods.firefly-numbers.': ['WoodsShoreViews.ts'],
  'group:cove.ten-frame.ask.': ['numbers/TenFrameView.ts'],
  'group:cove.number-line.ask.': ['numbers/NumberLineView.ts'],
};

/** How many times each game is played at each level and way of playing. */
export const PLAYS = 300;
const MODES: readonly Mode[] = ['easy', 'hard', 'play'];

/** A small seeded random source (mulberry32), so the same lines come out every run. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every string anywhere inside `value` (arrays, objects, maps and sets, any depth). */
export function stringsIn(value: unknown): string[] {
  const out = new Set<string>();
  const seen = new Set<unknown>();
  const walk = (v: unknown): void => {
    if (typeof v === 'string') return void out.add(v);
    if (v === null || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (v instanceof Map) return void [...v.entries()].forEach(walk);
    if (v instanceof Set || Array.isArray(v)) return void [...v].forEach(walk);
    for (const k of Object.keys(v)) walk((v as Record<string, unknown>)[k]);
  };
  walk(value);
  return [...out];
}

/** A word as a screen may say it: its own line, and its sight-word line (anyWordLine, sightLine in the letters kit). */
const wordIds = (word: string): string[] => [`words.${word}`, sightLineId(word)];
/** Every word in what the rules dealt, whether it is the answer or only a choice on screen. */
const wordsIn = (play: unknown): string[] => stringsIn(play).flatMap(wordIds);

/** One game, as its screen makes its rules, and the family lines the screen can say from them. */
export interface Sayer {
  /** The game (an activity kind), or 'reading-path' for the word stones of the reading path. */
  readonly game: string;
  /** How many levels to play. */
  readonly levels: number;
  /** The family lines one play can say. `level` counts from 0, as the game's screen has it. */
  readonly says: (rng: Rng, level: number, mode: Mode) => string[];
}

const levelsOf = (kind: ActivityKind): number => KINDS[kind].levels;

/** A game whose screen says the words its rules deal. `make` is the screen's own call, with the level counted from 0. */
function wordGame(game: ActivityKind, make: (mode: Mode, rng: Rng, level: number) => unknown, more: (play: never) => string[] = () => []): Sayer {
  return {
    game,
    levels: levelsOf(game),
    says: (rng, level, mode) => {
      const play = make(mode, rng, level);
      return [...wordsIn(play), ...more(play as never)];
    },
  };
}

const PRINT_SETS = [...Object.keys(UPPER_SETS), ...Object.keys(LOWER_SETS)] as PrintSet[];

/** The reading cabin's games do not use levels: they follow the child's own ladder. A new child's ladder is their first level. */
const CABIN_LEVELS = 2;
/** Everything the cabin can say once the ladder is climbed: every decodable word and every word of its sentences. */
const cabinLater = (): string[] => [...PHONICS_WORDS.map((w) => w.word), ...Object.keys(SENTENCE_PICTURES).flatMap((s) => s.split(' '))].flatMap(wordIds);

/** The word stones a new child can open, and all of them. */
const isWordStone = (s: PathStep): boolean => s.stage === 'blend' || s.stage === 'words';
const firstStones = (): PathStep[] => openSteps(freshRecord()).filter(isWordStone);
const allStones = (): PathStep[] => PATH.filter(isWordStone);

export const SAYERS: readonly Sayer[] = [
  // Letter Garden: the word is said when it is asked, tapped, spelled or made.
  wordGame('letter-wheel', (m, r, l) => new LetterWheel(m, r, l + 1)),
  wordGame('spin-blocks', (m, r, l) => new SpinBlocks(m, r, l + 1)),
  wordGame('big-blocks', (m, r, l) => new BigBlocks(m, r, l + 1)),
  // A holiday word is followed by what it means, when it has such a line.
  wordGame(
    'holiday-words',
    (m, r, l) => new HolidayWords(m, r, l + 1),
    (p: HolidayWords) => stringsIn(p).map((w) => `words.meaning.${w}`),
  ),
  wordGame('letter-tiles', (m, r, l) => new LetterTiles(m, r, l + 1)),
  wordGame('blend-it', (m, r, l) => new BlendIt(m, r, l + 1)),
  wordGame('rhyme-time', (m, r, l) => new RhymeTime(m, r, l + 1)),
  wordGame('picture-word', (m, r, l) => new PictureWord(m, r, l + 1)),
  wordGame('first-sound', (m, r, l) => new FirstSound(m, r, l + 1)),
  wordGame('compound-words', (m, r, l) => new CompoundWords(m, r, l + 1)),
  wordGame('look-find', (m, r, l) => new LookFindGame(m, r, l + 1)),
  wordGame('missing-letter', (m, r, l) => new MissingLetter(m, r, l + 1)),
  // A block left on another letter says the word it makes, if it is one: every letter of the ring, in the changed place.
  wordGame(
    'word-family',
    (m, r, l) => new WordFamily(m, r, l + 1),
    (p: WordFamily) => p.rounds.flatMap((round) => round.ring.map((ch) => round.from.slice(0, round.at) + ch + round.from.slice(round.at + 1))).flatMap(wordIds),
  ),
  wordGame(
    'syllable-clap',
    (m, r, l) => new SyllableClap(m, r, l + 1),
    (p: SyllableClap) => p.rounds.map((w) => `letters.clap.beats.${w.word}`),
  ),
  wordGame('sight-memory', (m, r, l) => new SightMemory(m, r, l + 1)),
  wordGame('sight-pop', (m, r, l) => new SightPop(m, r, l + 1)),
  wordGame(
    'spelling-bee',
    (m, r, l) => new SpellingBee(m, r, l + 1),
    (p: SpellingBee) => p.rounds.map((round) => beeSentenceLineId(round.word)),
  ),
  {
    game: 'sentence-builder',
    levels: levelsOf('sentence-builder'),
    says: (rng, level, mode) => new SentenceBuilder(mode, rng, level + 1).rounds.map((round) => sentenceLineId(round.sentence)),
  },
  wordGame('write-words', (m, r, l) => new WriteWords(m, r, l + 1)),

  // The reading cabin: a new child's ladder first, then everything the ladder leads to.
  {
    game: 'sound-bench',
    levels: CABIN_LEVELS,
    says: (_rng, level) => (level === 0 ? readableWords(freshRecord()).flatMap(wordIds) : cabinLater()),
  },
  {
    game: 'slide-sled',
    levels: CABIN_LEVELS,
    // Only the answer is said; the other pictures are never named. The sled's own levels change the pictures, not the words.
    says: (rng, level, mode) => (level === 0 ? SLED_LEVELS.flatMap((_, sled) => new SlideBlend(mode, rng, freshRecord(), sled + 1).rounds.flatMap((round) => wordIds(round.answer))) : cabinLater()),
  },
  {
    game: 'read-reveal',
    levels: CABIN_LEVELS,
    says: (rng, level, mode) => (level === 0 ? wordsIn(new ReadReveal(mode, rng, freshRecord()).pages) : cabinLater()),
  },
  {
    game: 'reading-path',
    levels: CABIN_LEVELS,
    says: (rng, level, mode) => {
      // A first stone played again deals its next words (pathWords.ts planWords), so all of the stone's words count.
      if (level === 0) return [...firstStones().flatMap((step) => [...stoneWords(step), ...(TRICKY_WORDS[step.unit.id] ?? []), ...stringsIn(new PathWordsGame(mode, rng, freshRecord(), step).rounds)]), ...readableWords(freshRecord())].flatMap(wordIds);
      const tables = [...Object.values(TRICKY_WORDS), ...Object.values(EXTRA_WORDS)].flat();
      return [...allStones().flatMap((step) => [...stoneWords(step), ...stringsIn(new PathWordsGame(mode, rng, freshRecord(), step).rounds)]), ...tables].flatMap(wordIds).concat(cabinLater());
    },
  },

  // Whisper Woods and Shell Shore walks. Their finds name a word by its place in a table, not by its letters.
  {
    game: 'letter-leaves',
    levels: LETTER_LEAF_LEVELS.length,
    says: (rng, level) => wordIds(letterLeafSetup(level, rng).word.word),
  },
  {
    game: 'rhyme-basket',
    levels: RHYME_LEVELS.length,
    says: (rng, level) => {
      const setup = rhymeSetup(level, rng);
      return [...setup.basketWords, ...setup.finds.map((f) => RHYME_WORDS[f.look ?? 0].word)].flatMap(wordIds);
    },
  },
  {
    game: 'first-sound-hunt',
    levels: SOUND_HUNT_LEVELS.length,
    says: (rng, level) => soundHuntSetup(level, rng).finds.flatMap((f) => wordIds(SOUND_WORDS[f.look ?? 0].word)),
  },

  // Doodle Path: a traced word is named when it is done; a numeral's strokes are told as it is traced.
  ...PRINT_SETS.map(
    (set): Sayer => ({
      game: set,
      levels: levelsOf(set),
      says: (rng, level, mode) => {
        const word = new PrintLetters(set, mode, rng, level + 1).word;
        return word ? [`writing.word.${word.toLowerCase()}`] : [];
      },
    }),
  ),
  {
    game: 'trace-numbers',
    levels: levelsOf('trace-numbers'),
    says: (rng, level, mode) => new TraceNumbers(mode, rng, level + 1).items.filter((item) => /^\d$/.test(item.label)).map((item) => `writing.digit.${item.label}`),
  },

  // Counting Cove: the question names the number.
  {
    game: 'ten-frame',
    levels: levelsOf('ten-frame'),
    says: (rng, level, mode) => new TenFrame(mode, rng, level + 1).rounds.map((round) => `cove.ten-frame.ask.${round.answer}`),
  },
  {
    game: 'number-line',
    levels: levelsOf('number-line'),
    says: (rng, level, mode) => new NumberLine(mode, rng, level + 1).rounds.flatMap((round) => round.jumps.map((jump) => `cove.number-line.ask.${jump < 0 ? 'back' : 'forward'}.${Math.abs(jump)}`)),
  },
  // Fireflies: the hint names the number before the one wanted ("After 4 comes...").
  {
    game: 'firefly-numbers',
    levels: FIREFLY_LEVELS.length,
    says: (_rng, level) => {
      const l = FIREFLY_LEVELS[level];
      return fireflyNumbers(level)
        .map((want) => want - l.step)
        .filter((prev) => prev >= l.from)
        .map((prev) => `woods.firefly-numbers.${l.step === 2 ? 'twos' : 'after'}.${prev}`);
    },
  },
];

/** Where a line is first said: the game, and its level counted from 1. */
export interface Reach {
  readonly game: string;
  readonly level: number;
}

/** The family lines one game can say at one level (counted from 0), over `plays` plays of each way of playing. */
export function familyLinesAt(sayer: Sayer, level: number, plays: number = PLAYS): Set<string> {
  const ids = new Set<string>();
  for (const mode of MODES) for (let seed = 0; seed < plays; seed++) for (const id of sayer.says(seeded(seed * 7919 + level * 104729 + 1), level, mode)) if (FAMILIES.some((f) => id.startsWith(f))) ids.add(id);
  return ids;
}

/**
 * The lowest level at which any game can say each family line: line id to the game and its level
 * (1 is a first level). Only ids `has` knows are kept. A family line that is not in the answer is one
 * no play dealt: nothing is known about it, so it counts as a first-level line.
 */
export function familyReach(has: (id: string) => boolean, plays: number = PLAYS): Map<string, Reach> {
  const out = new Map<string, Reach>();
  for (const sayer of SAYERS) {
    for (let level = 0; level < sayer.levels; level++) {
      for (const id of familyLinesAt(sayer, level, plays)) {
        if (!has(id)) continue;
        const best = out.get(id);
        if (!best || level + 1 < best.level) out.set(id, { game: sayer.game, level: level + 1 });
      }
    }
  }
  return out;
}

/** How a line's level is known. */
export type LevelSource =
  /** Named in the code outside any game, or only in the content: the opening, the map, a card, a place. Level 0. */
  | 'outside-games'
  /** Named one by one in a game's code: counted as that game's first level. */
  | 'named-in-game'
  /** A family line, from the plays above. */
  | 'played'
  /** A family line no play dealt: counted as a first-level line. */
  | 'not-dealt'
  /** A line of a family this file does not work out (letter names, numbers, colors): counted as a first-level line. */
  | 'family-not-worked-out';

export interface LineLevel {
  readonly id: string;
  /** 0: outside the games. 1: a first level. 2 and up: only above a first level. */
  readonly level: number;
  /** The game that says it lowest, when the plays say so. */
  readonly game: string;
  readonly source: LevelSource;
}

/**
 * Where src/ names lines: one by one (`line('...')`) or as a group by the start of the id
 * (`lineGroup('...')`), in a game's screen (src/scenes/activities) or anywhere else.
 */
export interface NamedIn {
  readonly games: ReadonlySet<string>;
  readonly elsewhere: ReadonlySet<string>;
  readonly groupsInGames: readonly string[];
  readonly groupsElsewhere: readonly string[];
}

/**
 * The level of every line. `named` says where the code names lines (the tool and the test read src/
 * for it). A line the map, a card or a place can say is level 0. A line named one by one in a game
 * counts as a first-level line. A line of one of FAMILIES takes its level from the plays. Any other
 * family line counts as a first-level line, and a line named only in the content is level 0.
 */
export function lineLevels(ids: readonly string[], named: NamedIn, reach?: ReadonlyMap<string, Reach>): LineLevel[] {
  const known = new Set(ids);
  const played = reach ?? familyReach((id) => known.has(id));
  return ids.map((id): LineLevel => {
    if (named.elsewhere.has(id) || named.groupsElsewhere.some((p) => id.startsWith(p))) return { id, level: 0, game: '', source: 'outside-games' };
    if (named.games.has(id)) return { id, level: 1, game: '', source: 'named-in-game' };
    if (FAMILIES.some((f) => id.startsWith(f))) {
      const r = played.get(id);
      return r ? { id, level: r.level, game: r.game, source: 'played' } : { id, level: 1, game: '', source: 'not-dealt' };
    }
    if (named.groupsInGames.some((p) => id.startsWith(p))) return { id, level: 1, game: '', source: 'family-not-worked-out' };
    return { id, level: 0, game: '', source: 'outside-games' };
  });
}
