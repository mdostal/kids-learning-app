/**
 * First-time animated tutorial & "?" replay registry for every game.
 *
 * Pure data + helpers (no Phaser, no DOM) so unit tests can guarantee 100%
 * coverage across every ActivityKind in GAME_LIST.
 *
 * Every tutorial shows a live visual walkthrough with concrete sample pieces:
 * two steps (three for the jigsaw, which has a button of its own to show) and
 * then earning a star.
 *
 * The rule (founder, 2026-12-22): the sample shows the real way to play the
 * game, not a simpler game. A game played by walking the guide to a thing gets
 * a sample where the guide walks; a game played by tapping never shows a drag.
 * docs/plan/howto-audit.md lists every game's real way to play beside its sample.
 */

import { GAME_LIST, gameCard } from './gameList';
import { GAME_WIDTH } from './layout';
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
  | 'holiday'
  | 'walk'
  | 'slide-word';

export const DEMO_KINDS: readonly DemoKind[] = [
  'drag-match', 'spell-blocks', 'tap-choice', 'count-tap', 'trace-stroke', 'sort-bins', 'pattern-next', 'build-place',
  'paint-tap', 'memory-flip', 'music-tap', 'calm-breathe', 'hunt-find', 'picture-pair', 'holiday', 'walk', 'slide-word',
];

type HolidayBoard = 'menorah' | 'kinara' | 'dreidel' | 'latkes' | 'tree' | 'presents';

/**
 * Where the instructions card and its controls sit, in design pixels (TutorialOverlay draws them; the
 * browser tests tap them). Every control is at least 64 px each way (README: touch targets).
 */
export const TUTORIAL_CARD = {
  x: GAME_WIDTH / 2,
  top: 248,
  width: 670,
  height: 520,
  stage: { y: 434, width: 580, height: 206 },
  captionY: 600,
  controls: {
    y: 712,
    /** The round arrows' size, and the height of the two pills. */
    size: 72,
    prev: { x: 311 },
    dots: [368, 396, 424],
    next: { x: 481 },
    again: { x: 601, width: 140 },
    play: { x: 795, width: 220 },
  },
} as const;

/**
 * Where the step dots sit along the controls row: one a step, between the two arrows, about the
 * same middle. Three for almost every game; four where a game's card has a step more.
 */
export function tutorialDots(count: number): number[] {
  const dots = TUTORIAL_CARD.controls.dots;
  if (count === dots.length) return [...dots];
  const middle = dots[1];
  // The arrows leave 72 px between the first dot's middle and the last one's.
  const gap = Math.min(dots[1] - dots[0], (dots[2] - dots[0] + 16) / (count - 1));
  return Array.from({ length: count }, (_, i) => middle + (i - (count - 1) / 2) * gap);
}

/**
 * A page global the browser specs set before the app starts (tests/e2e/test.ts): with 'off', a game's
 * first-time instructions do not open by themselves, so a spec about a game taps straight into it.
 * It lives for one page load and only a test browser sets it; a child's device never has it.
 */
export const TEST_TUTORIALS_GLOBAL = '__klaTestTutorials';

/** False only in a browser spec that turned the first-time instructions off. */
export function firstTimeTutorialsOn(pin: unknown = (globalThis as Record<string, unknown>)[TEST_TUTORIALS_GLOBAL]): boolean {
  return pin !== 'off';
}

export interface TutorialStep {
  /** Short badge pill label (e.g. "Step 1", "Step 2", "Star!"). */
  badge: string;
  /** Friendly, readable caption shown under the animated sample stage. */
  caption: string;
}

/**
 * A picture in a sample, drawn the way its game draws it (src/scenes/activities/tutorialArt.ts), so the
 * sample looks like the game it explains.
 */
export type SampleArt =
  /** A loaded picture: a texture key or a sticker art id. `size` is its share of the room it gets (default 1). */
  | { art: 'tex'; key: string; size?: number }
  /** A woods leaf; cream is the pale cue leaf on a basket that sorts by shape only. */
  | { art: 'leaf'; shape: 'round' | 'pointy' | 'three'; color: 'green' | 'orange' | 'cream' }
  | { art: 'ornament'; color: 'red' | 'blue' | 'yellow' | 'purple' | 'orange' }
  /** A beach thing in a color, with that color's mark (the color hunt). */
  | { art: 'thing'; thing: 'ball' | 'flag' | 'spade'; color: 'red' | 'blue' | 'yellow' | 'green' | 'orange' | 'purple'; size?: number }
  /** An everyday thing with a shape (the shape walk): wheel, clock, window, tent, door... */
  | { art: 'shape-thing'; thing: string }
  /** A wooden sign with a shape painted on it. */
  | { art: 'shape-sign'; shape: 'circle' | 'square' | 'triangle' | 'rectangle' }
  | { art: 'letter-leaf'; letter: string }
  /** A letter on a round cream tag (a sound basket). */
  | { art: 'letter-tag'; letter: string }
  /** A picture on a pale round tile (a dreidel letter on the ground). */
  | { art: 'round-tile'; key: string }
  | { art: 'firefly'; n: string }
  | { art: 'season-tree'; season: 'spring' | 'summer' | 'fall' | 'winter' }
  /** A little pile of sand to dig in. */
  | { art: 'mound' }
  /** A maker game's scene, drawn by its own stage painter (src/scenes/activities/maker/stages.ts). */
  | { art: 'stage'; stage: 'tree' | 'gingerbread' | 'window' | 'table' | 'room' | 'block-house' | 'season-tree' | 'snow-yard' | 'backdrop' }
  /** A maker game's tray piece, by its kind (src/scenes/activities/maker/pieces.ts). */
  | { art: 'piece'; kind: string }
  | { art: 'snowball'; size: 'big' | 'middle' | 'small' };

const tex = (key: string, size?: number): SampleArt => (size === undefined ? { art: 'tex', key } : { art: 'tex', key, size });

/** Concrete props for a drag-match demo (e.g. "cat" -> cat picture, "dog" -> dog picture). */
export interface MatchPair {
  /** Label on the movable card (e.g. "cat", "A", "3", "sun"). */
  card: string;
  /** Optional texture key for the target slot (e.g. "word-cat"), or a text label if omitted. */
  targetArt?: string;
  /** How many of the picture the target shows (a bucket of two shells); default 1. */
  targetCount?: number;
  /** Fallback text on the target slot when targetArt is omitted (e.g. "a", "flower"). */
  targetLabel?: string;
}

/** Concrete props for a tap-choice demo (listen/prompt -> tap matching card). */
export interface ChoiceSample {
  /** Prompt shown at top (e.g. "Sound: mmm", "Rhymes with cat", "8 or 3"). */
  prompt: string;
  /** Optional texture key beside the prompt (e.g. "word-cat", "apple"). */
  promptArt?: string;
  /** 2 or 3 choice tiles shown below; answerIndex is the one the animated hand taps. */
  choices: readonly string[];
  /** A picture for a choice tile in place of its word (the game shows pictures, not words). */
  choiceArt?: readonly (string | null)[];
  answerIndex: 0 | 1 | 2;
  /** Second example tapped on step 2 (optional; defaults to next tile). */
  secondPrompt?: string;
  secondPromptArt?: string;
  /** New words on the tiles for the second example (the next round's two numbers). */
  secondChoices?: readonly string[];
  secondAnswerIndex?: 0 | 1 | 2;
}

