/**
 * Skills and levels (docs/plan/activities.md sections 1 and 3). Every
 * activity kind names the skill it practices (the catalog's Skill field) and
 * how many levels it has. Level counts come from the activities' own level
 * data, so they cannot drift; activities that only know Easy and Hard have two.
 *
 * The adapting rule lives here too, as plain functions the Progress record
 * and the unit tests share.
 */

import letterLevels from '../../content/letters/levels.json';
import numberLevels from '../../content/numbers/levels.json';
import calmLevels from '../../content/calm/levels.json';
import writingLevels from '../../content/writing/levels.json';
import { CORN_LEVELS, GELT_LEVELS, HARVEST_WALK_LEVELS, LETTER_LEVELS, ORNAMENT_LEVELS, WREATH_LEVELS } from './activities/finds/holiday';
import { HUNT_LEVELS, SHELL_LEVELS, TIDE_LEVELS } from './activities/finds/shore';
import { FIREFLY_LEVELS, LEAF_LEVELS } from './activities/finds/woods';
import {
  LETTER_LEAF_LEVELS,
  RHYME_LEVELS,
  SCAVENGER_LEVELS,
  SEASON_SORT_LEVELS,
  SHAPE_WALK_LEVELS,
  SOUND_HUNT_LEVELS,
  TREASURE_LEVELS,
} from './activities/finds/walks';
import { HOUSE_LEVELS, TABLE_LEVELS, TREE_LEVELS, WINDOW_LEVELS } from './activities/maker/levels';
import { SNOW_LEVELS } from './activities/maker/steps';
import { BLOCK_HOUSE_LEVELS } from './activities/maker/house';
import { ROOM_LEVELS } from './activities/maker/room';
import { QUILT_LEVELS } from './activities/maker/quilt';
import { SEASON_LEVELS } from './activities/maker/season';
import { JIGSAW_LEVELS } from './activities/calm/jigsaw';
import { playableLevels } from './activities/letters/phonics';
import type { ActivityKind } from './worlds';

export interface SkillDef {
  /** The skill id (catalog Skill field). */
  id: string;
  /** For the grown-up's Progress page: what the child is practicing, in plain words. */
  label: string;
}

