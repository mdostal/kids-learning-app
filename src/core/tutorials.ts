/**
 * First-time animated tutorial & "?" replay registry for every game.
 *
 * Pure data + helpers (no Phaser, no DOM) so unit tests can guarantee 100%
 * coverage across every ActivityKind in GAME_LIST.
 *
 * Every tutorial shows a 3-step live visual walkthrough with concrete sample
 * pieces and ends with earning a star.
 */

import { GAME_LIST, gameCard } from './gameList';
import { Palette } from './palette';
import type { ActivityKind } from './worlds';

/** Visual animation archetypes rendered by TutorialOverlay. */
export type DemoKind =
  | 'drag-match'
  | 'spell-blocks'
  | 'tap-choice'
  | 'count-tap'
  | 'trace-stroke'
  | 'sort-bins'
  | 'pattern-next'
  | 'build-place'
  | 'paint-tap'
  | 'memory-flip'
  | 'music-tap'
  | 'calm-breathe'
  | 'hunt-find'
  | 'picture-pair'
  | 'holiday';

type HolidayBoard = 'menorah' | 'kinara' | 'dreidel' | 'latkes';

export interface TutorialStep {
  /** Short badge pill label (e.g. "Step 1", "Step 2", "Star!"). */
  badge: string;
  /** Friendly, readable caption shown under the animated sample stage. */
  caption: string;
}

/** Concrete props for a drag-match demo (e.g. "cat" -> cat picture, "dog" -> dog picture). */
export interface MatchPair {
  /** Label on the movable card (e.g. "cat", "A", "3", "sun"). */
  card: string;
  /** Optional texture key for the target slot (e.g. "word-cat"), or a text label if omitted. */
  targetArt?: string;
  /** Fallback text on the target slot when targetArt is omitted (e.g. "a", "flower"). */
  targetLabel?: string;
}

/** Concrete props for a tap-choice demo (listen/prompt -> tap matching card). */
export interface ChoiceSample {
  /** Prompt shown at top (e.g. "🔊 /m/", "🍎 apple", "🔊 cat", "8 vs 3"). */
  prompt: string;
  /** Optional texture key beside the prompt (e.g. "word-cat", "apple"). */
  promptArt?: string;
  /** 3 choice tiles shown below; answerIndex is the one the animated hand taps. */
  choices: readonly [string, string, string];
  answerIndex: 0 | 1 | 2;
  /** Second example tapped on step 2 (optional; defaults to next tile). */
  secondPrompt?: string;
  secondPromptArt?: string;
  secondAnswerIndex?: 0 | 1 | 2;
}

/** Concrete props for a spell-blocks demo (tiles/wheels spelling a sample word or sequence). */
export interface SpellSample {
  /** Picture texture key beside the word tray (e.g. "word-cat"), if any. */
  pictureArt?: string;
  /** Letters or word tokens placed into slots (3 tokens, e.g. ["c", "a", "t"] or ["A", "B", "C"]). */
  tokens: readonly [string, string, string];
  /** Style hint: drag tiles into tray, or spin letter blocks/wheels. */
  style: 'tiles' | 'spin' | 'cards';
}

/** Concrete props for a count-tap demo. */
export interface CountSample {
  /** Texture key for the counted objects (e.g. "crab", "shell", "frog", "ornament"). */
  itemArt?: string;
  /** Number of items to count (3 keeps the demo crisp and quick). */
  count: number;
  /** Optional answer choices shown below. */
  choices: readonly [string, string, string];
  answerIndex: 0 | 1 | 2;
}

/** Concrete props for a trace-stroke demo. */
export interface TraceSample {
  /** Glyph or path shape drawn as the dotted guide ("A", "c", "3", "wave", "circle", "maze"). */
  glyph: string;
  cursive?: boolean;
}

/** Concrete props for a sort-bins demo. */
export interface SortSample {
  bins: readonly [string, string];
  items: readonly [{ label: string; art?: string; bin: 0 | 1 }, { label: string; art?: string; bin: 0 | 1 }];
}

/** Concrete props for a pattern-next demo. */
export interface PatternSample {
  /** 4 items already in the row, plus the missing 5th answer and a distractor. */
  row: readonly [string, string, string, string];
  answer: string;
  other: string;
}

/** Concrete props for a build-place demo. */
export interface BuildSample {
  baseArt?: string;
  baseLabel: string;
  pieces: readonly [string, string];
}

/** Concrete props for a hunt-find demo. */
export interface HuntSample {
  targetArt?: string;
  targetLabel: string;
}

/** Concrete props for a memory-flip demo. */
export interface MemorySample {
  pairs: readonly [string, string];
}

export interface TutorialSample {
  notes?: readonly [number, number];
  breath?: readonly [string, string];
  paints?: readonly [number, number];
  board?: HolidayBoard;
  pictures?: readonly [string, string];
  match?: readonly [MatchPair, MatchPair, MatchPair];
  choice?: ChoiceSample;
  spell?: SpellSample;
  count?: CountSample;
  trace?: TraceSample;
  sort?: SortSample;
  pattern?: PatternSample;
  build?: BuildSample;
  hunt?: HuntSample;
  memory?: MemorySample;
}

export interface TutorialSpec {
  kind: ActivityKind;
  title: string;
  summary: string;
  demo: DemoKind;
  sample: TutorialSample;
  steps: readonly [TutorialStep, TutorialStep, TutorialStep];
}