/** Concrete props for a spell-blocks demo (tiles/wheels spelling a sample word or sequence). */
export interface SpellSample {
  /** Picture texture key beside the word tray (e.g. "word-cat"), if any. */
  pictureArt?: string;
  /** Letters or word tokens placed into slots (3 or 4 tokens, e.g. ["c", "a", "t"] or ["A", "B", "C"]). */
  tokens: readonly string[];
  /**
   * How the game is played: `tiles` and `cards` drag a tile into its slot; `tap` taps a tile (a letter
   * on the wheel, a key on the board, a word card) and it goes to the next slot by itself; `spin` taps
   * a block to turn it to its letter.
   */
  style: 'tiles' | 'spin' | 'cards' | 'tap';
  /** spin: the letters the blocks show to begin with (default: other letters). */
  start?: readonly string[];
  /** spin: the taps, in order, in place of one per block (word families change one block twice). The first is step 1. */
  spins?: readonly { slot: number; to: string }[];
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
  /** False where the things are only counted by eye: the hand never touches them, it taps the number alone. */
  touch?: boolean;
  /** The group changes before it is counted: one more comes (`join`), or one goes (`leave`). */
  change?: 'join' | 'leave';
}

/** Concrete props for a trace-stroke demo. */
export interface TraceSample {
  /** Glyph or path shape drawn as the dotted guide ("A", "c", "3", "wave", "circle", "maze"). */
  glyph: string;
  cursive?: boolean;
}

/** Concrete props for a sort-bins demo. A bin or an item named circle, square or triangle is drawn as that shape. */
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
  /** True where the bead is tapped and goes to the gap by itself (no drag in the game). */
  tap?: boolean;
  /** The red, black and green Kwanzaa beads, drawn as the game draws them (row, answer and other are then bead names). */
  kwanzaa?: boolean;
}

/**
 * Concrete props for a build-place demo. Step 1: tap the first tray piece, then tap the scene where it
 * goes. Step 2: the same with the second piece.
 */
export interface BuildSample {
  /** What is being decorated or built, on the left. */
  scene: SampleArt;
  /** Two tray pieces, on the right. */
  pieces: readonly [SampleArt, SampleArt];
  /** Where each piece lands on the scene, as shares of the scene's box from its middle (-0.5 to 0.5). */
  spots: readonly [readonly [number, number], readonly [number, number]];
  /** True where a tapped piece goes to its place by itself (the snowballs stack themselves). */
  auto?: boolean;
  /** A jigsaw: the film shows the game's own cut puzzle, two pieces in and two waiting (`scene`, `pieces` and `spots` are not used). */
  jigsaw?: boolean;
  /** The game ends on its green done button: the hand taps it last. */
  tick?: boolean;
}

/** Concrete props for a hunt-find demo. */
export interface HuntSample {
  targetArt?: string;
  targetLabel: string;
}

/** Concrete props for a memory-flip demo. A pair that names a picture shows it; any other is a word card. */
export interface MemorySample {
  pairs: readonly [string, string];
}

/** One thing lying in a walking game's field, and the basket (bin) it belongs in. */
export interface WalkThing {
  art: SampleArt;
  bin: 0 | 1;
  /** A landmark standing beside it (the treasure map's boat). */
  by?: SampleArt;
}

/** A basket card on the right of a walking game: its picture and, on it or beside it, what it wants. */
export interface WalkBin {
  holder: SampleArt;
  cue?: SampleArt;
  /** The cue stands beside the holder (the leaf baskets), not on it. */
  beside?: boolean;
}

/**
 * Concrete props for a walk demo: the games played by walking the guide (CollectView and the two walks).
 *
 * - `carry`: tap a thing, the guide walks over and picks it up; then tap the basket it goes in.
 * - `collect`: tap a thing, the guide walks over and it goes to the basket by itself.
 * - `spot`: as collect, but the thing stays where it is and a little picture of it goes to the card.
 * - `dig`: look at the map, tap the sand pile it shows; the guide walks over and digs.
 */
export interface WalkSample {
  style: 'carry' | 'collect' | 'spot' | 'dig';
  ground: 'grass' | 'snow' | 'sand' | 'night' | 'dusk' | 'earth' | 'rocks';
  /** The hand goes for the first thing in step 1 (collect, spot: and the second in step 2); the rest lie there. */
  things: readonly WalkThing[];
  bins: readonly WalkBin[];
}

/** Concrete props for a slide-word demo: slide along the letters, then the picture. */
export interface SlideSample {
  letters: readonly [string, string, string];
  /** What rides along under the letters (the sled); a finger alone when left out. */
  rider?: string;
  picture: string;
  /** `tap`: the picture is then tapped; `reveal`: it paints itself in. */
  then: 'tap' | 'reveal';
}

export interface TutorialSample {
  notes?: readonly [number, number];
  /** music-tap: a drum in place of the bars; `picture` shows the word whose beats are tapped. */
  drum?: { picture?: string; beats: number };
  /** music-tap: nothing to listen to first; every tap is free play. */
  freePlay?: boolean;
  breath?: readonly [string, string];
  paints?: readonly [number, number];
  /** paint-tap: what is colored. `free` draws a line with the finger in place of filling a part. */
  picture?: 'house' | 'snowman' | 'dreidel' | 'flower' | 'quilt' | 'free';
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
  walk?: WalkSample;
  slide?: SlideSample;
}

/** Which sample field each demo reads; the tests hold every game to it. */
export const DEMO_SAMPLE: Record<DemoKind, keyof TutorialSample> = {
  'drag-match': 'match', 'spell-blocks': 'spell', 'tap-choice': 'choice', 'count-tap': 'count',
  'trace-stroke': 'trace', 'sort-bins': 'sort', 'pattern-next': 'pattern', 'build-place': 'build',
  'paint-tap': 'paints', 'memory-flip': 'memory', 'music-tap': 'notes', 'calm-breathe': 'breath',
  'hunt-find': 'hunt', 'picture-pair': 'pictures', holiday: 'board', walk: 'walk', 'slide-word': 'slide',
};

export interface TutorialSpec {
  kind: ActivityKind;
  title: string;
  summary: string;
  demo: DemoKind;
  sample: TutorialSample;
  /** Two steps and the star; three and the star where a game has a help button of its own to show (the jigsaw's framed picture). */
  steps: readonly [TutorialStep, TutorialStep, TutorialStep] | readonly [TutorialStep, TutorialStep, TutorialStep, TutorialStep];
}

type Sample = Omit<TutorialSpec, 'kind' | 'title' | 'summary'>;

/**
 * A game's sample, and its sample at a level where the game is played another way (0-based: the leaf
 * game always carries, but the harvest walk carries only from its second level on).
 */
export interface CustomSpec extends Sample {
  levels?: Readonly<Partial<Record<number, Sample>>>;
}

function steps(first: string, second: string, finish = 'Finish the round to earn a star!', third?: string): TutorialSpec['steps'] {
  const star = { badge: 'Star!', caption: finish };
  if (third) return [{ badge: 'Step 1', caption: first }, { badge: 'Step 2', caption: second }, { badge: 'Step 3', caption: third }, star];
  return [{ badge: 'Step 1', caption: first }, { badge: 'Step 2', caption: second }, star];
}