export const SKILLS: Record<string, SkillDef> = {
  'letter-names': { id: 'letter-names', label: 'Knows letter names' },
  'letter-shapes': { id: 'letter-shapes', label: 'Spots letter shapes' },
  'spell-cvc': { id: 'spell-cvc', label: 'Spells three-letter words' },
  'read-cvc': { id: 'read-cvc', label: 'Reads three-letter words' },
  'spell-words': { id: 'spell-words', label: 'Spells longer words' },
  count: { id: 'count', label: 'Counts things' },
  numerals: { id: 'numerals', label: 'Matches numbers to amounts' },
  'ten-frame': { id: 'ten-frame', label: 'Makes numbers to ten' },
  add: { id: 'add', label: 'Adds by counting on' },
  subtract: { id: 'subtract', label: 'Takes away by counting back' },
  compare: { id: 'compare', label: 'Compares amounts' },
  'one-to-one': { id: 'one-to-one', label: 'Matches one to one' },
  colors: { id: 'colors', label: 'Knows colors' },
  sorting: { id: 'sorting', label: 'Sorts things into groups' },
  size: { id: 'size', label: 'Compares sizes' },
  patterns: { id: 'patterns', label: 'Continues patterns' },
  planning: { id: 'planning', label: 'Plans a path' },
  create: { id: 'create', label: 'Makes and decorates' },
  'number-order': { id: 'number-order', label: 'Puts numbers and letters in order' },
  memory: { id: 'memory', label: 'Remembers where things are' },
  'pre-writing': { id: 'pre-writing', label: 'Controls a pencil line' },
  'print-upper': { id: 'print-upper', label: 'Writes capital letters' },
  'print-lower': { id: 'print-lower', label: 'Writes small letters' },
  'free-writing': { id: 'free-writing', label: 'Writes letters from memory' },
  'write-numerals': { id: 'write-numerals', label: 'Writes numbers' },
  'cursive-strokes': { id: 'cursive-strokes', label: 'Makes the cursive strokes' },
  'cursive-lower': { id: 'cursive-lower', label: 'Writes small cursive letters' },
  'cursive-upper': { id: 'cursive-upper', label: 'Writes cursive capitals' },
  'cursive-joins': { id: 'cursive-joins', label: 'Joins letters in cursive' },
  'letter-case': { id: 'letter-case', label: 'Matches big and little letters' },
  'letter-sounds': { id: 'letter-sounds', label: 'Knows letter sounds' },
  'initial-sound': { id: 'initial-sound', label: 'Hears the first sound in a word' },
  'alphabet-order': { id: 'alphabet-order', label: 'Knows the order of the alphabet' },
  rhyme: { id: 'rhyme', label: 'Hears words that rhyme' },
  syllables: { id: 'syllables', label: 'Claps the beats in words' },
  blending: { id: 'blending', label: 'Blends sounds into words' },
  'word-families': { id: 'word-families', label: 'Makes new words by changing one letter' },
  'sight-words': { id: 'sight-words', label: 'Reads sight words' },
  'spell-ccvc': { id: 'spell-ccvc', label: 'Spells words with blends' },
  'compound-words': { id: 'compound-words', label: 'Joins two words into one' },
  sentences: { id: 'sentences', label: 'Builds short sentences' },
  'write-words': { id: 'write-words', label: 'Writes whole words' },
  'write-name': { id: 'write-name', label: 'Writes their own name' },
  music: { id: 'music', label: 'Plays and copies tunes' },
  listening: { id: 'listening', label: 'Listens carefully to sounds' },
  rhythm: { id: 'rhythm', label: 'Keeps a beat' },
  calm: { id: 'calm', label: 'Calms down with slow breaths' },
  shapes: { id: 'shapes', label: 'Knows shapes' },
  position: { id: 'position', label: 'Follows position words' },
  symmetry: { id: 'symmetry', label: 'Makes mirror images' },
  seasons: { id: 'seasons', label: 'Knows the seasons' },
  spatial: { id: 'spatial', label: 'Fits pieces together' },
  subitize: { id: 'subitize', label: 'Sees small amounts at a glance' },
  'number-bonds': { id: 'number-bonds', label: 'Makes five and ten' },
  'number-line': { id: 'number-line', label: 'Jumps along a number line' },
  'compare-numerals': { id: 'compare-numerals', label: 'Compares numbers' },
  'skip-count': { id: 'skip-count', label: 'Skip counts' },
  money: { id: 'money', label: 'Pays and counts with coins' },
  measure: { id: 'measure', label: 'Measures length and weight' },
  explore: { id: 'explore', label: 'Finds things from a list' },
  directions: { id: 'directions', label: 'Follows a map and left and right' },
};

export interface KindDef {
  skill: keyof typeof SKILLS;
  /** How many levels the activity has (2 for Easy / Hard only). */
  levels: number;
  /** Its name for grown-ups (the catalog title). */
  name: string;
  /** A second skill it feeds (a skill can be fed by two areas: trace numbers also feeds numerals). */
  also?: keyof typeof SKILLS;
}

/** Every skill an activity kind feeds, its own first. */
export function kindSkills(kind: ActivityKind): string[] {
  const def = KINDS[kind];
  return def.also ? [def.skill, def.also] : [def.skill];
}

const L = letterLevels;
const N = numberLevels;
const C = calmLevels;
const W = writingLevels;

