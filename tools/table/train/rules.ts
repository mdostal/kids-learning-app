/*
 * The rules only a train table has (16 to 19 of the report, toddler-sim-cover.md section 6.3, as
 * the design discussion rewrote them), their numbers, and how they are asked of a child's sitting.
 * The core (tools/table/core) knows none of this: it calls these through the adapter.
 */
import type { DialogTable, OwnRules, RulesTable, Sitting } from '../core/adapter';
import type { Rule } from '../core/rules';
import type { Finding, Seat } from '../core/types';
import type { TrainState } from './starts';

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
  { n: 17, asks: `The train goes somewhere: all of a laid row; a whole line (${RIDE.afterCover} squares) or more on a covered table; ${RIDE.blindRide} squares or more for ${RIDE.blindShare} in 100 blind children with ${RIDE.blindPieces} pieces.`, parts: ['rules', 'dialog'] },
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
const colsOf = (table: Seat): number => Math.max(...table.things().filter((t) => t.role === 'square').map((t) => (t.col ?? 0) + 1));

/** Rule 16: every row she pressed along is joined from end to end. */
function rows(s: Sitting<Seat>, joinsAlong: (row: number) => number): Finding[] {
  const cols = colsOf(s.table);
  const pressed = [...new Set(s.played.filter((p) => p.thing.role === 'square').map((p) => p.thing.row ?? 0))];
  const loose = pressed.map((row) => ({ row, joins: joinsAlong(row) })).filter((r) => r.joins < cols - 1);
  return loose.length ? [{ rule: 16, found: `row ${loose[0].row + 1} has ${loose[0].joins} joins of ${cols - 1}` }] : [];
}

/** Rule 17, for the two children who build on purpose: the ride after a laid row, and after a covered table. */
function goes(s: Sitting<Seat>, ride: number): Finding[] {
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
  return ride < RIDE.afterCover ? [{ rule: 17, what, found: `the ride passes ${ride} squares on a covered table`, worst: { 'squares short': RIDE.afterCover - ride }, slack: 0 }] : [];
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
    return { figure: ride, findings: [...(s.kind === 'row-layer' ? rows(s, table.joinsAlong) : []), ...goes(s, ride)] };
  },

  ofAll(kind, start, rides) {
    const far = rides.filter((r) => r >= RIDE.blindRide).length;
    const share = rides.length ? Math.round((far * 100) / rides.length) : 0;
    const notes = [{ rule: 17, text: `${kind}: the ride is ${RIDE.blindRide} squares or more for ${share} in 100; middle ${median(rides)}, longest ${Math.max(0, ...rides)}` }];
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
    out.push(...goes(s, rideLength(ride?.path)));
    if (!ride) return out;
    if (before.train === 'hidden') out.push({ rule: 18, found: 'there was track, and no train stood on the table before Go' });
    else if (before.trainAt !== ride.path[0]) out.push({ rule: 18, found: `the train stood on square ${before.trainAt} and its ride began on square ${ride.path[0]}` });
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
    if (end?.loose && !marked.has(end.path.at(-1)!)) out.push({ rule: 19, found: 'the ride ended at a loose end and nothing marked the square' });
    return out;
  },
};