function holiday(board: HolidayBoard, first: string, second: string, finish: string): Sample {
  return { demo: 'holiday', sample: { board }, steps: steps(first, second, finish) };
}

function pair(from: string, to: string, first: string, second: string, finish?: string): Sample {
  return { demo: 'picture-pair', sample: { pictures: [from, to] }, steps: steps(first, second, finish) };
}

function choice(prompt: string, choices: ChoiceSample['choices'], answerIndex: 0 | 1 | 2, secondPrompt: string, secondAnswerIndex: 0 | 1 | 2, first: string, second: string, finish?: string): Sample {
  return { demo: 'tap-choice', sample: { choice: { prompt, choices, answerIndex, secondPrompt, secondAnswerIndex } }, steps: steps(first, second, finish) };
}

function trace(glyph: string, second: string, cursive = false, first = 'Put your finger on the green dot and follow the line.'): Sample {
  return { demo: 'trace-stroke', sample: { trace: { glyph, cursive } }, steps: steps(first, second, 'Finish writing to earn a star!') };
}

/** Step 1: pick a color, then tap a part of the picture (or draw). Step 2: the same with the next color. */
function paint(picture: NonNullable<TutorialSample['picture']>, first: string, second: string, finish: string, paints: readonly [number, number] = [Palette.coral, Palette.sun]): Sample {
  return { demo: 'paint-tap', sample: { paints, picture }, steps: steps(first, second, finish) };
}

/** The maker games: tap a piece in the tray, then tap where it goes. */
function place(scene: SampleArt, pieces: BuildSample['pieces'], spots: BuildSample['spots'], first: string, second: string, finish: string, more: Partial<BuildSample> = {}): Sample {
  return { demo: 'build-place', sample: { build: { scene, pieces, spots, ...(finish.includes('green tick') ? { tick: true } : {}), ...more } }, steps: steps(first, second, finish) };
}

const stage = (name: Extract<SampleArt, { art: 'stage' }>['stage']): SampleArt => ({ art: 'stage', stage: name });
const piece = (kind: string): SampleArt => ({ art: 'piece', kind });
/** What every decorating game says last: the green tick is how it ends. */
const TICK = 'Put on five or more. Then tap the green tick to earn a star!';
/** Step 2 of every decorating game: there is no wrong place. */
const MORE = 'Pick another one and put it anywhere you like.';

function walk(sample: WalkSample, first: string, second: string, finish: string): Sample {
  return { demo: 'walk', sample: { walk: sample }, steps: steps(first, second, finish) };
}