type CustomSpec = Omit<TutorialSpec, 'kind' | 'title' | 'summary'>;

function steps(first: string, second: string, finish = 'Finish the round to earn a star!'): TutorialSpec['steps'] {
  return [{ badge: 'Step 1', caption: first }, { badge: 'Step 2', caption: second }, { badge: 'Star!', caption: finish }];
}

function holiday(board: HolidayBoard, first: string, second: string, finish: string): CustomSpec {
  return { demo: 'holiday', sample: { board }, steps: steps(first, second, finish) };
}

function pair(from: string, to: string, first: string, second: string): CustomSpec {
  return { demo: 'picture-pair', sample: { pictures: [from, to] }, steps: steps(first, second) };
}

function choice(prompt: string, choices: ChoiceSample['choices'], answerIndex: 0 | 1 | 2, secondPrompt: string, secondAnswerIndex: 0 | 1 | 2, first: string, second: string): CustomSpec {
  return { demo: 'tap-choice', sample: { choice: { prompt, choices, answerIndex, secondPrompt, secondAnswerIndex } }, steps: steps(first, second) };
}

function trace(glyph: string, second: string, cursive = false): CustomSpec {
  return { demo: 'trace-stroke', sample: { trace: { glyph, cursive } }, steps: steps('Start at the green dot and follow the line.', second, 'Finish writing to earn a star!') };
}

function hunt(targetArt: string, first: string): CustomSpec {
  return { demo: 'hunt-find', sample: { hunt: { targetArt, targetLabel: first } }, steps: steps(first, 'Look around for the next one.', 'Find them all to earn a star!') };
}

