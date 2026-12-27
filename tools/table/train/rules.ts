/*
 * The rules only a train table has (16 to 19 of the report, toddler-sim-cover.md section 6.3, as
 * the design discussion rewrote them), their numbers, and how they are asked of a child's sitting.
 * The core (tools/table/core) knows none of this: it calls these through the adapter.
 */
import type { DialogTable, OwnRules, RulesTable, Sitting } from '../core/adapter';
import type { Rule } from '../core/rules';
import type { Finding, Seat } from '../core/types';
import type { TrainState } from './starts';
import { boardOf, joinsAlong, joinsOf, oneTrack } from './table';

/** The numbers of rule 17. */
export const RIDE = {
  /** A ride after a covered table passes a whole line: as many squares as the table is wide. */
  afterCover: 8,
  /** The blind child's pieces, the ride she should get, and how many in 100 should get it. */
  blindPieces: 16,
  blindRide: 3,
  blindShare: 75,
  /** How many blind children play: enough that the share in 100 is the same whichever children are made up (300 gave 66 to 79). */
  blindChildren: 2000,
  /** How far below the listed share a run may fall before it is called worse, in 100. */
  shareSlack: 5,
  /** The longest a ride is waited for before it is called endless (a loop is stopped by the next press). */
  waitMs: 60_000,
};

export const TRAIN_RULES: readonly Rule[] = [
  { n: 16, asks: 'A row makes a line: pieces pressed along any row join end to end. No fixed piece stands on the mat.', parts: ['rules', 'dialog'] },
  { n: 17, asks: `The train goes somewhere: all of a laid row; a whole line (${RIDE.afterCover} squares) or more on a covered table (a whole column when it is covered column by column in a piece that only runs straight); ${RIDE.blindRide} squares or more for ${RIDE.blindShare} in 100 blind children with ${RIDE.blindPieces} pieces.`, parts: ['rules', 'dialog'] },
  { n: 18, asks: 'The start is shown before the press: when there is track, the train stands where its ride will begin.', parts: ['dialog'] },
  { n: 19, asks: 'A stop is shown where it happens: when a ride ends at a loose end, that square is marked.', parts: ['dialog'] },
];

/** What the train's seats add to the core's. */
export interface TrainRulesTable extends RulesTable {
  /** The squares the train would pass if it were sent now ([] when there is no train to send). */
  ride(): number[];
  /** How many joins there are between the squares of a row. */
  joinsAlong(row: number): number;
}
export interface TrainDialogTable extends DialogTable {
  joinsAlong(row: number): number;
}