const basket = (cue: SampleArt, beside = false): WalkBin => ({ holder: tex('collect-basket'), cue, beside });
const leafBasket = (cue: SampleArt, beside = false): WalkBin => ({ holder: tex('leaf-basket'), cue, beside });
const leaf = (shape: 'round' | 'pointy' | 'three', color: 'green' | 'orange' | 'cream'): SampleArt => ({ art: 'leaf', shape, color });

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
    steps: steps('This word says "cat". Drag it onto the cat!', 'This word says "dog". Drag it onto the dog!', 'Match all 3 words and pictures to earn a star!'),
  },
  'letter-pairs': {
    demo: 'drag-match',
    sample: {
      match: [
        { card: 'a', targetLabel: 'A' },
        { card: 'b', targetLabel: 'B' },
        { card: 'c', targetLabel: 'C' },
      ],
    },
    steps: steps('Drag the little "a" seed to the pot with big "A".', 'Little "b" goes in the big "B" pot.', 'Match every little letter to its big letter to earn a star!'),
  },
  'compound-words': {
    demo: 'drag-match',
    sample: {
      match: [
        { card: 'flower', targetLabel: 'sun +' },
        { card: 'fish', targetLabel: 'cat +' },
        { card: 'house', targetLabel: 'dog +' },
      ],
    },
    steps: steps('Drag "flower" next to "sun" to make "sunflower"!', 'Drag "fish" next to "cat" to make "catfish"!', 'Put all the word puzzles together to earn a star!'),
  },
  'match-amount': {
    demo: 'drag-match',
    sample: {
      match: [
        { card: '1', targetArt: 'shell', targetCount: 1 },
        { card: '2', targetArt: 'shell', targetCount: 2 },
        { card: '3', targetArt: 'shell', targetCount: 3 },
      ],
    },
    steps: steps('Count the shells. Drag the 1 flag to the bucket with one shell.', 'Drag the 2 flag to the bucket with two shells.', 'Match every number to its shells to earn a star!'),
  },
  // A step more than the other games: the little framed picture is a button, and nothing else says so.
  jigsaw: {
    demo: 'build-place',
    sample: { build: { scene: tex('flower'), pieces: [tex('flower'), tex('flower')], spots: [[-0.25, -0.25], [0.25, 0.25]], jigsaw: true } },
    steps: steps('Tap a puzzle piece. Then tap the place where it fits.', 'Press the little framed picture to see the whole picture.', 'Finish the whole picture to earn a star!', 'You can drag a piece into its place, too.'),
  },
  decorate: holiday('tree', 'The ring on the tree shows a color. Tap the ornament of that color.', 'It hops onto the tree! Tap the next color.', 'Fill every ring on the tree to earn a star!'),
  presents: holiday('presents', 'Look at the present on the table. Tap the one below that looks just the same.', 'Same paper, same bow! Now find the next twin.', 'Match all the presents to earn a star!'),

  // ---- SPELLING, LETTER BLOCKS & WORD BUILDING ----
  'letter-tiles': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-cat', tokens: ['c', 'a', 't'], style: 'tiles' } },
    steps: steps('Look at the cat. Drag "c" into the first spot!', 'Now drag "a" and "t" to spell "cat"!', 'Spell the words in the tray to earn a star!'),
  },
  'spin-blocks': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-cat', tokens: ['c', 'a', 't'], style: 'spin' } },
    steps: steps('Tap the first block to turn it. Stop at "c"!', 'Turn the next blocks to "a" and "t" to spell "cat"!', 'Spell each word with the blocks to earn a star!'),
  },
  'holiday-words': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'fir-tree', tokens: ['f', 'i', 'r'], style: 'spin' } },
    steps: steps('Listen to the holiday word. Tap the first block to turn it to "f".', 'Turn the other blocks to "i" and "r" to spell "fir"!', 'Spell the holiday words to earn a star!'),
  },
  'big-blocks': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'frog', tokens: ['f', 'r', 'o', 'g'], style: 'spin' } },
    steps: steps('Tap the first block to turn it to "f".', 'Turn every block until the word says "frog"!', 'Spell the longer words to earn a star!'),
  },
  'letter-wheel': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-dog', tokens: ['d', 'o', 'g'], style: 'tap' } },
    steps: steps('Look at the dog. Find "d" on the wheel and tap it.', 'Then tap "o" and "g" to finish "dog"!', 'Spell each word to earn a star!'),
  },
  'spelling-bee': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-hat', tokens: ['h', 'a', 't'], style: 'tap' } },
    steps: steps('Listen to the word: "hat". Tap "h" first!', 'Then tap "a" and "t" to spell the whole word!', 'Spell every word to earn a star!'),
  },
  'word-family': {
    demo: 'spell-blocks',
    sample: { spell: { tokens: ['h', 'a', 't'], style: 'spin', start: ['c', 'a', 't'], spins: [{ slot: 0, to: 'h' }, { slot: 0, to: 'm' }] } },
    steps: steps('Listen to the new word: "hat". Tap the first block to change it.', 'Tap it again to make the next word: "mat".', 'Make every word in the family to earn a star!'),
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
    steps: steps('Look at "c _ t". Tap the bubble with "a" to make "cat"!', 'Look at "d _ g". Tap "o" to make "dog"!', 'Fill every missing letter to earn a star!'),
  },
  'abc-train': {
    demo: 'spell-blocks',
    sample: { spell: { tokens: ['A', 'B', 'C'], style: 'cards' } },
    steps: steps('Drag "A" onto the first empty train car!', 'Put "B" and "C" on in ABC order!', 'Fill the whole ABC train to earn a star!'),
  },
  'sentence-builder': {
    demo: 'spell-blocks',
    sample: { spell: { pictureArt: 'word-cat', tokens: ['The', 'cat', 'sat.'], style: 'tap' } },
    steps: steps('Tap the word that comes first: "The".', 'Then tap "cat" and "sat." in order.', 'Build each sentence to earn a star!'),
  },
  'order-numbers': {
    demo: 'spell-blocks',
    sample: { spell: { tokens: ['2', '5', '8'], style: 'tap' } },
    steps: steps('Tap the smallest number first: 2.', 'Then tap 5, then 8, smallest to biggest.', 'Put all the numbers in order to earn a star!'),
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
    steps: steps('Listen to the sound "mmm". Tap the letter "m"!', 'Listen to "sss". Tap the letter "s"!', 'Match every letter sound to earn a star!'),
  },
  'first-sound': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'apple starts with...',
      promptArt: 'apple',
      choices: ['a', 'm', 'c'],
      answerIndex: 0,
      secondPrompt: 'cat starts with...',
      secondPromptArt: 'word-cat',
      secondAnswerIndex: 2,
    } },
    steps: steps('Say "apple". It starts with "a", so tap "a"!', 'Say "cat". Tap the letter it starts with!', 'Find every picture’s first sound to earn a star!'),
  },
  'blend-it': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'c · a · t',
      choices: ['cat', 'dog', 'sun'],
      choiceArt: ['word-cat', 'word-dog', 'word-sun'],
      answerIndex: 0,
      secondPrompt: 's · u · n',
      secondAnswerIndex: 2,
    } },
    steps: steps('Listen to the sounds: "c - a - t". Tap the picture of the word they make!', 'Now "s - u - n". Tap the sun!', 'Blend every word you hear to earn a star!'),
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
    steps: steps('Listen for the letter name: "A". Tap the flower with "A"!', 'Hear the next letter: "M". Tap it!', 'Find all the letters to earn a star!'),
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
    steps: steps('Listen for the letter, then tap the big die with "B"!', 'Listen again and tap the die with "P"!', 'Spot every letter die to earn a star!'),
  },
  'rhyme-time': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'Rhymes with "cat"',
      promptArt: 'word-cat',
      choices: ['hat', 'log', 'sun'],
      choiceArt: ['word-hat', 'word-log', 'word-sun'],
      answerIndex: 0,
      secondPrompt: 'Rhymes with "dog"',
      secondPromptArt: 'word-dog',
      secondAnswerIndex: 1,
    } },
    steps: steps('"Cat" and "hat" sound alike at the end. Tap the hat!', 'What rhymes with "dog"? Tap the log!', 'Find every rhyme to earn a star!'),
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
    steps: steps('Listen for the word "the" and tap its bubble to pop it!', 'Next, find "and" and pop it too!', 'Pop all the right word bubbles to earn a star!'),
  },
  'sight-memory': {
    demo: 'memory-flip',
    sample: { memory: { pairs: ['the', 'and'] } },
    steps: steps('Tap two cards to turn them over and read the words!', 'When both cards say "the", that’s a match!', 'Match every pair of word cards to earn a star!'),
  },
  'syllable-clap': {
    demo: 'music-tap',
    sample: { notes: [0, 0], drum: { picture: 'apple', beats: 2 } },
    steps: steps('Say the word slowly: "ap - ple". It has two beats.', 'Tap the drum once for each beat: tap, tap!', 'Tap the beats of each word to earn a star!'),
  },

  // ---- COUNTING, NUMBERS & MATH ----
  'count-tap': {
    demo: 'count-tap',
    sample: { count: { itemArt: 'crab', count: 3, choices: ['2', '3', '4'], answerIndex: 1 } },
    steps: steps('Tap each crab one by one as you count: 1, 2, 3!', 'There are 3 crabs. Tap the number 3!', 'Count every group to earn a star!'),
  },
  count: {
    demo: 'count-tap',
    sample: { count: { itemArt: 'ornament', count: 3, choices: ['2', '3', '5'], answerIndex: 1, touch: false } },
    steps: steps('Count the ornaments on the tree: 1, 2, 3!', 'Tap the card with that number: 3!', 'Count every round right to earn a star!'),
  },
  harvest: {
    demo: 'count-tap',
    sample: { count: { itemArt: 'corn', count: 3, choices: ['2', '3', '4'], answerIndex: 1, touch: false } },
    steps: steps('Count the corn on the mat: 1, 2, 3!', 'Tap the card with that number: 3!', 'Count each harvest mat to earn a star!'),
  },
  'tide-pool-count': walk(
    { style: 'spot', ground: 'rocks', things: [{ art: tex('starfish'), bin: 0 }, { art: tex('starfish'), bin: 0 }, { art: tex('crab'), bin: 0 }], bins: [{ holder: tex('field-book'), cue: tex('starfish') }] },
    'Tap a starfish. Your guide walks over and spots it.',
    'Tap the next starfish. Count each one: 1, 2...',
    'Spot and count them all to earn a star!',
  ),
  'hop-in': {
    demo: 'count-tap',
    sample: { count: { itemArt: 'frog', count: 3, choices: ['2', '3', '4'], answerIndex: 1, touch: false, change: 'join' } },
    steps: steps('Watch more frogs hop onto the log. Count them all: 1, 2, 3!', 'Tap how many frogs there are now: 3!', 'Count the frogs each time to earn a star!'),
  },
  'fly-away': {
    demo: 'count-tap',
    sample: { count: { itemArt: 'bird', count: 2, choices: ['1', '2', '3'], answerIndex: 1, touch: false, change: 'leave' } },
    steps: steps('Watch some birds fly away. Count the ones that stay!', 'Tap how many birds are left: 2!', 'Count what is left each time to earn a star!'),
  },
  'hungry-fish': {
    demo: 'tap-choice',
    sample: { choice: {
      prompt: 'Which is bigger?',
      choices: ['3', '8'],
      answerIndex: 1,
      secondPrompt: 'Which is bigger?',
      secondChoices: ['6', '2'],
      secondAnswerIndex: 0,
    } },
    steps: steps('Look at the two numbers. 8 is bigger than 3, so tap 8!', 'The fish swims to eat it. Now tap the bigger one again!', 'Feed the fish the bigger number to earn a star!'),
  },

  // ---- SHAPES, SORTING & PATTERNS ----
  'shape-sort': {
    demo: 'sort-bins',
    sample: { sort: {
      bins: ['circle', 'square'],
      items: [
        { label: 'circle', bin: 0 },
        { label: 'square', bin: 1 },
      ],
    } },
    steps: steps('Drag the round block into the round hole!', 'Drag the square block into the square hole!', 'Sort every shape block to earn a star!'),
  },
  'shell-sort': {
    ...walk(
      { style: 'carry', ground: 'sand', things: [{ art: tex('shell', 0.55), bin: 0 }, { art: tex('shell', 1), bin: 1 }], bins: [{ holder: tex('bucket'), cue: tex('shell', 0.5) }, { holder: tex('bucket'), cue: tex('shell', 1) }] },
      'Tap a shell. Your guide walks over and picks it up.',
      'Now tap the bucket with a shell that size.',
      'Sort all the shells by size to earn a star!',
    ),
    levels: {
      2: walk(
        { style: 'collect', ground: 'sand', things: [{ art: tex('shell', 0.5), bin: 0 }, { art: tex('shell', 0.75), bin: 0 }, { art: tex('shell', 1), bin: 0 }], bins: [{ holder: tex('bucket') }] },
        'Tap the smallest shell first. Your guide walks over and gets it.',
        'Then tap the next biggest shell.',
        'Line up all the shells, small to big, to earn a star!',
      ),
    },
  },
  'leaf-sort': {
    ...walk(
      {
        style: 'carry',
        ground: 'grass',
        things: [{ art: leaf('round', 'green'), bin: 0 }, { art: leaf('pointy', 'orange'), bin: 1 }, { art: leaf('round', 'orange'), bin: 0 }],
        bins: [leafBasket(leaf('round', 'cream'), true), leafBasket(leaf('pointy', 'cream'), true)],
      },
      'Tap a leaf. Your guide walks over and picks it up.',
      'Now tap the basket with the same leaf shape.',
      'Put every leaf in its basket to earn a star!',
    ),
    levels: {
      2: walk(
        {
          style: 'carry',
          ground: 'grass',
          things: [{ art: leaf('round', 'green'), bin: 0 }, { art: leaf('round', 'orange'), bin: 1 }, { art: leaf('pointy', 'green'), bin: 0 }],
          bins: [leafBasket(leaf('round', 'green'), true), leafBasket(leaf('round', 'orange'), true)],
        },
        'Tap a leaf. Your guide walks over and picks it up.',
        'Now tap the basket with the same shape and the same color.',
        'Put every leaf in its basket to earn a star!',
      ),
    },
  },
  'rhyme-basket': {
    ...walk(
      { style: 'collect', ground: 'sand', things: [{ art: tex('word-log'), bin: 0 }, { art: tex('frog'), bin: 0 }, { art: tex('word-hat'), bin: 0 }], bins: [leafBasket(tex('word-dog'))] },
      'The basket shows a dog. Tap a thing that rhymes with "dog", like the log.',
      'Your guide walks over and puts it in. "Frog" rhymes too. Tap it!',
      'Find all the rhymes to earn a star!',
    ),
    levels: {
      2: walk(
        { style: 'carry', ground: 'sand', things: [{ art: tex('word-log'), bin: 0 }, { art: tex('word-hat'), bin: 1 }], bins: [leafBasket(tex('word-dog')), leafBasket(tex('word-cat'))] },
        'Tap a picture. Your guide walks over and picks it up.',
        'Now tap the basket whose picture rhymes with it: "log", "dog".',
        'Put every rhyme in its basket to earn a star!',
      ),
    },
  },
  'first-sound-hunt': {
    ...walk(
      { style: 'collect', ground: 'grass', things: [{ art: tex('word-mop'), bin: 0 }, { art: tex('word-map'), bin: 0 }, { art: tex('word-sun'), bin: 0 }], bins: [leafBasket({ art: 'letter-tag', letter: 'm' })] },
      'Listen to the sound: "mmm". Tap a thing that starts with it, like the mop.',
      'Your guide walks over and puts it in. "Map" starts with "mmm" too. Tap it!',
      'Find them all to earn a star!',
    ),
    levels: {
      2: walk(
        { style: 'carry', ground: 'grass', things: [{ art: tex('word-mop'), bin: 0 }, { art: tex('word-sun'), bin: 1 }], bins: [leafBasket({ art: 'letter-tag', letter: 'm' }), leafBasket({ art: 'letter-tag', letter: 's' })] },
        'Tap a picture. Your guide walks over and picks it up.',
        'Now tap the basket with the letter its name starts with.',
        'Put everything in its basket to earn a star!',
      ),
    },
  },
  patterns: {
    demo: 'pattern-next',
    sample: { pattern: { row: ['●', '★', '●', '★'], answer: '●', other: '■' } },
    steps: steps('Say the pattern out loud: circle, star, circle, star...', 'Circle comes next! Drag the circle bead into the gap!', 'Finish every bead pattern to earn a star!'),
  },
  pattern: {
    demo: 'pattern-next',
    sample: { pattern: { row: ['red', 'black', 'red', 'black'], answer: 'red', other: 'green', tap: true, kwanzaa: true } },
    steps: steps('Look at the beads: red, black, red, black...', 'Red comes next! Tap the red bead.', 'Finish every pattern row to earn a star!'),
  },
  'pattern-quilt': paint('quilt', 'Tap a color patch. Then tap a square of the quilt to color it.', 'Pick another color and fill the next square.', 'Fill every square to earn a star!', [Palette.coral, Palette.blue]),

  // ---- BUILDING, ART, MUSIC, MEMORY & CALM ----
  'build-house': place(stage('block-house'), [piece('window-round'), piece('house-door')], [[0, -0.1], [0, 0.22]], 'Tap a piece in the tray. Then tap the house to put it there.', MORE, TICK),
  'my-room': place(stage('room'), [piece('room-lamp'), piece('room-rug')], [[-0.25, 0], [0.1, 0.3]], 'Tap something in the tray. Then tap the room to put it there.', MORE, TICK),
  memory: {
    demo: 'memory-flip',
    sample: { memory: { pairs: ['star', 'heart'] } },
    steps: steps('Tap two cards to turn them over and peek!', 'Two matching pictures stay face up!', 'Find every matching pair to earn a star!'),
  },
  xylophone: {
    demo: 'music-tap',
    sample: { notes: [0, 2], freePlay: true },
    steps: steps('Tap a colored bar to hear its note!', 'Tap the other bars. Each one sings its own note!', 'Play every bar to earn a star!'),
    levels: {
      1: { demo: 'music-tap', sample: { notes: [0, 2] }, steps: steps('Listen to the tune as the bars light up!', 'Now tap the same bars to play it back!', 'Play the tune to earn a star!') },
      2: { demo: 'music-tap', sample: { notes: [0, 2] }, steps: steps('Listen to the tune as the bars light up!', 'Now tap the same bars to play it back!', 'Play the tune to earn a star!') },
    },
  },
  rhythm: {
    demo: 'music-tap',
    sample: { notes: [0, 0], drum: { beats: 2 } },
    steps: steps('Listen closely to the drum beat!', 'Tap the big drum to play the same beat back!', 'Keep the beat to earn a star!'),
  },
  breathing: {
    demo: 'calm-breathe',
    sample: { breath: ['In...', 'Out...'] },
    steps: steps('Tap the balloon. Breathe in slowly as it grows big and round...', 'Now breathe out gently as the balloon gets smaller...', 'Take calm breaths together to earn a star!'),
  },
  'calm-maze': {
    demo: 'trace-stroke',
    sample: { trace: { glyph: 'maze' } },
    steps: steps('Put your finger on the start and draw a line along the path!', 'Stay on the path around each bend, all the way to your friend!', 'Reach the end to earn a star!'),
  },
  maze: {
    demo: 'trace-stroke',
    sample: { trace: { glyph: 'maze' } },
    steps: steps('Put your finger on the sled and slide it along the snowy path!', 'Follow the open path, square by square, to the present!', 'Reach the present to earn a star!'),
  },
  'dot-to-dot': {
    demo: 'trace-stroke',
    sample: { trace: { glyph: 'dots' } },
    steps: steps('Tap dot 1 first, then dot 2. A line joins them!', 'Keep tapping the dots in order: 3, then 4!', 'Join every dot to see the picture and earn a star!'),
  },
  'free-draw': paint('free', 'Tap a color. Then draw with your finger!', 'Pick another color and draw some more.', 'Tap the green tick when your picture is done to earn a star!'),

  // The first two moves on the real holiday boards.
  menorah: holiday('menorah', 'Tap the tall helper candle, the shamash.', 'Now light the candle on the right for night one.', 'Light each night’s candles to earn a star!'),
  kinara: holiday('kinara', 'Light the black candle in the middle first.', 'Next, light the red candle on the far left.', 'Light all seven candles to earn a star!'),
  dreidel: holiday('dreidel', 'Tap the dreidel to spin it. Listen for the letter.', 'Gimel! Tap the hand with all the coins.', 'Match each spin to its picture to earn a star!'),
  latkes: holiday('latkes', 'Tap the potato three times to grate it.', 'Tap the bowl to mix, then the spoon to scoop.', 'Cook, flip and top your latkes to earn a star!'),

  // Listening, reading and spelling.
  'sound-bench': choice('Sound: "mmm"', ['s', 'm', 't'], 1, 'Sound: "t"', 2, 'Tap the glowing stone to start. Then listen to the sound.', 'Tap the letter that makes the sound you hear.', 'Finish the stone to earn its stars!'),
  'sound-bee': choice('Sound: "sss"', ['s', 'a', 't'], 0, 'Sound: "a"', 1, 'The bee buzzes a sound. Tap the letter that makes it!', 'Listen again and tap the next letter for the bee.', 'Help the bee with every sound to earn a star!'),
  'slide-sled': {
    demo: 'slide-word',
    sample: { slide: { letters: ['c', 'a', 't'], rider: 'sled', picture: 'word-cat', then: 'tap' } },
    steps: steps('Put your finger on the sled and push it along the letters: c, a, t.', 'You heard the word! Now tap its picture: the cat.', 'Read every word to earn a star!'),
  },
  'read-reveal': {
    demo: 'slide-word',
    sample: { slide: { letters: ['d', 'o', 'g'], picture: 'word-dog', then: 'reveal' } },
    steps: steps('Slide your finger under the word, from the first letter to the last.', 'Each letter says its sound. At the end, the picture paints itself in!', 'Read every page to earn a star!'),
  },
  'letter-leaves': walk(
    { style: 'collect', ground: 'grass', things: [{ art: { art: 'letter-leaf', letter: 's' }, bin: 0 }, { art: { art: 'letter-leaf', letter: 'u' }, bin: 0 }, { art: { art: 'letter-leaf', letter: 'n' }, bin: 0 }], bins: [{ holder: tex('word-sun') }] },
    'The word is "sun". Tap the leaf with its first letter: s.',
    'Your guide walks over and gets it. Then tap the next letter: u.',
    'Catch the letters in order to earn a star!',
  ),
  'hush-song': pair('owlet-nest', 'fir-tree', 'Tap the owlet to start its song.', 'Tap a glowing thing to hear it. Tap it again to free its note.', 'Free all three notes to earn a star!'),
  'sound-match': pair('ear', 'frog', 'Listen closely. What goes "ribbit"?', 'Tap the picture of the thing that makes that sound.', 'Match every sound to earn a star!'),
  'dreidel-letters': walk(
    { style: 'collect', ground: 'dusk', things: [{ art: { art: 'round-tile', key: 'letter-gimel' }, bin: 0 }, { art: { art: 'round-tile', key: 'letter-hei' }, bin: 0 }, { art: { art: 'round-tile', key: 'letter-nun' }, bin: 0 }], bins: [{ holder: tex('dreidel'), cue: tex('letter-gimel'), beside: true }] },
    'Listen for the letter: Gimel. Tap it, and your guide walks over to get it.',
    'It goes on the dreidel. Now listen for the next letter and tap it.',
    'Find all four letters to earn a star!',
  ),

  // Numbers, comparisons and shapes.
  'ten-frame': pair('ten-boat', 'ten-boat', 'Tap an empty seat in the boat for each friend the flag shows.', 'When everyone is aboard, tap the sail to set off.', 'Fill each boat right to earn a star!'),
  'more-or-less': choice('Which net has more?', ['● ●', '● ● ● ●'], 1, 'Which net has more?', 0, 'Look at both nets of fish. Tap the net with more!', 'Look again each time. Sometimes you tap the one with fewer.', 'Pick the right net each time to earn a star!'),
  'quick-look': choice('● ● ●', ['2', '3', '4'], 1, '● ●   ● ●', 2, 'Look quickly at the dots before the turtle hides them.', 'Tap how many dots you saw.', 'Tell how many each time to earn a star!'),
  'make-ten': {
    ...place(tex('basket'), [tex('apple'), tex('apple')], [[-0.12, -0.05], [0.12, -0.05]], 'Tap an apple and it goes into the empty basket.', 'Tap one more. Stop when the scale is level!', 'Make both sides the same to earn a star!', { auto: true }),
    levels: { 2: choice('7 and ? make 10', ['1', '2', '3'], 2, '5 and ? make 10', 1, 'Read the numbers: 7 and what make 10?', 'Tap the number that makes ten.', 'Make ten each time to earn a star!') },
  },
  balance: choice('Which is heavier?', ['Rock', 'Leaf'], 0, 'Which is lighter?', 1, 'Look at the scale. The heavy side goes down. Tap the heavier thing!', 'Sometimes the guide asks for the lighter one. Tap it!', 'Pick the right one each time to earn a star!'),
  'number-line': choice('Jump 1 from 2', ['2', '3', '4'], 1, 'Jump 1 from 3', 2, 'The frog jumps one plank on from 2. Count the hop!', 'Tap the plank where the frog lands.', 'Land every jump to earn a star!'),
  'missing-number': choice('1   ?   3', ['2', '4', '6'], 0, '3   ?   5', 1, 'Look at the row of numbers. Which one is missing?', 'Tap the buoy with that number and it floats into the gap.', 'Fill every gap to earn a star!'),
  'skip-count': choice('10   20   ?', ['20', '30', '40'], 1, '20   30   ?', 2, 'Count by tens: 10, 20... Tap the stone that comes next!', 'The frog hops there. Tap the next stone!', 'Hop all the way across to earn a star!'),
  'shape-hunt': choice('Find a circle', ['■', '●', '▲'], 1, 'Find a triangle', 2, 'Listen for the shape. Tap the thing with that shape!', 'Now find the shape with three sides.', 'Find every shape to earn a star!'),
  coins: choice('Pay 5¢', ['1¢', '5¢', '10¢'], 1, 'Pay 10¢', 2, 'Look at the price tag. Tap a coin to put it on the counter.', 'Keep tapping coins until you have paid just enough.', 'Pay for each toy to earn a star!'),
  'shop-change': choice('2¢ + 3¢', ['4¢', '5¢', '6¢'], 1, '2¢ + 4¢', 2, 'Add the two prices on the counter.', 'Tap the number that both things cost together.', 'Add up each visit to earn a star!'),
  measure: {
    ...choice('Which is longer?', ['▬▬', '▬▬▬▬'], 1, 'Which is longer?', 0, 'Look at the two ribbons. Tap the longer one!', 'Look again each time. Sometimes you tap the shorter one.', 'Pick the right one each time to earn a star!'),
    levels: { 2: choice('■■■', ['2', '3', '4'], 1, '■■■■', 2, 'Tap the pile of blocks to lay them along the ribbon, end to end.', 'Count the blocks. Tap how many blocks long it is.', 'Measure each ribbon to earn a star!') },
  },
  'firefly-numbers': walk(
    { style: 'collect', ground: 'night', things: [{ art: { art: 'firefly', n: '1' }, bin: 0 }, { art: { art: 'firefly', n: '2' }, bin: 0 }, { art: { art: 'firefly', n: '3' }, bin: 0 }], bins: [{ holder: tex('firefly-jar') }] },
    'Tap firefly number 1. Your guide walks over and catches it.',
    'Then tap number 2, and keep counting up.',
    'Catch them all in order to earn a star!',
  ),

  // Each writing sample uses the same stroke data as its activity.
  'warm-up-lines': trace('zigzag', 'Pull the ladybug along the path, up and down, all the way home.', false, 'Put your finger on the ladybug.'),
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
  'cursive-warm-up': trace('loops', 'Keep moving through the loops.', false, 'Put your finger on the kite.'),
  'cursive-lower-1': trace('u', 'Swing up to start little u.', true),
  'cursive-lower-2': trace('a', 'Curve over and around for little a.', true),
  'cursive-upper': trace('C', 'Sweep around to make a big C.', true),
  'cursive-joins': trace('it', 'Keep the letters joined as you write "it".', true),
  'free-letters': trace('L', 'Listen for the letter, then write it with your finger.'),
  'write-words': trace('cat', 'Write c, a and t to make "cat".'),
  'my-name': trace('Sam', 'Write your name one letter at a time.'),
  'greeting-card': trace('Hi', 'Write the word on your card, then add stickers.'),

  // Decorating, colouring, collecting and exploring.
  'calm-coloring': paint('flower', 'Tap a crayon. Then tap a part of the picture to fill it in.', 'Pick another color and fill in the next part.', 'Color the whole page to earn a star!'),
  coloring: paint('snowman', 'Tap a crayon. Then tap a part of the picture to fill it in.', 'Pick another color and fill in the next part.', 'Color every part to earn a star!', [Palette.berry, Palette.blue]),
  'hanukkah-coloring': paint('dreidel', 'Tap a crayon. Then tap a part of the dreidel to fill it in.', 'Pick another color and fill in the next part.', 'Color every part to earn a star!', [Palette.blue, Palette.sun]),
  'trim-tree': place(stage('tree'), [piece('ornament-red'), piece('topper-star')], [[-0.06, 0.12], [0, -0.44]], 'Tap an ornament in the tray. Then tap the tree to hang it.', MORE, TICK),
  gingerbread: place(stage('gingerbread'), [piece('gumdrop-red'), piece('peppermint')], [[-0.08, -0.12], [0.06, 0.16]], 'Tap a candy in the tray. Then tap the gingerbread house to stick it on.', MORE, TICK),
  'snow-friend': place(stage('snow-yard'), [{ art: 'snowball', size: 'big' }, { art: 'snowball', size: 'middle' }], [[0, 0.18], [0, -0.1]], 'Tap the biggest snowball first. It rolls into place.', 'Then tap the next biggest. It stacks on top!', 'Build your snow friend and dress it up to earn a star!', { auto: true }),
  'sticker-scene': place(stage('backdrop'), [piece('sticker-star'), piece('sticker-flower')], [[-0.2, -0.1], [0.15, 0.2]], 'First pick a place. Then tap a sticker in the tray, and tap the picture to stick it on.', MORE, TICK),
  'hanukkah-window': place(stage('window'), [piece('star-blue'), piece('dreidel')], [[-0.2, -0.2], [0.18, 0.05]], 'First pick a menorah. Then tap a star in the tray, and tap the window to put it there.', MORE, TICK),
  'kwanzaa-table': place(stage('table'), [piece('mkeka'), piece('kikombe')], [[0, 0.02], [0.02, -0.06]], 'Tap the woven mat, the mkeka. Then tap the table to lay it down.', 'Tap the unity cup, then tap the mat to set it there.', 'Set the whole table, then tap the green tick to earn a star!'),
  'corn-for-each': walk(
    { style: 'collect', ground: 'earth', things: [{ art: tex('corn'), bin: 0 }, { art: tex('corn'), bin: 0 }, { art: tex('apple'), bin: 0 }], bins: [{ holder: tex('child-a'), cue: tex('child-b'), beside: true }] },
    'Count the children. Tap an ear of corn, and your guide walks over to get it.',
    'Tap one more, so each child gets one ear.',
    'One ear for every child earns a star!',
  ),
  'season-tree': place(stage('season-tree'), [piece('icicle'), piece('snowflake')], [[-0.1, -0.1], [0.1, 0.05]], 'Tap something in the tray that goes with the season. Then tap the tree to put it there.', MORE, TICK),
  'season-sort': {
    ...walk(
      { style: 'carry', ground: 'grass', things: [{ art: tex('snowman'), bin: 0 }, { art: tex('bucket'), bin: 1 }], bins: [{ holder: { art: 'season-tree', season: 'winter' } }, { holder: { art: 'season-tree', season: 'summer' } }] },
      'Tap a thing. Your guide walks over and picks it up.',
      'Now tap the tree that shows its season.',
      'Put everything by its season to earn a star!',
    ),
    levels: {
      2: walk(
        { style: 'collect', ground: 'grass', things: [{ art: tex('snowman'), bin: 0 }, { art: tex('flower'), bin: 1 }, { art: tex('bucket'), bin: 1 }], bins: [{ holder: { art: 'season-tree', season: 'winter' } }, { holder: { art: 'season-tree', season: 'spring' } }] },
        'Listen for the season. Tap the thing that goes with it.',
        'Your guide walks over and gets it. Then tap the thing for the next season.',
        'Go all around the year to earn a star!',
      ),
    },
  },
  'treasure-map': walk(
    { style: 'dig', ground: 'sand', things: [{ art: { art: 'mound' }, bin: 0, by: tex('ten-boat') }, { art: { art: 'mound' }, bin: 0, by: tex('kite') }], bins: [{ holder: tex('ten-boat') }] },
    'Look at the map. The X shows where to dig: by the boat.',
    'Tap the sand pile by the boat. Your guide walks over and digs.',
    'Follow the map to the treasure to earn a star!',
  ),
  'ornament-hunt': walk(
    { style: 'collect', ground: 'snow', things: [{ art: { art: 'ornament', color: 'red' }, bin: 0 }, { art: { art: 'ornament', color: 'red' }, bin: 0 }, { art: { art: 'ornament', color: 'blue' }, bin: 0 }], bins: [basket({ art: 'ornament', color: 'red' })] },
    'Listen for the color. Tap a red ornament, and your guide walks over to get it.',
    'It goes in the basket. Tap the next red one!',
    'Fill the basket to earn a star!',
  ),
  'wreath-walk': walk(
    { style: 'collect', ground: 'snow', things: [{ art: tex('pinecone'), bin: 0 }, { art: tex('pinecone'), bin: 0 }, { art: tex('pinecone'), bin: 0 }], bins: [{ holder: tex('wreath'), cue: tex('pinecone') }] },
    'Tap a pinecone. Your guide walks over and gets it.',
    'Tap another one. Count them as they go on the wreath!',
    'Collect the right number to earn a star!',
  ),
  'gelt-hunt': walk(
    { style: 'collect', ground: 'dusk', things: [{ art: tex('gelt', 0.75), bin: 0 }, { art: tex('gelt', 0.75), bin: 0 }, { art: tex('dreidel'), bin: 0 }], bins: [{ holder: tex('pouch') }] },
    'Tap a chocolate coin. Your guide walks over and gets it.',
    'Tap the next coin. Count them into the pouch!',
    'Find every coin to earn a star!',
  ),
  'harvest-walk': {
    ...walk(
      { style: 'collect', ground: 'earth', things: [{ art: tex('apple'), bin: 0 }, { art: tex('banana'), bin: 0 }, { art: tex('carrot'), bin: 0 }], bins: [basket(tex('apple'))] },
      'Tap a fruit. Your guide walks over and picks it.',
      'Tap the next fruit. Leave the vegetables where they are.',
      'Fill the basket to earn a star!',
    ),
    levels: {
      1: walk(
        { style: 'carry', ground: 'earth', things: [{ art: tex('apple'), bin: 0 }, { art: tex('carrot'), bin: 1 }], bins: [basket(tex('apple')), basket(tex('carrot'))] },
        'Tap some food. Your guide walks over and picks it up.',
        'Now tap the basket it goes in: fruit with fruit.',
        'Fill every basket to earn a star!',
      ),
      2: walk(
        { style: 'carry', ground: 'earth', things: [{ art: tex('apple'), bin: 0 }, { art: tex('carrot'), bin: 1 }], bins: [basket(tex('apple')), basket(tex('carrot'))] },
        'Tap some food. Your guide walks over and picks it up.',
        'Now tap the basket it goes in: fruit with fruit.',
        'Fill every basket to earn a star!',
      ),
    },
  },
  'shape-walk': {
    ...walk(
      { style: 'collect', ground: 'grass', things: [{ art: { art: 'shape-thing', thing: 'wheel' }, bin: 0 }, { art: { art: 'shape-thing', thing: 'clock' }, bin: 0 }, { art: { art: 'shape-thing', thing: 'window' }, bin: 0 }], bins: [{ holder: { art: 'shape-sign', shape: 'circle' } }] },
      'The sign shows a circle. Tap a round thing, and your guide walks over to get it.',
      'Tap the next round thing. Leave the other shapes.',
      'Find them all to earn a star!',
    ),
    levels: {
      2: walk(
        { style: 'carry', ground: 'grass', things: [{ art: { art: 'shape-thing', thing: 'wheel' }, bin: 0 }, { art: { art: 'shape-thing', thing: 'window' }, bin: 1 }], bins: [{ holder: { art: 'shape-sign', shape: 'circle' } }, { holder: { art: 'shape-sign', shape: 'square' } }] },
        'Tap a thing. Your guide walks over and picks it up.',
        'Now tap the sign that shows its shape.',
        'Sort every thing by its shape to earn a star!',
      ),
    },
  },
  'scavenger-list': walk(
    { style: 'spot', ground: 'grass', things: [{ art: tex('acorn'), bin: 0 }, { art: tex('pinecone'), bin: 0 }, { art: tex('flower'), bin: 0 }], bins: [{ holder: tex('acorn'), cue: tex('pinecone'), beside: true }] },
    'Look at the pictures on your list. Tap one of those things.',
    'Your guide walks over and ticks it off. Find the next one!',
    'Find everything on your list to earn a star!',
  ),
  'color-hunt': {
    ...walk(
      { style: 'collect', ground: 'sand', things: [{ art: { art: 'thing', thing: 'ball', color: 'red' }, bin: 0 }, { art: { art: 'thing', thing: 'flag', color: 'red' }, bin: 0 }, { art: { art: 'thing', thing: 'spade', color: 'blue' }, bin: 0 }], bins: [{ holder: tex('color-bucket'), cue: { art: 'thing', thing: 'ball', color: 'red' } }] },
      'Listen for the color. Tap a red thing, and your guide walks over to get it.',
      'It goes in the bucket. Tap the next red thing!',
      'Find them all to earn a star!',
    ),
    levels: {
      2: walk(
        {
          style: 'carry',
          ground: 'sand',
          things: [{ art: { art: 'thing', thing: 'ball', color: 'red' }, bin: 0 }, { art: { art: 'thing', thing: 'spade', color: 'blue' }, bin: 1 }],
          bins: [{ holder: tex('color-bucket'), cue: { art: 'thing', thing: 'ball', color: 'red' } }, { holder: tex('color-bucket'), cue: { art: 'thing', thing: 'ball', color: 'blue' } }],
        },
        'Tap a thing. Your guide walks over and picks it up.',
        'Now tap the bucket of the same color.',
        'Sort everything by color to earn a star!',
      ),
    },
  },
  'look-find': {
    demo: 'hunt-find',
    sample: { hunt: { targetArt: 'bee', targetLabel: 'Listen for a thing, then tap it in the meadow.' } },
    steps: steps('Listen for the thing to find: the bee. Look all over the meadow.', 'Tap it! It ticks off your list. Find the next one.', 'Find them all to earn a star!'),
  },
};