export const KINDS: Record<ActivityKind, KindDef> = {
  decorate: { skill: 'colors', levels: 2, name: 'Decorate the tree' },
  count: { skill: 'count', levels: 2, name: 'Count the cookies' },
  presents: { skill: 'size', levels: 2, name: 'Wrap the presents' },
  maze: { skill: 'planning', levels: 2, name: 'Sled maze' },
  coloring: { skill: 'create', levels: 2, name: 'Coloring page' },
  menorah: { skill: 'count', levels: 2, name: 'Light the menorah' },
  dreidel: { skill: 'letter-shapes', levels: 2, name: 'Spin the dreidel' },
  latkes: { skill: 'count', levels: 2, name: 'Flip the latkes' },
  'hanukkah-coloring': { skill: 'create', levels: 2, name: 'Coloring page' },
  kinara: { skill: 'count', levels: 2, name: 'Light the kinara' },
  harvest: { skill: 'sorting', levels: 2, name: 'Harvest basket' },
  pattern: { skill: 'patterns', levels: 2, name: 'Bead pattern' },
  'ornament-hunt': { skill: 'colors', levels: ORNAMENT_LEVELS.length, name: 'Ornament hunt' },
  'wreath-walk': { skill: 'count', levels: WREATH_LEVELS.length, name: 'Wreath walk' },
  'gelt-hunt': { skill: 'count', levels: GELT_LEVELS.length, name: 'Gelt hunt' },
  'dreidel-letters': { skill: 'letter-shapes', levels: LETTER_LEVELS.length, name: 'Dreidel letter hunt' },
  'harvest-walk': { skill: 'sorting', levels: HARVEST_WALK_LEVELS.length, name: 'Harvest walk' },
  'corn-for-each': { skill: 'one-to-one', levels: CORN_LEVELS.length, name: 'Corn for each child' },
  'trim-tree': { skill: 'create', levels: TREE_LEVELS.length, name: 'Trim the big tree' },
  gingerbread: { skill: 'create', levels: HOUSE_LEVELS.length, name: 'Gingerbread house' },
  'hanukkah-window': { skill: 'create', levels: WINDOW_LEVELS.length, name: 'Hanukkah window' },
  'kwanzaa-table': { skill: 'create', levels: TABLE_LEVELS.length, name: 'Kwanzaa table' },
  'snow-friend': { skill: 'size', levels: SNOW_LEVELS.length, name: 'Snow friend' },
  'sticker-scene': { skill: 'create', levels: 2, name: 'Sticker scene' },
  'find-letter': { skill: 'letter-names', levels: L['find-letter'].length, name: 'Find the letter' },
  'spin-blocks': { skill: 'spell-cvc', levels: L['spin-blocks'].length, name: 'Spinning blocks' },
  'letter-wheel': { skill: 'spell-cvc', levels: L['letter-wheel'].length, name: 'Letter wheel' },
  'picture-word': { skill: 'read-cvc', levels: L['picture-word'].length, name: 'Picture and word' },
  'missing-letter': { skill: 'spell-cvc', levels: L['missing-letter'].length, name: 'Missing letter' },
  'holiday-words': { skill: 'spell-words', levels: L['holiday-words'].length, name: 'Holiday words' },
  'letter-pairs': { skill: 'letter-case', levels: L['letter-pairs'].length, name: 'Big and little letters' },
  'letter-sounds': { skill: 'letter-sounds', levels: playableLevels('letter-sounds', L['letter-sounds'].length), name: 'Letter sounds' },
  'first-sound': { skill: 'initial-sound', levels: playableLevels('first-sound', L['first-sound'].length), name: 'First sound' },
  'abc-train': { skill: 'alphabet-order', levels: L['abc-train'].length, name: 'ABC train' },
  'rhyme-time': { skill: 'rhyme', levels: L['rhyme-time'].length, name: 'Rhyme time' },
  'syllable-clap': { skill: 'syllables', levels: L['syllable-clap'].length, name: 'Clap the beats' },
  'blend-it': { skill: 'blending', levels: playableLevels('blend-it', L['blend-it'].length), name: 'Blend it' },
  'word-family': { skill: 'word-families', levels: L['word-family'].length, name: 'Word families' },
  'sight-pop': { skill: 'sight-words', levels: L['sight-pop'].length, name: 'Sight word pop' },
  'sight-memory': { skill: 'sight-words', levels: L['sight-memory'].length, name: 'Sight word memory' },
  'big-blocks': { skill: 'spell-ccvc', levels: L['big-blocks'].length, name: 'Bigger words' },
  'compound-words': { skill: 'compound-words', levels: L['compound-words'].length, name: 'Word puzzles' },
  'sentence-builder': { skill: 'sentences', levels: L['sentence-builder'].length, name: 'Sentence builder' },
  'spelling-bee': { skill: 'spell-words', levels: L['spelling-bee'].length, name: 'Spelling bee' },
  'count-tap': { skill: 'count', levels: N['count-tap'].length, name: 'Count and tap' },
  'match-amount': { skill: 'numerals', levels: N['match-amount'].length, name: 'Match the amount' },
  'ten-frame': { skill: 'ten-frame', levels: N['ten-frame'].length, name: 'Ten-frame boats' },
  'hop-in': { skill: 'add', levels: N['hop-in'].length, name: 'Hop in' },
  'fly-away': { skill: 'subtract', levels: N['fly-away'].length, name: 'Fly away' },
  'more-or-less': { skill: 'compare', levels: N['more-or-less'].length, name: 'More or less' },
  'quick-look': { skill: 'subitize', levels: N['quick-look'].length, name: 'Quick look' },
  'make-ten': { skill: 'number-bonds', levels: N['make-ten'].length, name: 'Make five, make ten' },
  'number-line': { skill: 'number-line', levels: N['number-line'].length, name: 'Number line jumps' },
  'missing-number': { skill: 'number-order', levels: N['missing-number'].length, name: 'Missing numbers' },
  'hungry-fish': { skill: 'compare-numerals', levels: N['hungry-fish'].length, name: 'Bigger number' },
  'order-numbers': { skill: 'number-order', levels: N['order-numbers'].length, name: 'Small to big' },
  'skip-count': { skill: 'skip-count', levels: N['skip-count'].length, name: 'Skip counting' },
  'shape-hunt': { skill: 'shapes', levels: N['shape-hunt'].length, name: 'Find the shape' },
  'shape-sort': { skill: 'shapes', levels: N['shape-sort'].length, name: 'Shape sorting' },
  patterns: { skill: 'patterns', levels: N.patterns.length, name: 'What comes next?' },
  coins: { skill: 'money', levels: N.coins.length, name: 'Play coins' },
  'shop-change': { skill: 'money', levels: N['shop-change'].length, name: 'Shopkeeper' },
  measure: { skill: 'measure', levels: N.measure.length, name: 'Measuring' },
  balance: { skill: 'measure', levels: N.balance.length, name: 'Heavier or lighter' },
  'calm-coloring': { skill: 'create', levels: C.coloring.length, name: 'Tap to color' },
  'free-draw': { skill: 'create', levels: C['free-draw'].length, name: 'Free draw' },
  'calm-maze': { skill: 'planning', levels: C.mazes.length, name: 'Mazes' },
  'dot-to-dot': { skill: 'number-order', levels: C['dot-to-dot'].length, name: 'Dot to dot' },
  memory: { skill: 'memory', levels: C.memory.length, name: 'Memory match' },
  xylophone: { skill: 'music', levels: C.xylophone.length, name: 'Rainbow xylophone' },
  'sound-match': { skill: 'listening', levels: C['sound-match'].length, name: 'Sound match' },
  rhythm: { skill: 'rhythm', levels: C.rhythm.length, name: 'Rhythm drums' },
  breathing: { skill: 'calm', levels: C.breathing.length, name: 'Breathing buddy' },
  jigsaw: { skill: 'spatial', levels: JIGSAW_LEVELS.length, name: 'Jigsaw' },
  'build-house': { skill: 'shapes', also: 'position', levels: BLOCK_HOUSE_LEVELS.length, name: 'Build a house' },
  'my-room': { skill: 'create', also: 'position', levels: ROOM_LEVELS.length, name: 'My room' },
  'pattern-quilt': { skill: 'patterns', also: 'symmetry', levels: QUILT_LEVELS.length, name: 'Pattern quilt' },
  'season-tree': { skill: 'seasons', also: 'create', levels: SEASON_LEVELS.length, name: 'Seasonal hub tree' },
  'warm-up-lines': { skill: 'pre-writing', levels: W['warm-up-lines'].length, name: 'Warm-up lines' },
  'trace-shapes': { skill: 'pre-writing', levels: W['trace-shapes'].length, name: 'Trace shapes' },
  'print-upper-lines': { skill: 'print-upper', levels: W['print-upper-lines'].length, name: 'Capitals with lines' },
  'print-upper-slants': { skill: 'print-upper', levels: W['print-upper-slants'].length, name: 'Capitals with slants' },
  'print-upper-curves': { skill: 'print-upper', levels: W['print-upper-curves'].length, name: 'Capitals with curves' },
  'print-lower-c': { skill: 'print-lower', levels: W['print-lower-c'].length, name: 'Little letters: round' },
  'print-lower-down': { skill: 'print-lower', levels: W['print-lower-down'].length, name: 'Little letters: down lines' },
  'print-lower-humps': { skill: 'print-lower', levels: W['print-lower-humps'].length, name: 'Little letters: humps' },
  'print-lower-rest': { skill: 'print-lower', levels: W['print-lower-rest'].length, name: 'Little letters: the rest' },
  'letter-partners': { skill: 'letter-case', levels: W['letter-partners'].length, name: 'Letter partners' },
  'free-letters': { skill: 'free-writing', levels: W['free-letters'].length, name: 'Write it yourself' },
  'write-words': { skill: 'write-words', levels: W['write-words'].length, name: 'Write words' },
  'my-name': { skill: 'write-name', levels: W['my-name'].length, name: 'My name' },
  'greeting-card': { skill: 'free-writing', levels: W['greeting-card'].length, name: 'Greeting card' },
  'cursive-warm-up': { skill: 'cursive-strokes', levels: W['cursive-warm-up'].length, name: 'Cursive warm-up' },
  'cursive-lower-1': { skill: 'cursive-lower', levels: W['cursive-lower-1'].length, name: 'Cursive: swing-up letters' },
  'cursive-lower-2': { skill: 'cursive-lower', levels: W['cursive-lower-2'].length, name: 'Cursive: over and around letters' },
  'cursive-upper': { skill: 'cursive-upper', levels: W['cursive-upper'].length, name: 'Cursive capitals' },
  'cursive-joins': { skill: 'cursive-joins', levels: W['cursive-joins'].length, name: 'Cursive joins' },
  'firefly-numbers': { skill: 'number-order', levels: FIREFLY_LEVELS.length, name: 'Firefly numbers' },
  'leaf-sort': { skill: 'sorting', levels: LEAF_LEVELS.length, name: 'Leaf collector' },
  'shell-sort': { skill: 'size', levels: SHELL_LEVELS.length, name: 'Shell sizes' },
  'tide-pool-count': { skill: 'count', levels: TIDE_LEVELS.length, name: 'Tide pool count' },
  'color-hunt': { skill: 'colors', levels: HUNT_LEVELS.length, name: 'Color hunt' },
  'letter-leaves': { skill: 'spell-cvc', levels: LETTER_LEAF_LEVELS.length, name: 'Letter leaves' },
  'shape-walk': { skill: 'shapes', levels: SHAPE_WALK_LEVELS.length, name: 'Shape walk' },
  'rhyme-basket': { skill: 'rhyme', levels: RHYME_LEVELS.length, name: 'Rhyme basket' },
  'first-sound-hunt': { skill: 'initial-sound', levels: SOUND_HUNT_LEVELS.length, name: 'Sound hunt' },
  'scavenger-list': { skill: 'explore', levels: SCAVENGER_LEVELS.length, name: 'Scavenger hunt' },
  'season-sort': { skill: 'seasons', levels: SEASON_SORT_LEVELS.length, name: 'Four seasons' },
  'treasure-map': { skill: 'directions', levels: TREASURE_LEVELS.length, name: 'Treasure map' },
  'trace-numbers': { skill: 'write-numerals', also: 'numerals', levels: W['trace-numbers'].length, name: 'Trace numbers' },
};