/** How many different squares a ride passes. */
export const rideLength = (path: readonly number[] | undefined): number => new Set(path ?? []).size;
const median = (xs: readonly number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
/**
 * Ruling R25 (design discussion, section 11): the pieces that only run straight. A table covered in one
 * of them column by column is upright lines side by side that nothing joins, so a whole line there is a column.
 */
const FIXED: ReadonlySet<string> = new Set(['bridge', 'tunnel', 'chime']);
/**
 * Ruling R26 (docs/decisions.md, story tt-06), asked of the real train only: a switch as it is laid is set
 * straight on. Laid down a column, five of them are an upright line too, and the train, which stands on
 * her first two pieces and stays there while she builds on (story tt-06, AC3), rides that whole column
 * there and back. It goes further when she flips one. Covered in any other order it is asked for 8.
 */
const FIXED_FOR_THE_TRAIN: ReadonlySet<string> = new Set([...FIXED, 'switch']);
const rowsOf = (table: Seat): number => Math.max(...table.things().filter((t) => t.role === 'square').map((t) => (t.row ?? 0) + 1));
const colsOf = (table: Seat): number => Math.max(...table.things().filter((t) => t.role === 'square').map((t) => (t.col ?? 0) + 1));

/** The squares of a row. */
const rowOf = (row: number, cols: number): number[] => Array.from({ length: cols }, (_, col) => row * cols + col);

/**
 * Ruling R24 (design discussion, section 11): was this row tapped between two rows that are
 * separate lines? Read off the table as it lay before her first press on the row: the row was
 * empty, the row directly above and the row directly below were each a whole joined line, and the
 * two were not joined to each other.
 */
function tappedBetween(s: Sitting<Seat>, row: number, cols: number): boolean {
  const first = s.played.find((p) => p.thing.role === 'square' && p.thing.row === row);
  if (!first) return false;
  const squares = first.before.squares;
  const rows = squares.length / cols;
  if (row < 1 || row > rows - 2 || rowOf(row, cols).some((at) => squares[at].kind)) return false;
  const board = boardOf(squares, cols);
  const [above, below] = [rowOf(row - 1, cols), rowOf(row + 1, cols)];
  return joinsAlong(board, row - 1) === cols - 1 && joinsAlong(board, row + 1) === cols - 1 && !oneTrack(board, [...above, ...below]);
}

/** Ruling R24's rows met on the rules alone since the last print, and how many of them had every join: printed, never asserted. */
const between = { rows: 0, whole: 0 };

/**
 * Rule 16: every row she pressed along is joined from end to end.
 *
 * One sort of row may have a join less (ruling R24): a row tapped between two rows that are separate
 * lines. Its first piece may stand upright and join the two rows' ends, and then the row is not
 * joined at its first square. Such a row that is short of a join is asked what R24 promises
 * instead: no piece of the row joins nothing, and every piece of it is on one track together with
 * the two rows it lies between. `count`: add such rows to the printed figure.
 */
function rows(s: Sitting<Seat>, joins: (row: number) => number, count = false): Finding[] {
  const cols = colsOf(s.table);
  const pressed = [...new Set(s.played.filter((p) => p.thing.role === 'square').map((p) => p.thing.row ?? 0))];
  const now = boardOf(s.table.read().squares, cols);
  for (const row of pressed) {
    const got = joins(row);
    const r24 = tappedBetween(s, row, cols);
    if (r24 && count) {
      between.rows++;
      if (got === cols - 1) between.whole++;
    }
    // A row with every join is a line, wherever it was tapped.
    if (got === cols - 1) continue;
    if (!r24) return [{ rule: 16, found: `row ${row + 1} has ${got} joins of ${cols - 1}` }];
    const alone = rowOf(row, cols).find((at) => joinsOf(now, at) === 0);
    if (alone !== undefined) return [{ rule: 16, found: `row ${row + 1} was tapped between two rows that are separate lines (ruling R24), and its piece on square ${alone} joins nothing` }];
    if (!oneTrack(now, [...rowOf(row - 1, cols), ...rowOf(row, cols), ...rowOf(row + 1, cols)])) {
      return [{ rule: 16, found: `row ${row + 1} was tapped between two rows that are separate lines (ruling R24), has ${got} joins of ${cols - 1}, and is not one track with the rows above and below it` }];
    }
  }
  return [];
}

/** Rule 17, for the two children who build on purpose: the ride after a laid row, and after a covered table. */
function goes(s: Sitting<Seat>, ride: number, fixed = FIXED): Finding[] {
  if (s.kind === 'row-layer') {
    const cols = colsOf(s.table);
    return ride < cols ? [{ rule: 17, found: `the ride passes ${ride} squares of a row of ${cols}` }] : [];
  }
  if (s.kind !== 'coverer' || !s.chose) return [];
  // One line for each piece and each way of covering: a second way falling short must not hide behind the first.
  const what = `covered in ${s.chose}${s.how ? ', ' + s.how : ''}`;
  // A coverer who could not take her piece covered the table in something else: the question was not asked.
  if (s.played[0]?.after.tool !== s.chose) return [{ rule: 17, what, unasked: true, found: `not asked: she pressed ${s.chose} and it was not in her hand` }];
  // A press on a square that got no answer at all left a hole she did not mean. The ride on a table with a hole
  // says nothing about a covered one, so a listed line must not read as fixed. (The dead press itself is rule 11's.)
  const hole = s.played.find((p) => p.thing.role === 'square' && p.answer && !p.answer.seen && !p.answer.tone && !p.answer.words.length);
  if (hole) return [{ rule: 17, what, unasked: true, found: `not asked: her press on ${hole.thing.id} got no answer, so the table was not covered` }];
  const line = Math.min(RIDE.afterCover, s.how === 'by columns' && fixed.has(s.chose.replace(/^rack /, '')) ? rowsOf(s.table) : Infinity);
  return ride < line ? [{ rule: 17, what, found: `the ride passes ${ride} squares on a covered table, of a line of ${line}`, worst: { 'squares short': line - ride }, slack: 0 }] : [];
}

export const trainRules: OwnRules = {
  rules: TRAIN_RULES,

  plays(kind, start) {
    if (kind !== 'blind') return undefined;
    // The blind child plays until she has her pieces down (rule 17), where she begins with none.
    return start.empty ? { children: RIDE.blindChildren, presses: 400, until: (state) => state.squares.filter((q) => q.kind).length >= RIDE.blindPieces } : { presses: 400 };
  },

  onRules(s) {
    const table = s.table as TrainRulesTable;
    const ride = rideLength(table.ride());
    return { figure: ride, findings: [...(s.kind === 'row-layer' ? rows(s, table.joinsAlong, true) : []), ...goes(s, ride)] };
  },

  ofAll(kind, start, rides) {
    const far = rides.filter((r) => r >= RIDE.blindRide).length;
    const share = rides.length ? Math.round((far * 100) / rides.length) : 0;
    const notes: { rule: number | string; text: string }[] = [{ rule: 17, text: `${kind}: the ride is ${RIDE.blindRide} squares or more for ${share} in 100; middle ${median(rides)}, longest ${Math.max(0, ...rides)}` }];
    if (kind === 'row-layer') {
      // Ruling R24's rows: how many there were, and how many had every join all the same. A change in either is seen here.
      notes.push({ rule: 16, text: `row-layer: ${between.rows} rows were tapped between two rows that are separate lines (ruling R24) by ${rides.length} children; ${between.whole} of those rows had all their joins` });
      between.rows = between.whole = 0;
    }
    if (kind !== 'blind' || !start.empty || share >= RIDE.blindShare) return { findings: [], notes };
    const short = rides.findIndex((r) => r < RIDE.blindRide) + 1;
    const found = `${share} in 100 of ${rides.length} blind children with ${RIDE.blindPieces} pieces had a ride of ${RIDE.blindRide} squares or more; the rule asks ${RIDE.blindShare}. Child ${short} is one whose ride was shorter`;
    return { findings: [{ rule: 17, found, child: short, worst: { [`short of ${RIDE.blindShare} in 100`]: RIDE.blindShare - share }, slack: RIDE.shareSlack }], notes };
  },

  onDialog(s) {
    const table = s.table as TrainDialogTable;
    const out: Finding[] = s.kind === 'row-layer' ? rows(s, table.joinsAlong) : [];
    const last = s.played.at(-1);
    if (!last?.thing.tags.includes('go') || (s.kind !== 'row-layer' && s.kind !== 'coverer')) return out;
    const [before, after] = [last.before as TrainState, last.after as TrainState];
    const ride = after.ride;
    out.push(...goes(s, rideLength(ride?.path), FIXED_FOR_THE_TRAIN));
    // No train ran: where it would have begun and where it stopped were not asked of her.
    if (!ride) return [...out, { rule: 18, unasked: true, found: 'not asked: no train ran after her last press' }, { rule: 19, unasked: true, found: 'not asked: no train ran after her last press' }];
    if (before.train === 'hidden') out.push({ rule: 18, found: 'there was track, and no train stood on the table before Go' });
    else if (before.trainAt !== ride.path[0]) out.push({ rule: 18, found: `the train stood on square ${before.trainAt} and its ride began on square ${ride.path[0]}` });
    // Asked, and she passed: said aloud, because other children of the same line may not have been asked.
    else out.push({ rule: 18, passed: true, found: `the train stood on square ${before.trainAt}, where its ride began` });
    // Watch the ride to its end, and a second more, for a mark where it stops.
    const marked = new Set<number>();
    const read = () => table.read() as TrainState;
    const watch = () => read().squares.forEach((q, i) => q.marks.includes('end') && marked.add(i));
    for (let ms = 0; ms < RIDE.waitMs && read().train === 'running'; ms += 100) {
      table.wait(100);
      watch();
    }
    for (let ms = 0; ms < 1000; ms += 100) {
      table.wait(100);
      watch();
    }
    const end = read().ride;
    // Rule 19 is about a ride that ends at a loose end. A ride that ends anywhere else has not asked it:
    // a run in which no child's ride ends at one says nothing about a listed line, and must not read as fixed.
    if (!end?.loose) out.push({ rule: 19, unasked: true, found: 'not asked: her ride did not end at a loose end' });
    else if (!marked.has(end.path.at(-1)!)) out.push({ rule: 19, found: 'the ride ended at a loose end and nothing marked the square' });
    else out.push({ rule: 19, passed: true, found: 'the ride ended at a loose end and the square was marked' });
    return out;
  },
};
