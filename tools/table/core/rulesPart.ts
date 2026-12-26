/*
 * The rules part of the table check: made-up children on the game's rules alone, with no page and
 * no clock (docs/dev.md "The table check"). It asks whether what a child builds joins up, whether
 * the train goes anywhere on it, and whether it is kept.
 */
import type { TableAdapter } from './adapter';
import { CHILDREN, makeChild, type ChildKind } from './children';
import { pieceCount, rideLength, sameSquares, sit } from './judge';
import { mixSeed, seeded } from './rng';
import type { Failure, Note } from './types';

export interface PartResult {
  failures: Failure[];
  notes: Note[];
  /** How many sittings were played. */
  sittings: number;
  ms: number;
}

/** A failure met by some of the children: the line carries the first of them and how many there were. */
export class Tally {
  private readonly lines = new Map<string, { line: Failure; n: number }>();
  add(line: Failure): void {
    const key = [line.part, line.rule, line.who, line.where, line.what ?? ''].join('|');
    const have = this.lines.get(key);
    if (have) have.n++;
    else this.lines.set(key, { line, n: 1 });
  }
  /** `of`: how many children of that kind played in each state. */
  list(of?: number): Failure[] {
    return [...this.lines.values()].map(({ line, n }) => ({ ...line, found: `${n}${of ? ` of ${of}` : ''} ${n === 1 && !of ? 'child' : 'children'}; child ${line.seed}: ${line.found}` }));
  }
}

const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

export function runRulesPart(adapter: TableAdapter, opts: { children?: number; seed?: number } = {}): PartResult {
  const started = Date.now();
  const n = opts.children ?? 300;
  const run = opts.seed ?? 1;
  const N = adapter.numbers;
  const tally = new Tally();
  const failures: Failure[] = [];
  const notes: Note[] = [];
  let sittings = 0;

  for (const start of adapter.starts) {
    const where = start.id;
    for (const kind of CHILDREN) {
      // The row layer and the coverer build on a table with nothing on it.
      if ((kind === 'row-layer' || kind === 'coverer') && !(start.mode === 'free' && start.empty)) continue;
      // On the rules a lesson is only played for the report of rule 21, which is about the table tapper.
      if (start.mode === 'lesson' && kind !== 'table-tapper') continue;
      const fail = (rule: number | string, seed: number, found: string, what?: string) => tally.add({ part: 'rules', rule, who: kind, where, what, seed, found });
      const rides: number[] = [];
      const finishedIn: number[] = [];
      for (let child = 1; child <= n; child++) {
        const table = adapter.rules(where);
        const rng = seeded(mixSeed(run, adapter.name, where, kind, child));
        // A lesson is played until it is done (the report of rule 21); the blind child until she has her pieces.
        const presses = start.mode === 'lesson' ? 600 : kind === 'blind' ? 400 : N.leaveAfter;
        const she = makeChild(kind as ChildKind, rng, presses);
        const until = start.mode === 'lesson' ? () => table.finished() : kind === 'blind' && start.empty ? (s: Parameters<typeof pieceCount>[0]) => pieceCount(s) >= N.blindPieces : undefined;
        const played = sit(table, (things, state) => she.next(things, state), { everyMs: 0, until });
        sittings++;
        const state = table.read();

        if (start.mode === 'lesson') {
          if (table.finished()) finishedIn.push(played.length);
          continue;
        }
        const kept = table.kept();
        if (kept && !sameSquares(kept, state.squares)) fail(27, child, 'the table opened again does not hold the same pieces');
        const ride = rideLength(table.ride());
        rides.push(ride);
        if (kind === 'row-layer') {
          const cols = Math.max(...table.things().filter((t) => t.role === 'square').map((t) => (t.col ?? 0) + 1));
          const rows = [...new Set(played.filter((p) => p.thing.role === 'square').map((p) => p.thing.row ?? 0))];
          const loose = rows.map((row) => ({ row, joins: table.joinsAlong(row) })).filter((r) => r.joins < cols - 1);
          if (loose.length) fail(16, child, `row ${loose[0].row + 1} has ${loose[0].joins} joins of ${cols - 1}`);
          if (ride < cols) fail(17, child, `the ride passes ${ride} squares of a row of ${cols}`);
        }
        if (kind === 'coverer' && ride < N.rideAfterCover) fail(17, child, `the ride passes ${ride} squares on a covered table`, she.chose && `covered in ${she.chose}`);
      }

      if (start.mode === 'lesson') {
        if (kind === 'table-tapper') {
          notes.push({ part: 'rules', rule: 21, where, text: `${finishedIn.length} of ${n} table tappers finished it without touching the rack; presses needed: least ${Math.min(...finishedIn)}, middle ${median(finishedIn)}, most ${Math.max(...finishedIn)}` });
        }
        continue;
      }
      const far = rides.filter((r) => r >= N.blindRide).length;
      const share = Math.round((far * 100) / n);
      if (kind === 'blind' && start.empty && share < N.blindShare) {
        failures.push({ part: 'rules', rule: 17, who: kind, where, seed: rides.findIndex((r) => r < N.blindRide) + 1, found: `${share} in 100 blind children with ${N.blindPieces} pieces had a ride of ${N.blindRide} squares or more; the rule asks ${N.blindShare}` });
      }
      notes.push({ part: 'rules', rule: 17, where, text: `${kind}: the ride is ${N.blindRide} squares or more for ${share} in 100; middle ${median(rides)}, longest ${Math.max(...rides)}` });
    }
  }
  failures.push(...tally.list(n));
  return { failures, notes, sittings, ms: Date.now() - started };
}
