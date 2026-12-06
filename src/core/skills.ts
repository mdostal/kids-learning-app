/**
 * Skills and levels (docs/plan/activities.md sections 1 and 3). Every
 * activity kind practises a skill (named in the list of games,
 * content/lines/games.json) and has a number of levels. Level counts come
 * from the activities' own level data, so they cannot drift; activities that only know Easy and Hard have two.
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
import { gameSkills } from './gameList';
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

/**
 * An activity kind's levels. Its skill (and a second one it feeds: trace
 * numbers also feeds numerals) and its name live in the one list of games,
 * content/lines/games.json (src/core/gameList.ts).
 */
export interface KindDef {
  /** How many levels the activity has (2 for Easy / Hard only). */
  levels: number;
}

/** Every skill an activity kind feeds, its own first (from the list of games). */
export function kindSkills(kind: ActivityKind): string[] {
  return gameSkills(kind);
}

const L = letterLevels;
const N = numberLevels;
const C = calmLevels;
const W = writingLevels;

export const KINDS: Record<ActivityKind, KindDef> = {
  decorate: { levels: 2 },
  count: { levels: 2 },
  presents: { levels: 2 },
  maze: { levels: 2 },
  coloring: { levels: 2 },
  menorah: { levels: 2 },
  dreidel: { levels: 2 },
  latkes: { levels: 2 },
  'hanukkah-coloring': { levels: 2 },
  kinara: { levels: 2 },
  harvest: { levels: 2 },
  pattern: { levels: 2 },
  'ornament-hunt': { levels: ORNAMENT_LEVELS.length },
  'wreath-walk': { levels: WREATH_LEVELS.length },
  'gelt-hunt': { levels: GELT_LEVELS.length },
  'dreidel-letters': { levels: LETTER_LEVELS.length },
  'harvest-walk': { levels: HARVEST_WALK_LEVELS.length },
  'corn-for-each': { levels: CORN_LEVELS.length },
  'trim-tree': { levels: TREE_LEVELS.length },
  gingerbread: { levels: HOUSE_LEVELS.length },
  'hanukkah-window': { levels: WINDOW_LEVELS.length },
  'kwanzaa-table': { levels: TABLE_LEVELS.length },
  'snow-friend': { levels: SNOW_LEVELS.length },
  'sticker-scene': { levels: 2 },
  'find-letter': { levels: L['find-letter'].length },
  'spin-blocks': { levels: L['spin-blocks'].length },
  'letter-wheel': { levels: L['letter-wheel'].length },
  'picture-word': { levels: L['picture-word'].length },
  'missing-letter': { levels: L['missing-letter'].length },
  'holiday-words': { levels: L['holiday-words'].length },
  'letter-pairs': { levels: L['letter-pairs'].length },
  'letter-sounds': { levels: playableLevels('letter-sounds', L['letter-sounds'].length) },
  'first-sound': { levels: playableLevels('first-sound', L['first-sound'].length) },
  'abc-train': { levels: L['abc-train'].length },
  'rhyme-time': { levels: L['rhyme-time'].length },
  'syllable-clap': { levels: L['syllable-clap'].length },
  'blend-it': { levels: playableLevels('blend-it', L['blend-it'].length) },
  'word-family': { levels: L['word-family'].length },
  'sight-pop': { levels: L['sight-pop'].length },
  'sight-memory': { levels: L['sight-memory'].length },
  'big-blocks': { levels: L['big-blocks'].length },
  'compound-words': { levels: L['compound-words'].length },
  'sentence-builder': { levels: L['sentence-builder'].length },
  'spelling-bee': { levels: L['spelling-bee'].length },
  'count-tap': { levels: N['count-tap'].length },
  'match-amount': { levels: N['match-amount'].length },
  'ten-frame': { levels: N['ten-frame'].length },
  'hop-in': { levels: N['hop-in'].length },
  'fly-away': { levels: N['fly-away'].length },
  'more-or-less': { levels: N['more-or-less'].length },
  'quick-look': { levels: N['quick-look'].length },
  'make-ten': { levels: N['make-ten'].length },
  'number-line': { levels: N['number-line'].length },
  'missing-number': { levels: N['missing-number'].length },
  'hungry-fish': { levels: N['hungry-fish'].length },
  'order-numbers': { levels: N['order-numbers'].length },
  'skip-count': { levels: N['skip-count'].length },
  'shape-hunt': { levels: N['shape-hunt'].length },
  'shape-sort': { levels: N['shape-sort'].length },
  patterns: { levels: N.patterns.length },
  coins: { levels: N.coins.length },
  'shop-change': { levels: N['shop-change'].length },
  measure: { levels: N.measure.length },
  balance: { levels: N.balance.length },
  'calm-coloring': { levels: C.coloring.length },
  'free-draw': { levels: C['free-draw'].length },
  'calm-maze': { levels: C.mazes.length },
  'dot-to-dot': { levels: C['dot-to-dot'].length },
  memory: { levels: C.memory.length },
  xylophone: { levels: C.xylophone.length },
  'sound-match': { levels: C['sound-match'].length },
  rhythm: { levels: C.rhythm.length },
  breathing: { levels: C.breathing.length },
  jigsaw: { levels: JIGSAW_LEVELS.length },
  'build-house': { levels: BLOCK_HOUSE_LEVELS.length },
  'my-room': { levels: ROOM_LEVELS.length },
  'pattern-quilt': { levels: QUILT_LEVELS.length },
  'season-tree': { levels: SEASON_LEVELS.length },
  'warm-up-lines': { levels: W['warm-up-lines'].length },
  'trace-shapes': { levels: W['trace-shapes'].length },
  'print-upper-lines': { levels: W['print-upper-lines'].length },
  'print-upper-slants': { levels: W['print-upper-slants'].length },
  'print-upper-curves': { levels: W['print-upper-curves'].length },
  'print-lower-c': { levels: W['print-lower-c'].length },
  'print-lower-down': { levels: W['print-lower-down'].length },
  'print-lower-humps': { levels: W['print-lower-humps'].length },
  'print-lower-rest': { levels: W['print-lower-rest'].length },
  'letter-partners': { levels: W['letter-partners'].length },
  'free-letters': { levels: W['free-letters'].length },
  'write-words': { levels: W['write-words'].length },
  'my-name': { levels: W['my-name'].length },
  'greeting-card': { levels: W['greeting-card'].length },
  'cursive-warm-up': { levels: W['cursive-warm-up'].length },
  'cursive-lower-1': { levels: W['cursive-lower-1'].length },
  'cursive-lower-2': { levels: W['cursive-lower-2'].length },
  'cursive-upper': { levels: W['cursive-upper'].length },
  'cursive-joins': { levels: W['cursive-joins'].length },
  'firefly-numbers': { levels: FIREFLY_LEVELS.length },
  'leaf-sort': { levels: LEAF_LEVELS.length },
  'shell-sort': { levels: SHELL_LEVELS.length },
  'tide-pool-count': { levels: TIDE_LEVELS.length },
  'color-hunt': { levels: HUNT_LEVELS.length },
  'letter-leaves': { levels: LETTER_LEAF_LEVELS.length },
  'shape-walk': { levels: SHAPE_WALK_LEVELS.length },
  'rhyme-basket': { levels: RHYME_LEVELS.length },
  'first-sound-hunt': { levels: SOUND_HUNT_LEVELS.length },
  'scavenger-list': { levels: SCAVENGER_LEVELS.length },
  'season-sort': { levels: SEASON_SORT_LEVELS.length },
  'treasure-map': { levels: TREASURE_LEVELS.length },
  'trace-numbers': { levels: W['trace-numbers'].length },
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
