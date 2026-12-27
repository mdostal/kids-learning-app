/*
 * The train table for the table check (docs/dev.md "The table check"): the one file of the check
 * that knows this game's rules. `seat` is how a made-up child presses the rules alone: free play by
 * the press rules (src/core/lantern/trainPress.ts), a lesson by the lessons' rules as the screen
 * reaches them (src/ui/train/lessons.ts). The dialog is in dialog.ts; the rules only a train table
 * has are in rules.ts.
 */
import { journey } from '../../../src/core/lantern/train';
import { clickTogether, hands, openTable, press, tablePieces, type Hand } from '../../../src/core/lantern/trainPress';
import { Lesson } from '../../../src/ui/train/lessons';
import { RACK_NAMES, squareName } from '../../../src/ui/train/names';
import type { Action, DialogTable, TableAdapter } from '../core/adapter';
import type { Thing } from '../core/types';
import { openDialog } from './dialog';
import { trainRules, type TrainRulesTable } from './rules';
import { modeWords, NAME, saveFor, STARTS, TRAIN_NUMBERS, TRAIN_WORDS, type TrainState } from './starts';
import { joinsAlong, keptFrom, rackTags, squareOf } from './table';

/**
 * The rules alone. A press does what the screen's press does, without its clocks, its fingers and
 * its engine: no train stands on this table, so every square is a square.
 */
function seat(start: string): TrainRulesTable {
  const save = saveFor(start);
  const lesson = start === 'lesson-1' ? new Lesson(0) : start === 'lesson-2' ? new Lesson(1) : undefined;
  const table = openTable(save?.table);
  // Free play opens with Track in her hand; a lesson has nothing in hand until she picks.
  let hand: Hand = 'track';
  const board = () => lesson?.board ?? table.board;
  const held = () => (lesson ? lesson.hand : hand);
  const read = (): TrainState => ({
    open: true,
    mode: modeWords(!lesson),
    guided: !!lesson,
    tool: held() ? 'rack ' + held() : '',
    busy: false,
    moving: false,
    squares: board().tiles.map(squareOf),
    train: 'hidden',
  });
  return {
    things() {
      const b = board();
      const goal = lesson?.goal;
      const rack = (lesson ? lesson.rack : hands).map((tool): Thing => ({ id: 'rack ' + tool, role: 'tool', tags: rackTags(tool), name: RACK_NAMES[tool], asked: tool === goal?.kind }));
      const squares = b.tiles.map((_, at): Thing => ({ id: 'square ' + at, role: 'square', tags: [], name: squareName(b, at), asked: goal?.at === at, at, col: at % b.cols, row: Math.floor(at / b.cols) }));
      return [...rack, ...squares];
    },
    read,
    press(id) {
      const [role, name] = id.split(' ');
      if (role === 'rack') {
        if (lesson) lesson.hand = name as Lesson['hand'];
        else hand = name as Hand;
      } else if (lesson) lesson.press(Number(name));
      else press(table, hand, Number(name));
      return undefined;
    },
    // What GO would run: the pieces click together first when no track is two squares long.
    ride() {
      if (!lesson && (journey(table.board)?.path.length ?? 0) < 2) clickTogether(table);
      return journey(board())?.path ?? [];
    },
    joinsAlong: (row) => joinsAlong(board(), row),
    kept: () => (lesson ? null : keptFrom({ done: save?.done ?? 0, table: tablePieces(table) })),
    finished: () => !!lesson?.finished,
  };
}

const CUES = ['straight', 'curve', 'bridge', 'tunnel', 'cabin', 'switch', 'shore'];

const has = (t: DialogTable, name: string) => t.things().some((x) => x.name === name && !!x.picture);

/** What a child can do at the table, and what on screen shows it (rule 23). */
const ACTIONS: readonly Action[] = [
  { id: 'lay', how: 'press a square with a piece in hand', shown: (open) => (open('free-empty').read().tool ? 'the ring round the piece in her hand' : null) },
  {
    id: 'turn',
    how: 'take Turn from the rack and press a piece',
    shown(open) {
      const t = open('free-full');
      t.wait(1000);
      const at = t.read().squares.findIndex((q) => q.kind === 'straight');
      t.press('rack turn');
      const before = t.read().squares[at];
      t.press('square ' + at);
      return has(t, 'Turn') && t.read().squares[at].rot !== before.rot ? 'the round arrow in the rack' : null;
    },
  },
  { id: 'lift', how: 'take the Rubber from the rack and press a piece', shown: (open) => (has(open('free-empty'), 'Rubber') ? 'the rubber in the rack' : null) },
  {
    id: 'switch',
    how: 'press a switch',
    shown(open) {
      const t = open('free-full');
      const at = t.read().squares.findIndex((q) => q.kind === 'switch');
      return at >= 0 && t.read().squares[at].to !== undefined ? 'the red lever drawn on the switch' : null;
    },
  },
  { id: 'send', how: 'press GO', shown: (open) => (has(open('free-empty'), 'GO') ? 'the green triangle on the GO button' : null) },
  { id: 'rider', how: 'press Friends', shown: (open) => (has(open('free-empty'), 'Friends') ? 'the plush friend on the Friends button' : null) },
  { id: 'clear', how: 'press New table', shown: (open) => (has(open('free-empty'), 'New table') ? 'the broom on the New table button' : null) },
  { id: 'undo', how: 'press Undo', shown: (open) => (has(open('free-empty'), 'Undo') ? 'the arrow curling back on the Undo button' : null) },
  {
    id: 'change mode',
    how: 'press Cards, then a card',
    shown(open) {
      const t = open('free-empty');
      if (!has(t, 'Cards')) return null;
      t.press('bar cards');
      return ['My railway', 'Lesson 1', 'Lesson 2'].every((name) => has(t, name)) ? 'the stack of cards, and a picture card for each table' : null;
    },
  },
];

export const train: TableAdapter = {
  name: NAME,
  starts: STARTS,
  numbers: TRAIN_NUMBERS,
  words: TRAIN_WORDS,
  // The seven lesson cues and the free-play line.
  instructions: [...CUES, 'free'].map((key) => 'train.' + key),
  lineSort: (id) => (CUES.some((key) => id === 'train.' + key) ? 'a lesson cue' : id),
  actions: ACTIONS,
  own: trainRules,
  seat,
  screen: (start, { reduced }) => openDialog(start, { calm: reduced }),
};