// No family fallback. A new activity must choose its own example.
export const TUTORIALS: Record<ActivityKind, CustomSpec> = {
  // ---- READING & MATCHING ----
  'picture-word': {
    demo: 'drag-match',
    sample: {
      match: [
        { card: 'cat', targetArt: 'word-cat' },
        { card: 'dog', targetArt: 'word-dog' },
        { card: 'sun', targetArt: 'word-sun' },
      ],
    },
    steps: [
      { badge: 'Step 1', caption: 'This word says "cat" — match it to the cat!' },
      { badge: 'Step 2', caption: 'This word says "dog" — do the same!' },
      { badge: 'Star!', caption: 'Match all 3 words and pictures to earn a star!' },
    ],
  },
  'letter-pairs': {
    demo: 'drag-match',
    sample: {
      match: [
        { card: 'A', targetLabel: 'a' },
        { card: 'B', targetLabel: 'b' },
        { card: 'C', targetLabel: 'c' },
      ],
    },
    steps: [
      { badge: 'Step 1', caption: 'Big "A" goes with little "a" — bring them together!' },
      { badge: 'Step 2', caption: 'Big "B" goes with little "b" — do the same!' },
      { badge: 'Star!', caption: 'Match every big and little letter to earn a star!' },
    ],
  },
  'compound-words': {
    demo: 'drag-match',
    sample: {
      match: [
        { card: 'sun', targetLabel: '+ flower' },
        { card: 'cat', targetLabel: '+ fish' },
        { card: 'dog', targetLabel: '+ house' },
      ],
    },
    steps: [
      { badge: 'Step 1', caption: 'Join "sun" and "flower" to make "sunflower"!' },
      { badge: 'Step 2', caption: 'Join "cat" and "fish" to make "catfish"!' },
      { badge: 'Star!', caption: 'Put all the word puzzles together to earn a star!' },
    ],
  },
  'match-amount': {
    demo: 'drag-match',
    sample: {
      match: [
        { card: '1', targetArt: 'shell' },
        { card: '2', targetLabel: '🐚🐚' },
        { card: '3', targetLabel: '🐚🐚🐚' },
      ],
    },
    steps: [
      { badge: 'Step 1', caption: 'Count the shells, then match 1 to one shell!' },
      { badge: 'Step 2', caption: 'Match 2 to the group of two shells!' },
      { badge: 'Star!', caption: 'Match every number to its shells to earn a star!' },
    ],
  },
  jigsaw: {
    demo: 'drag-match',
    sample: {
      match: [
        { card: '🧩 1', targetLabel: 'Top' },
        { card: '🧩 2', targetLabel: 'Middle' },
        { card: '🧩 3', targetLabel: 'Corner' },
      ],
    },
    steps: [
      { badge: 'Step 1', caption: 'Pick up a puzzle piece and slide it into its spot!' },
      { badge: 'Step 2', caption: 'Drop the next piece right where it fits!' },
      { badge: 'Star!', caption: 'Finish the whole picture to earn a star!' },
    ],
  },
  decorate: {
    demo: 'drag-match',
    sample: {
      match: [
        { card: 'Red', targetArt: 'ornament' },
        { card: 'Gold', targetArt: 'star' },
        { card: 'Blue', targetArt: 'ornament' },
      ],
    },
    steps: [
      { badge: 'Step 1', caption: 'Find the matching ornament and hang it on the tree!' },
      { badge: 'Step 2', caption: 'Match the next shining ornament the same way!' },
      { badge: 'Star!', caption: 'Hang every matching ornament to earn a star!' },
    ],
  },
  presents: {
    demo: 'drag-match',
    sample: {
      match: [
        { card: 'Striped', targetArt: 'present' },
        { card: 'Starry', targetArt: 'present' },
        { card: 'Bow', targetArt: 'present' },
      ],
    },
    steps: [
      { badge: 'Step 1', caption: 'Look closely and match two presents that look the same!' },
      { badge: 'Step 2', caption: 'Find the next matching present and wrap it up!' },
      { badge: 'Star!', caption: 'Match all the presents to earn a star!' },
    ],
  },

  // ---- SPELLING, LETTER BLOCKS & WORD BUILDING ----
  'letter-tiles': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-cat', tokens: ['c', 'a', 't'], style: 'tiles' } },
    steps: [
      { badge: 'Step 1', caption: 'Look at the cat — drag "c" into the first tile spot!' },
      { badge: 'Step 2', caption: 'Now drag "a" and "t" to spell "cat"!' },
      { badge: 'Star!', caption: 'Spell the words in the tray to earn a star!' },
    ],
  },
  'spin-blocks': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-cat', tokens: ['c', 'a', 't'], style: 'spin' } },
    steps: [
      { badge: 'Step 1', caption: 'Tap the first letter block to spin it to "c"!' },
      { badge: 'Step 2', caption: 'Spin the next blocks to "a" and "t" to spell "cat"!' },
      { badge: 'Star!', caption: 'Spell each word with the blocks to earn a star!' },
    ],
  },
  'holiday-words': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'star', tokens: ['s', 'u', 'n'], style: 'spin' } },
    steps: [
      { badge: 'Step 1', caption: 'Listen to the holiday word, then spin the first block!' },
      { badge: 'Step 2', caption: 'Spin each wooden block until the whole word matches!' },
      { badge: 'Star!', caption: 'Spell the holiday words to earn a star!' },
    ],
  },
  'big-blocks': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-fish', tokens: ['f', 'i', 'sh'], style: 'spin' } },
    steps: [
      { badge: 'Step 1', caption: 'Spin the first blocks to match the beginning sounds!' },
      { badge: 'Step 2', caption: 'Spin the digraph block ("sh") to finish "fish"!' },
      { badge: 'Star!', caption: 'Spell the bigger words to earn a star!' },
    ],
  },
  'letter-wheel': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-dog', tokens: ['d', 'o', 'g'], style: 'spin' } },
    steps: [
      { badge: 'Step 1', caption: 'Turn the first letter wheel until you see "d"!' },
      { badge: 'Step 2', caption: 'Turn the other wheels to "o" and "g" for "dog"!' },
      { badge: 'Star!', caption: 'Spell each word on the wheels to earn a star!' },
    ],
  },
  'spelling-bee': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-hat', tokens: ['h', 'a', 't'], style: 'tiles' } },
    steps: [
      { badge: 'Step 1', caption: 'Listen to the word ("hat") and tap "h" first!' },
      { badge: 'Step 2', caption: 'Tap "a" and then "t" to spell the whole word!' },
      { badge: 'Star!', caption: 'Spell every word cleanly to earn a star!' },
    ],
  },
  'word-family': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-hat', tokens: ['h', 'a', 't'], style: 'tiles' } },
    steps: [
      { badge: 'Step 1', caption: 'Keep "-at" and swap the first letter to make "hat"!' },
      { badge: 'Step 2', caption: 'Try the next starting letter to build a new rhyming word!' },
      { badge: 'Star!', caption: 'Build the whole word family to earn a star!' },
    ],
  },
  'missing-letter': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'c _ t',
      promptArt: 'word-cat',
      choices: ['a', 'o', 'u'],
      answerIndex: 0,
      secondPrompt: 'd _ g',
      secondPromptArt: 'word-dog',
      secondAnswerIndex: 1,
    } },
    steps: [
      { badge: 'Step 1', caption: 'Look at "c _ t" — tap "a" to complete "cat"!' },
      { badge: 'Step 2', caption: 'Look at "d _ g" — tap "o" to complete "dog"!' },
      { badge: 'Star!', caption: 'Fill every missing letter to earn a star!' },
    ],
  },
  'abc-train': {
    demo: 'spell-blocks',
    sample: { spell: { tokens: ['A', 'B', 'C'], style: 'cards' } },
    steps: [
      { badge: 'Step 1', caption: 'Start with "A" and place it on the first train car!' },
      { badge: 'Step 2', caption: 'Add "B" and "C" in ABC order down the train!' },
      { badge: 'Star!', caption: 'Fill the whole ABC train to earn a star!' },
    ],
  },
  'sentence-builder': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-cat', tokens: ['The', 'cat', 'sat.'], style: 'cards' } },
    steps: [
      { badge: 'Step 1', caption: 'Tap "The" first to start your sentence!' },
      { badge: 'Step 2', caption: 'Add "cat" and "sat." in order so it makes sense!' },
      { badge: 'Star!', caption: 'Build each sentence in order to earn a star!' },
    ],
  },
  'order-numbers': {
    demo: 'spell-blocks',
    sample: { spell: { tokens: ['2', '5', '8'], style: 'cards' } },
    steps: [
      { badge: 'Step 1', caption: 'Find the smallest number ("2") and put it first!' },
      { badge: 'Step 2', caption: 'Place "5" and then "8" from smallest to biggest!' },
      { badge: 'Star!', caption: 'Put all the numbers in order to earn a star!' },
    ],
  },

  // ---- PHONICS & LETTER RECOGNITION ----
  'letter-sounds': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'Sound: "mmm"',
      choices: ['m', 's', 't'],
      answerIndex: 0,
      secondPrompt: 'Sound: "sss"',
      secondAnswerIndex: 1,
    } },
    steps: [
      { badge: 'Step 1', caption: 'Listen to the sound "mmm" — tap the letter "m"!' },
      { badge: 'Step 2', caption: 'Listen to "sss" — tap the letter "s"!' },
      { badge: 'Star!', caption: 'Match every letter sound to earn a star!' },
    ],
  },
  'first-sound': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'apple starts with...',
      promptArt: 'apple',
      choices: ['a', 'm', 'b'],
      answerIndex: 0,
      secondPrompt: 'cat starts with...',
      secondPromptArt: 'word-cat',
      secondAnswerIndex: 2,
    } },
    steps: [
      { badge: 'Step 1', caption: 'Say "apple" — it starts with /a/, so tap "a"!' },
      { badge: 'Step 2', caption: 'Listen to the next picture and tap its first sound!' },
      { badge: 'Star!', caption: 'Find every picture’s first sound to earn a star!' },
    ],
  },
  'blend-it': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'c · a · t  → ?',
      choices: ['cat', 'dog', 'sun'],
      answerIndex: 0,
      secondPrompt: 's · u · n  → ?',
      secondAnswerIndex: 2,
    } },
    steps: [
      { badge: 'Step 1', caption: 'Blend the sounds "c - a - t" together — tap "cat"!' },
      { badge: 'Step 2', caption: 'Blend "s - u - n" together — tap "sun"!' },
      { badge: 'Star!', caption: 'Blend every word you hear to earn a star!' },
    ],
  },
  'find-letter': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'Find letter "A"',
      choices: ['A', 'M', 'S'],
      answerIndex: 0,
      secondPrompt: 'Find letter "M"',
      secondAnswerIndex: 1,
    } },
    steps: [
      { badge: 'Step 1', caption: 'Listen for the letter name ("A"), then tap "A"!' },
      { badge: 'Step 2', caption: 'Hear the next letter ("M") and tap it right away!' },
      { badge: 'Star!', caption: 'Find all the letters to earn a star!' },
    ],
  },
  'letter-dice': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'Tap die "B"',
      choices: ['B', 'D', 'P'],
      answerIndex: 0,
      secondPrompt: 'Tap die "P"',
      secondAnswerIndex: 2,
    } },
    steps: [
      { badge: 'Step 1', caption: 'Listen for the letter, then tap the big die with "B"!' },
      { badge: 'Step 2', caption: 'Listen again and tap the die with "P"!' },
      { badge: 'Star!', caption: 'Spot every letter die to earn a star!' },
    ],
  },
  'rhyme-time': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'Rhymes with "cat"',
      promptArt: 'word-cat',
      choices: ['hat', 'dog', 'sun'],
      answerIndex: 0,
      secondPrompt: 'Rhymes with "dog"',
      secondPromptArt: 'word-dog',
      secondAnswerIndex: 1,
    } },
    steps: [
      { badge: 'Step 1', caption: '"Cat" and "hat" sound alike at the end — tap "hat"!' },
      { badge: 'Step 2', caption: 'Listen to the next word and tap the picture that rhymes!' },
      { badge: 'Star!', caption: 'Find every rhyming pair to earn a star!' },
    ],
  },
  'sight-pop': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'Pop "the"',
      choices: ['the', 'and', 'you'],
      answerIndex: 0,
      secondPrompt: 'Pop "and"',
      secondAnswerIndex: 1,
    } },
    steps: [
      { badge: 'Step 1', caption: 'Listen for the sight word "the" and pop its bubble!' },
      { badge: 'Step 2', caption: 'Next, spot "and" floating by and pop it too!' },
      { badge: 'Star!', caption: 'Pop all the right word bubbles to earn a star!' },
    ],
  },
  'sight-memory': {
    demo: 'memory-flip',
    sample: { memory: { pairs: ['the', 'and'] } },
    steps: [
      { badge: 'Step 1', caption: 'Tap two cards to flip them over and read the words!' },
      { badge: 'Step 2', caption: 'When both cards say "the", that’s a match!' },
      { badge: 'Star!', caption: 'Match every pair of word cards to earn a star!' },
    ],
  },
  'syllable-clap': {
    demo: 'count-tap',
    sample: { count: { itemArt: 'apple', count: 2, choices: ['1', '2', '3'], answerIndex: 1 } },
    steps: [
      { badge: 'Step 1', caption: 'Say "ap-ple" slowly — clap once for each beat!' },
      { badge: 'Step 2', caption: 'Two claps for "ap-ple" — tap 2!' },
      { badge: 'Star!', caption: 'Clap the beats for each word to earn a star!' },
    ],
  },

  // ---- COUNTING, NUMBERS & MATH ----
  'count-tap': {
    demo: 'count-tap',
    sample: { count: { itemArt: 'crab', count: 3, choices: ['2', '3', '4'], answerIndex: 1 } },
    steps: [
      { badge: 'Step 1', caption: 'Tap each crab one by one as you count: 1, 2, 3!' },
      { badge: 'Step 2', caption: 'There are 3 crabs — tap the number 3!' },
      { badge: 'Star!', caption: 'Count every group to earn a star!' },
    ],
  },
  count: {
    demo: 'count-tap',
    sample: { count: { itemArt: 'ornament', count: 3, choices: ['2', '3', '5'], answerIndex: 1 } },
    steps: [
      { badge: 'Step 1', caption: 'Count the ornaments on the tree: 1, 2, 3!' },
      { badge: 'Step 2', caption: 'Tap the number card "3" that matches!' },
      { badge: 'Star!', caption: 'Count every round right to earn a star!' },
    ],
  },
  harvest: {
    demo: 'count-tap',
    sample: { count: { itemArt: 'corn', count: 3, choices: ['2', '3', '4'], answerIndex: 1 } },
    steps: [
      { badge: 'Step 1', caption: 'Count the harvest crops on the mat: 1, 2, 3!' },
      { badge: 'Step 2', caption: 'Tap the matching number card ("3")!' },
      { badge: 'Star!', caption: 'Count each harvest mat to earn a star!' },
    ],
  },
  'tide-pool-count': {
    demo: 'count-tap',
    sample: { count: { itemArt: 'shell', count: 3, choices: ['2', '3', '4'], answerIndex: 1 } },
    steps: [
      { badge: 'Step 1', caption: 'Tap every sea friend hiding in the tide pool: 1, 2, 3!' },
      { badge: 'Step 2', caption: 'Tap the number showing how many you found!' },
      { badge: 'Star!', caption: 'Find and count them all to earn a star!' },
    ],
  },
  'hop-in': {
    demo: 'count-tap',
    sample: { count: { itemArt: 'frog', count: 3, choices: ['2', '3', '4'], answerIndex: 1 } },
    steps: [
      { badge: 'Step 1', caption: 'Watch more frogs hop onto the log and count them all!' },
      { badge: 'Step 2', caption: '2 frogs plus 1 more makes 3 — tap "3"!' },
      { badge: 'Star!', caption: 'Solve every frog addition to earn a star!' },
    ],
  },
  'fly-away': {
    demo: 'count-tap',
    sample: { count: { itemArt: 'star', count: 2, choices: ['1', '2', '3'], answerIndex: 1 } },
    steps: [
      { badge: 'Step 1', caption: 'Watch some fly away, then count how many are left!' },
      { badge: 'Step 2', caption: 'Tap the number that shows how many stay!' },
      { badge: 'Star!', caption: 'Count what is left each round to earn a star!' },
    ],
  },
  'hungry-fish': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'Feed the bigger number!',
      choices: ['3', '8', '5'],
      answerIndex: 1,
      secondPrompt: 'Which is bigger?',
      secondAnswerIndex: 2,
    } },
    steps: [
      { badge: 'Step 1', caption: 'Compare the numbers — 8 is bigger than 3!' },
      { badge: 'Step 2', caption: 'Tap the bigger number to feed the hungry fish!' },
      { badge: 'Star!', caption: 'Feed the fish the bigger number to earn a star!' },
    ],
  },

  // ---- SHAPES, SORTING & PATTERNS ----
  'shape-sort': {
    demo: 'sort-bins',
    sample: { sort: {
      bins: ['● Round', '■ Square'],
      items: [
        { label: '●', bin: 0 },
        { label: '■', bin: 1 },
      ],
    } },
    steps: [
      { badge: 'Step 1', caption: 'Pick up the round block and drop it in the round hole!' },
      { badge: 'Step 2', caption: 'Drop the square block into the square hole!' },
      { badge: 'Star!', caption: 'Sort every shape block to earn a star!' },
    ],
  },
  'shell-sort': {
    demo: 'sort-bins',
    sample: { sort: {
      bins: ['Small', 'Big'],
      items: [
        { label: 'Small', art: 'shell', bin: 0 },
        { label: 'Big', art: 'shell', bin: 1 },
      ],
    } },
    steps: [
      { badge: 'Step 1', caption: 'Drop the little shell into the Small bucket!' },
      { badge: 'Step 2', caption: 'Drop the big shell into the Big bucket!' },
      { badge: 'Star!', caption: 'Sort all the shells by size to earn a star!' },
    ],
  },
  'leaf-sort': {
    demo: 'sort-bins',
    sample: { sort: {
      bins: ['Gold', 'Green'],
      items: [
        { label: 'Gold', bin: 0 },
        { label: 'Green', bin: 1 },
      ],
    } },
    steps: [
      { badge: 'Step 1', caption: 'Pick up a leaf and drop it in its matching basket!' },
      { badge: 'Step 2', caption: 'Match the next leaf to its basket too!' },
      { badge: 'Star!', caption: 'Sort every leaf into its basket to earn a star!' },
    ],
  },
  'rhyme-basket': {
    demo: 'sort-bins',
    sample: { sort: {
      bins: ['Rhymes!', 'Other'],
      items: [
        { label: 'hat', art: 'word-hat', bin: 0 },
        { label: 'cat', art: 'word-cat', bin: 0 },
      ],
    } },
    steps: [
      { badge: 'Step 1', caption: 'Find a picture that rhymes and drop it in the basket!' },
      { badge: 'Step 2', caption: 'Keep gathering every rhyming thing into the basket!' },
      { badge: 'Star!', caption: 'Fill the rhyme basket to earn a star!' },
    ],
  },
  'first-sound-hunt': {
    demo: 'sort-bins',
    sample: { sort: {
      bins: ['Starts /a/', 'Other'],
      items: [
        { label: 'apple', art: 'apple', bin: 0 },
        { label: 'cat', art: 'word-cat', bin: 1 },
      ],
    } },
    steps: [
      { badge: 'Step 1', caption: 'Listen for the starting sound, then pick things that match!' },
      { badge: 'Step 2', caption: 'Put each matching picture right into your basket!' },
      { badge: 'Star!', caption: 'Gather all the matching sounds to earn a star!' },
    ],
  },
  patterns: {
    demo: 'pattern-next',
    sample: { pattern: { row: ['●', '★', '●', '★'], answer: '●', other: '■' } },
    steps: [
      { badge: 'Step 1', caption: 'Say the pattern out loud: circle, star, circle, star...' },
      { badge: 'Step 2', caption: 'Circle comes next! Drag the circle into the empty spot!' },
      { badge: 'Star!', caption: 'Finish every bead pattern to earn a star!' },
    ],
  },
  pattern: {
    demo: 'pattern-next',
    sample: { pattern: { row: ['●', '★', '●', '★'], answer: '●', other: '■' } },
    steps: [
      { badge: 'Step 1', caption: 'Look at the bead pattern: circle, star, circle, star...' },
      { badge: 'Step 2', caption: 'Tap the bead that comes next to complete the row!' },
      { badge: 'Star!', caption: 'Finish every pattern row to earn a star!' },
    ],
  },
  'pattern-quilt': {
    demo: 'pattern-next',
    sample: { pattern: { row: ['■', '★', '■', '★'], answer: '■', other: '●' } },
    steps: [
      { badge: 'Step 1', caption: 'Look at the colors and shapes in the quilt pattern!' },
      { badge: 'Step 2', caption: 'Place the matching patch into each empty square!' },
      { badge: 'Star!', caption: 'Fill the whole pattern quilt to earn a star!' },
    ],
  },

  // ---- BUILDING, ART, MUSIC, MEMORY & CALM ----
  'build-house': {
    demo: 'build-place',
    sample: { build: { baseLabel: 'House', pieces: ['Roof', 'Door'] } },
    steps: [
      { badge: 'Step 1', caption: 'Pick up the roof piece and place it on top of the house!' },
      { badge: 'Step 2', caption: 'Add the door and windows where the guide asks!' },
      { badge: 'Star!', caption: 'Finish building the house to earn a star!' },
    ],
  },
  'my-room': {
    demo: 'build-place',
    sample: { build: { baseLabel: 'My Room', pieces: ['Bed', 'Lamp'] } },
    steps: [
      { badge: 'Step 1', caption: 'Tap or drag a cozy piece of furniture into your room!' },
      { badge: 'Step 2', caption: 'Arrange toys and lamps anywhere you like!' },
      { badge: 'Star!', caption: 'Tap Done whenever your cozy room is ready for a star!' },
    ],
  },
  memory: {
    demo: 'memory-flip',
    sample: { memory: { pairs: ['★', '♥'] } },
    steps: [
      { badge: 'Step 1', caption: 'Tap two cards to turn them over and peek!' },
      { badge: 'Step 2', caption: 'Two matching pictures stay face up!' },
      { badge: 'Star!', caption: 'Find every matching pair to earn a star!' },
    ],
  },
  xylophone: {
    demo: 'music-tap',
    sample: { notes: [0, 2] },
    steps: [
      { badge: 'Step 1', caption: 'Listen to the rainbow notes as the bars glow!' },
      { badge: 'Step 2', caption: 'Tap the matching colored bars to play the tune back!' },
      { badge: 'Star!', caption: 'Play the melody to earn a star!' },
    ],
  },
  rhythm: {
    demo: 'music-tap',
    sample: { notes: [0, 0] },
    steps: [
      { badge: 'Step 1', caption: 'Listen closely to the drum beat!' },
      { badge: 'Step 2', caption: 'Tap the drum in the same rhythm right back!' },
      { badge: 'Star!', caption: 'Keep the beat to earn a star!' },
    ],
  },
  breathing: {
    demo: 'calm-breathe',
    sample: { breath: ['In...', 'Out...'] },
    steps: [
      { badge: 'Step 1', caption: 'Breathe in slowly as the balloon grows big and round...' },
      { badge: 'Step 2', caption: 'Now breathe out gently as the balloon floats smaller...' },
      { badge: 'Star!', caption: 'Take calm breaths together to finish and earn a star!' },
    ],
  },
  'calm-maze': {
    demo: 'trace-stroke',
    sample: { trace: { glyph: 'maze' } },
    steps: [
      { badge: 'Step 1', caption: 'Start at the glowing dot and drag your finger along the path!' },
      { badge: 'Step 2', caption: 'Stay on the path around each bend toward the end!' },
      { badge: 'Star!', caption: 'Reach the finish to earn a star!' },
    ],
  },
  maze: {
    demo: 'trace-stroke',
    sample: { trace: { glyph: 'maze' } },
    steps: [
      { badge: 'Step 1', caption: 'Guide the sled along the snowy trail from the start!' },
      { badge: 'Step 2', caption: 'Follow the open path all the way to the cabin!' },
      { badge: 'Star!', caption: 'Reach the end of the snowy maze to earn a star!' },
    ],
  },
  'dot-to-dot': {
    demo: 'trace-stroke',
    sample: { trace: { glyph: 'dots' } },
    steps: [
      { badge: 'Step 1', caption: 'Tap dot 1 first, then dot 2, then dot 3 in order!' },
      { badge: 'Step 2', caption: 'Watch the line connect the dots into a picture!' },
      { badge: 'Star!', caption: 'Connect every dot to reveal the picture and earn a star!' },
    ],
  },
  'free-draw': {
    demo: 'paint-tap',
    sample: { paints: [Palette.coral, Palette.sun] },
    steps: [
      { badge: 'Step 1', caption: 'Pick your favorite crayon color from the palette!' },
      { badge: 'Step 2', caption: 'Draw anything you imagine right on the paper!' },
      { badge: 'Star!', caption: 'Tap Done when your masterpiece is ready for a star!' },
    ],
  },

  // The first two moves on the real holiday boards.
  menorah: holiday('menorah', 'Tap the tall helper candle, the shamash.', 'Now light the candle on the right for night one.', 'Light each night’s candles to earn a star!'),
  kinara: holiday('kinara', 'Light the black candle in the middle first.', 'Next, light the red candle on the far left.', 'Light all seven candles to earn a star!'),
  dreidel: holiday('dreidel', 'Tap the dreidel to spin it. Listen for the letter.', 'Gimel! Tap the hand with all the coins.', 'Match each spin to its picture to earn a star!'),
  latkes: holiday('latkes', 'Tap the potato three times to grate it.', 'Tap the bowl to mix, then the spoon to scoop.', 'Cook, flip and top your latkes to earn a star!'),

  // Listening, reading and spelling.
  'sound-bench': choice('Hear /m/', ['s', 'm', 't'], 1, 'Hear /t/', 2, 'Tap the letter that makes the sound.', 'Listen for the next sound on the bench.'),
  'sound-bee': choice('Hear /s/', ['s', 'a', 't'], 0, 'Hear /a/', 1, 'Help the bee find the sound you hear.', 'Tap the next letter for the bee.'),
  'slide-sled': pair('sled', 'word-cat', 'Slide the sled past c, a and t.', 'Tap the cat when you hear “cat”.'),
  'read-reveal': pair('word-card', 'word-dog', 'Slide under the word as you read it.', 'Keep sliding to see the dog appear.'),
  'letter-leaves': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-sun', tokens: ['s', 'u', 'n'], style: 'tiles' } },
    steps: steps('Catch the s leaf first for “sun”.', 'Catch u and n to finish the word.', 'Catch the letters in order to earn a star!'),
  },
  'hush-song': pair('owlet-nest', 'fir-tree', 'Tap the owlet to start its song.', 'Tap the pines to hear them and free a note.'),
  'sound-match': pair('ear', 'frog', 'Listen closely. What goes “ribbit”?', 'Tap the frog when you hear it.'),
  'dreidel-letters': pair('letter-gimel', 'letter-hei', 'When you hear Gimel, tap its picture.', 'Now listen for Hei and find it.'),

  // Numbers, comparisons and shapes.
  'ten-frame': pair('passenger', 'ten-boat', 'Tap a seat for each friend you hear.', 'Tap the sail when everyone is aboard.'),
  'more-or-less': choice('More: ●● or ●●●', ['2', '3', 'Same'], 1, 'Fewer: ●● or ●●●', 0, 'Which group has more?', 'Now find the smaller group.'),
  'quick-look': choice('● ● ●', ['2', '3', '4'], 1, '● ●   ● ●', 2, 'Look quickly at the dots.', 'Tap how many you saw.'),
  'make-ten': choice('3 + ? = 5', ['1', '2', '3'], 1, '7 + ? = 10', 2, 'Add two dots to make five.', 'Add three more to make ten.'),
  balance: choice('Heavier?', ['Rock', 'Leaf', 'Same'], 0, 'Lighter?', 1, 'Compare a rock and a leaf on the scale.', 'Which one makes its side go up?'),
  'number-line': choice('2 + 1 hop', ['2', '3', '4'], 1, '3 + 1 hop', 2, 'Follow the frog one hop from two.', 'Tap the number where the frog lands.'),
  'missing-number': choice('1   ?   3', ['2', '4', '6'], 0, '3   ?   5', 1, 'Find the number between one and three.', 'Fill the next gap in the row.'),
  'skip-count': choice('2   4   ?', ['4', '6', '8'], 1, '4   6   ?', 2, 'Hop by twos from stone to stone.', 'Which stone comes after six?'),
  'shape-hunt': choice('Find a circle', ['■', '●', '▲'], 1, 'Find a triangle', 2, 'Look for the round shape.', 'Find the shape with three sides.'),
  coins: choice('Pay 5¢', ['1¢', '5¢', '10¢'], 1, 'Pay 10¢', 2, 'Tap a coin worth five cents.', 'Now pick the coin worth ten cents.'),
  'shop-change': choice('2¢ + 3¢', ['4¢', '5¢', '6¢'], 1, '2¢ + 4¢', 2, 'Add the two prices in the shop.', 'Tap the total for both things.'),
  measure: choice('■■■', ['2', '3', '4'], 1, '■■■■', 2, 'Line up blocks end to end.', 'Count how many blocks long it is.'),
  'firefly-numbers': choice('Catch 1', ['2', '1', '3'], 1, 'Catch 2', 0, 'Find the firefly with number one.', 'Catch the next firefly in order.'),

  // Each writing sample uses the same stroke data as its activity.
  'warm-up-lines': trace('zigzag', 'Follow the zigzag up and down.'),
  'trace-shapes': trace('circle', 'Go all the way around the circle.'),
  'print-upper-lines': trace('E', 'Draw the straight lines of big E.'),
  'print-upper-slants': trace('A', 'Slant down each side of big A.'),
  'print-upper-curves': trace('D', 'Curve around the side of big D.'),
  'trace-numbers': trace('2', 'Curve around and slide down to write two.'),
  'print-lower-c': trace('a', 'Start little a with a round c.'),
  'print-lower-down': trace('t', 'Pull down, then cross little t.'),
  'print-lower-humps': trace('n', 'Make the hump of little n.'),
  'print-lower-rest': trace('e', 'Go across and around for little e.'),
  'letter-partners': trace('Aa', 'Write big A, then its little partner.'),
  'cursive-warm-up': trace('loops', 'Keep moving through the loops.'),
  'cursive-lower-1': trace('u', 'Swing up to start little u.', true),
  'cursive-lower-2': trace('a', 'Curve over and around for little a.', true),
  'cursive-upper': trace('C', 'Sweep around to make a big C.', true),
  'cursive-joins': trace('it', 'Keep the letters joined as you write “it”.', true),
  'free-letters': trace('L', 'Listen, then write the letter on your own.'),
  'write-words': trace('cat', 'Write c, a and t to make “cat”.'),
  'my-name': trace('Sam', 'Write your name one letter at a time.'),
  'greeting-card': trace('Hi', 'Write a greeting, then decorate your card.'),

  // Decorating, colouring, collecting and exploring.
  'calm-coloring': pair('crayon-box', 'flower', 'Choose a color from the box.', 'Tap a petal to fill it in.'),
  coloring: pair('crayon', 'snowman', 'Tap a crayon to pick a color.', 'Tap the snowman’s scarf to color it.'),
  'hanukkah-coloring': pair('crayon', 'dreidel', 'Pick a crayon for your picture.', 'Tap part of the dreidel to fill it in.'),
  'trim-tree': pair('ornament', 'big-tree', 'Choose an ornament from the tray.', 'Put it on the big tree.'),
  gingerbread: pair('heart', 'gingerbread-house', 'Choose a candy decoration.', 'Place it on the gingerbread house.'),
  'snow-friend': pair('snowman', 'snow-friend', 'Start with the biggest snowball.', 'Stack smaller snowballs on top.'),
  'sticker-scene': pair('scene-frame', 'sticker', 'Pick a place for your picture.', 'Put a sticker wherever you like.'),
  'hanukkah-window': pair('star', 'window', 'Choose a star for your window.', 'Tap the window to put it there.'),
  'kwanzaa-table': pair('mkeka', 'unity-cup', 'Lay the woven mat on the table first.', 'Set the unity cup on the mat.'),
  'corn-for-each': pair('corn', 'child-a', 'Pick up an ear of corn.', 'Give one to each child.'),
  'season-tree': pair('leaf', 'season-tree', 'Choose a leaf for the season.', 'Place it on a branch of the tree.'),
  'season-sort': choice('Snow', ['Spring', 'Fall', 'Winter'], 2, 'Falling leaves', 1, 'Which season has snow?', 'When do the leaves turn and fall?'),
  'treasure-map': pair('map', 'treasure-chest', 'Look at which way the map points.', 'Follow the turns to the treasure.'),
  'ornament-hunt': hunt('ornament', 'Find an ornament of the color you hear.'),
  'wreath-walk': hunt('pinecone', 'Collect pinecones for the wreath.'),
  'gelt-hunt': hunt('gelt', 'Find a chocolate coin for the pouch.'),
  'harvest-walk': hunt('apple', 'Pick fruit for the harvest basket.'),
  'shape-walk': hunt('book', 'Look for rectangles on your walk.'),
  'scavenger-list': hunt('acorn', 'Find the acorns on your list.'),
  'color-hunt': hunt('crab', 'Look for red things on the beach.'),
  'look-find': hunt('bee', 'Look for the bee in the meadow.'),
};

const CACHE = new Map<ActivityKind, TutorialSpec>();

/** Get the complete 3-step animated tutorial specification for any activity kind. */
export function tutorialFor(kind: ActivityKind): TutorialSpec {
  const cached = CACHE.get(kind);
  if (cached) return cached;
  const card = gameCard(kind);
  const spec: TutorialSpec = {
    kind,
    title: card.name,
    summary: card.does,
    ...TUTORIALS[kind],
  };
  CACHE.set(kind, spec);
  return spec;
}

/** All activity kinds registered in GAME_LIST (used by tests to verify 100% tutorial coverage). */
export function allTutorialKinds(): ActivityKind[] {
  return Object.keys(GAME_LIST) as ActivityKind[];
}