/** How a round went: right first time, right after the spoken hint, or it needed the glow. */
export type RoundResult = 'first' | 'hint' | 'glow';
export const ROUND_RESULTS: readonly RoundResult[] = ['first', 'hint', 'glow'];

/** The skill record keeps this many rounds per activity. */
export const KEEP_ROUNDS = 10;
/** The rule looks at the last five. */
export const WINDOW = 5;

export type Band = 'a' | 'b' | 'c';
export const BANDS: readonly Band[] = ['a', 'b', 'c'];

/** Band A starts at the lowest level, C at the highest, B in the middle (rounded down). */
export function bandLevel(band: Band, levels: number): number {
  if (levels <= 1) return 0;
  if (band === 'a') return 0;
  if (band === 'c') return levels - 1;
  return Math.floor((levels - 1) / 2);
}

/**
 * After a round (plan section 3): up when 4 of the last 5 were right first
 * time and there is a higher level; down when 3 of the last 5 needed the glow.
 * `rounds` are oldest first and only count rounds played at the current level.
 */
export function adapt(rounds: readonly RoundResult[], level: number, levels: number): 'up' | 'down' | null {
  const last = rounds.slice(-WINDOW);
  if (last.filter((r) => r === 'first').length >= 4 && level < levels - 1) return 'up';
  if (last.filter((r) => r === 'glow').length >= 3 && level > 0) return 'down';
  return null;
}

/** A level in words for grown-ups (no numbers on the child's screens; this is the grown-up page). */
export function levelWords(level: number, levels: number): string {
  if (levels <= 1) return 'one level';
  if (level >= levels - 1) return `top level (${level + 1} of ${levels})`;
  if (level === 0) return `first level (1 of ${levels})`;
  return `level ${level + 1} of ${levels}`;
}
