/*
 * The train table for the table check (docs/dev.md "The table check"): the one file of the check
 * that knows this game's rules. `seat` is how a made-up child presses the rules alone
 * (src/core/lantern/train.ts); the dialog is in dialog.ts; the rules only a train table has are in rules.ts.
 */
import { journey, pieces, TrainTable, type Piece } from '../../../src/core/lantern/train';
import type { Action, DialogTable, TableAdapter } from '../core/adapter';
import type { Thing } from '../core/types';
import { openDialog } from './dialog';
import { trainRules, type TrainRulesTable } from './rules';
import { modeWords, NAME, saveFor, STARTS, TRAIN_NUMBERS, TRAIN_WORDS, type TrainState } from './starts';
import { joinsAlong, keptSquares, rackTags, squareOf } from './table';

type Tool = Piece | 'rubber';

/**
 * The rules alone. A press does what the dialog's tap does (src/ui/train.ts `tap`), without its
 * clocks: there is no double-tap guard and no celebration here.
 */
function seat(start: string): TrainRulesTable {
  const game = new TrainTable(saveFor(start));
  // Free play always has the straight piece in hand; a lesson has none until she picks.
  let hand: Tool | undefined = game.free ? 'straight' : undefined;
  const read = (): TrainState => ({
    open: true,
    mode: modeWords(game.free),
    guided: !game.free,
    tool: hand ? 'rack ' + hand : '',
    busy: false,
    moving: false,
    squares: game.board.tiles.map(squareOf),
    train: 'hidden',
  });
  return {
    things() {
      const board = game.board;
      const tools: Tool[] = game.free ? [...pieces, 'rubber'] : [...pieces];
      const goal = game.goal;
      const rack = tools.map((tool): Thing => ({ id: 'rack ' + tool, role: 'tool', tags: rackTags(tool), name: tool, asked: tool === goal?.kind }));
      const squares = board.tiles.map((tile, at): Thing => ({ id: 'square ' + at, role: 'square', tags: [], name: `${tile?.kind ?? board.ground[at]} ${(at % board.cols) + 1} ${Math.floor(at / board.cols) + 1}`, asked: goal?.at === at, at, col: at % board.cols, row: Math.floor(at / board.cols) }));
      return [...rack, ...squares];
    },
    read,
    press(id) {
      const [role, name] = id.split(' ');
      if (role === 'rack') {
        hand = name as Tool;
        return undefined;
      }
      const at = Number(name);
      const tile = game.board.tiles[at];
      if (tile?.kind === 'switch' && hand !== 'switch' && hand !== 'rubber') {
        game.flip(at);
        return undefined;
      }
      const goal = game.goal;
      const tool = hand ?? (goal && goal.kind !== 'flip' ? goal.kind : undefined);
      if (tool === 'rubber') game.lift(at);
      else if (tool) game.place(tool, at);
      if (!game.free) hand = undefined;
      return undefined;
    },
    ride: () => journey(game.board)?.path ?? [],
    joinsAlong: (row) => joinsAlong(game.board, row),
    kept: () => (game.free ? keptSquares(game) : null),
    finished: () => game.finished,
  };
}

const CUES = ['straight', 'curve', 'bridge', 'tunnel', 'cabin', 'switch', 'shore'];

const has = (t: DialogTable, name: string) => t.things().some((x) => x.name === name && !!x.picture);

/** What a child can do at the table, and what on screen shows it (rule 23). */
const ACTIONS: readonly Action[] = [
  { id: 'lay', how: 'press a square with a piece in hand', shown: (open) => (open('free-empty').read().tool ? 'the ring round the piece in her hand' : null) },
  {
    id: 'turn',
    how: 'press a laid piece again, with the same piece in hand',
    shown(open) {
      const t = open('free-empty');
      t.wait(1000);
      t.press('square 17');
      // Long after it was laid: does a press still turn it, and does anything say so?
      t.wait(6000);
      const before = t.read().squares[17];
      t.press('square 17');
      const turned = t.read().squares[17].rot !== before.rot;
      return turned && !before.marks.includes('turn') ? null : 'the round arrow on the piece';
    },
  },
  { id: 'lift', how: 'take the rubber and press a piece', shown: (open) => (has(open('free-empty'), 'rubber') ? 'the sponge in the rack' : null) },
  {
    id: 'switch',
    how: 'press a switch',
    shown(open) {
      const t = open('free-full');
      const at = t.read().squares.findIndex((q) => q.kind === 'switch');
      return at >= 0 && t.read().squares[at].to !== undefined ? 'the red lever drawn on the switch' : null;
    },
  },
  { id: 'send', how: 'press Go', shown: (open) => (has(open('free-empty'), 'Go') ? 'the engine on the Go button' : null) },
  { id: 'rider', how: 'press Friend', shown: (open) => (has(open('free-empty'), 'Friend') ? 'the teddy on the Friend button' : null) },
  { id: 'clear', how: 'press Clear', shown: (open) => (has(open('free-empty'), 'Clear') ? 'the broom on the Clear button' : null) },
  { id: 'change mode', how: 'press Lessons, or Build', shown: (open) => (has(open('free-empty'), 'Lessons') && has(open('lesson-1'), 'Build') ? 'the clipboard, and the piece of track' : null) },
];

export const train: TableAdapter = {
  name: NAME,
  starts: STARTS,
  numbers: TRAIN_NUMBERS,
  words: TRAIN_WORDS,
  // The seven lesson cues, the free-play line and the Help line.
  instructions: [...CUES, 'free', 'help'].map((key) => 'train.' + key),
  lineSort: (id) => (CUES.some((key) => id === 'train.' + key) ? 'a lesson cue' : id),
  actions: ACTIONS,
  own: trainRules,
  seat,
  screen: (start, { reduced }) => openDialog(start, { calm: reduced }),
};