const CACHE = new Map<string, TutorialSpec>();

/**
 * Get the complete animated tutorial specification (two or three steps, then the star) for any activity kind, at the level being
 * played (0-based). A level with its own way to play has its own sample; the others share the game's.
 */
export function tutorialFor(kind: ActivityKind, level = 0): TutorialSpec {
  const own = TUTORIALS[kind].levels?.[level];
  const key = own ? `${kind}:${level}` : kind;
  const cached = CACHE.get(key);
  if (cached) return cached;
  const card = gameCard(kind);
  const { demo, sample, steps: all } = own ?? TUTORIALS[kind];
  const spec: TutorialSpec = { kind, title: card.name, summary: card.does, demo, sample, steps: all };
  CACHE.set(key, spec);
  return spec;
}

/** Every sample a game has: its own, then one per level played another way. */
export function tutorialsOf(kind: ActivityKind): TutorialSpec[] {
  const levels = Object.keys(TUTORIALS[kind].levels ?? {}).map(Number);
  return [tutorialFor(kind), ...levels.map((l) => tutorialFor(kind, l))];
}

/** All activity kinds registered in GAME_LIST (used by tests to verify 100% tutorial coverage). */
export function allTutorialKinds(): ActivityKind[] {
  return Object.keys(GAME_LIST) as ActivityKind[];
}
