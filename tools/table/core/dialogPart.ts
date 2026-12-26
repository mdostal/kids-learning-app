/*
 * The dialog part of the table check: the same made-up children, by clicks on the real dialog in a
 * bare page, on a clock that moves only when told (docs/dev.md "The table check"). It asks what is
 * said and how often, whether every press is answered, whether she can leave, and what a button
 * shows. Everything is played twice, with Calm Mode off and on.
 */
import type { DialogTable, TableAdapter } from './adapter';
import { CHILDREN, makeChild } from './children';
import { cutsItself, deadPresses, deadStretch, heardInFull, pieceCount, rideLength, sameSquares, sit, soundNotSentence, soundOnly, tooOften, type Finding } from './judge';
import { mixSeed, seeded } from './rng';
import { Tally, type PartResult } from './rulesPart';
import { keyOf, type Failure, type Thing } from './types';

/** How long a five-minute blind sitting is, in presses, at one press a second (rule 26). */
const FIVE_MINUTES = 300;
/** A lesson takes the table tapper about ninety presses; this lets most of them see what comes after it. */
const LESSON_PRESSES = 160;
/** The longest a ride is waited for before it is called endless (a loop is stopped by the next press). */
const RIDE_WAIT_MS = 60_000;

/**
 * `children`: how many of each kind play in each state (default 3: a click on a bare page costs about a
 * thousand times a press on the rules). `calmChildren`: how many of them play again with Calm Mode on.
 */
export function runDialogPart(adapter: TableAdapter, opts: { children?: number; calmChildren?: number; seed?: number } = {}): PartResult {
  // The real clock, kept before any fake one stands in for it.
  const clock = Date.now.bind(Date);
  const started = clock();
  const most = opts.children ?? 3;
  const run = opts.seed ?? 1;
  const N = adapter.numbers;
  let sittings = 0;

  const once = (calm: boolean, n: number): Failure[] => {
    const tally = new Tally();
    const lines: Failure[] = [];
    /** Each picture seen on a button, and the buttons that showed it. */
    const pictures = new Map<string, Map<string, string>>();
    const nameless = new Map<string, string>();
    const doubles = new Map<string, string>();
    const look = (where: string) => (things: readonly Thing[]) => {
      const names = new Map<string, string>();
      for (const t of things) {
        if (!t.name) nameless.set(t.id, where);
        else if (names.has(t.name) && !doubles.has(t.name)) doubles.set(t.name, `${where}: ${names.get(t.name)} and ${t.id} are both called "${t.name}"`);
        names.set(t.name, t.id);
        if (t.picture) pictures.set(t.picture, (pictures.get(t.picture) ?? new Map()).set(t.id, t.name));
      }
    };

    for (const start of adapter.starts) {
      const where = start.id;
      for (const kind of CHILDREN) {
        if ((kind === 'row-layer' || kind === 'coverer') && !(start.mode === 'free' && start.empty)) continue;
        for (let child = 1; child <= n; child++) {
          // A finding that is not about the state she began in says in its words where she began.
          const add = (f: Finding) => tally.add({ part: 'dialog', who: kind, seed: child, ...f, where: f.where ?? where, found: f.where ? `began in ${where}; ${f.found}` : f.found });
          const table = adapter.dialog(where, { calm });
          try {
            // The first blind child in each state plays five minutes (rule 26); the rest play rule 2's sixty presses.
            const presses = kind === 'blind' ? (child === 1 ? FIVE_MINUTES : N.leaveAfter) : start.mode === 'lesson' ? LESSON_PRESSES : N.leaveAfter;
            // The same seed as on the rules: the same child.
            const she = makeChild(kind, seeded(mixSeed(run, adapter.name, where, kind, child)), presses);
            // She looks at the table for a moment before her first press.
            table.wait(N.everyMs);
            const played = sit(table, (things, state) => she.next(things, state), { everyMs: N.everyMs, onThings: look(where) });
            sittings++;

            const last = played.at(-1);
            if (last?.thing.tags.includes('go') && (kind === 'row-layer' || kind === 'coverer')) {
              const ride = last.after.ride;
              const length = rideLength(ride?.path);
              const cols = Math.max(...table.things().filter((t) => t.role === 'square').map((t) => (t.col ?? 0) + 1));
              if (kind === 'row-layer' && length < cols) add({ rule: 17, found: `the ride passes ${length} squares of a row of ${cols}` });
              if (kind === 'coverer' && length < N.rideAfterCover) add({ rule: 17, what: she.chose && `covered in ${she.chose}`, found: `the ride passes ${length} squares on a covered table` });
              if (ride) {
                if (last.before.train === 'hidden') add({ rule: 18, found: 'there was track, and no train stood on the table before Go' });
                else if (last.before.trainAt !== ride.path[0]) add({ rule: 18, found: `the train stood on square ${last.before.trainAt} and its ride began on square ${ride.path[0]}` });
                // Watch the ride to its end, and a second more, for a mark where it stops.
                const marked = new Set<number>();
                const watch = () => table.read().squares.forEach((q, i) => q.marks.includes('end') && marked.add(i));
                for (let ms = 0; ms < RIDE_WAIT_MS && table.read().train === 'running'; ms += 100) {
                  table.wait(100);
                  watch();
                }
                for (let ms = 0; ms < 1000; ms += 100) {
                  table.wait(100);
                  watch();
                }
                const end = table.read().ride;
                if (end?.loose && !marked.has(end.path.at(-1)!)) add({ rule: 19, found: `the ride ended at a loose end on square ${end.path.at(-1)} and nothing marked the square` });
              }
            }
            if (kind === 'row-layer') {
              const cols = Math.max(...table.things().filter((t) => t.role === 'square').map((t) => (t.col ?? 0) + 1));
              const rows = [...new Set(played.filter((p) => p.thing.role === 'square').map((p) => p.thing.row ?? 0))];
              const loose = rows.map((row) => ({ row, joins: table.joinsAlong(row) })).filter((r) => r.joins < cols - 1);
              if (loose.length) add({ rule: 16, found: `row ${loose[0].row + 1} has ${loose[0].joins} joins of ${cols - 1}` });
            }

            const said = table.speech();
            for (const f of [
              ...deadStretch(played, N.deadMs),
              ...deadPresses(played),
              ...soundOnly(played),
              ...soundNotSentence(played),
              ...tooOften(said, N.speechWindowMs, N.speechMost, adapter.lineSort),
              ...heardInFull(said, adapter.instructions, adapter.lineSort),
              ...cutsItself(said, played.map((p) => p.at), N.cutGapMs),
            ]) add(f);

            const state = table.read();
            const kept = state.open ? table.kept() : null;
            if (kept && !sameSquares(kept, state.squares)) add({ rule: 27, found: 'the table opened again does not hold the same pieces' });

            // Rule 2: one press of the button that leaves.
            const leave = table.things().find((t) => t.role === 'leave');
            if (!leave) add({ rule: 2, found: 'there is no button that leaves' });
            else {
              table.press(leave.id);
              table.wait(N.leaveWithinMs);
              if (table.read().open) add({ rule: 2, found: `after ${played.length} presses, one press of ${leave.name} did not close it within ${N.leaveWithinMs / 1000} s` });
            }
            const errors = table.errors();
            if (errors.length) add({ rule: 26, found: `${errors.length} page errors in ${Math.round(table.now() / 1000)} s of play; the first: ${errors[0]}` });
          } finally {
            table.dispose();
          }
        }
      }

      // The fixed probes: one gesture each, asked in the states where it means something.
      const probe = (who: string, f: Finding) => lines.push({ part: 'dialog', who, where, ...f });
      // One table is open at a time: opening the next puts the last away.
      let opened: DialogTable | undefined;
      const open = () => {
        opened?.dispose();
        return (opened = adapter.dialog(where, { calm }));
      };
      try {
        const reach = open().arrowReach();
        if (reach.reached < reach.of) probe('arrow-keys', { rule: 'keys', found: `the arrow keys reach ${reach.reached} of ${reach.of} squares` });

        if (start.mode === 'free' && start.empty) {
          // Rule 15: two taps on an empty square against one.
          const middle = (t: DialogTable) => {
            const squares = t.things().filter((x) => x.role === 'square');
            return squares[Math.floor(squares.length / 2)].id;
          };
          const one = open();
          one.wait(N.everyMs);
          one.press(middle(one));
          one.wait(N.everyMs);
          const once = one.read().squares;
          for (const gap of N.doubleTapMs) {
            const two = open();
            two.wait(N.everyMs);
            two.press(middle(two));
            two.wait(gap);
            two.press(middle(two));
            two.wait(N.everyMs);
            if (!sameSquares(once, two.read().squares)) probe('double-tap', { rule: 15, what: `${gap} ms apart`, found: 'the second tap changed the table' });
          }
        }
        if (start.mode === 'free' && !start.empty) {
          // Rule 20: the press that sweeps the table, then one press to take it back.
          const t = open();
          t.wait(N.everyMs);
          const before = t.read();
          const sweep = t.things().find((x) => x.tags.includes('sweep'));
          if (sweep) {
            t.press(sweep.id);
            t.wait(N.everyMs);
            const lost = pieceCount(before) - pieceCount(t.read());
            if (lost > 1) {
              const undo = t.things().find((x) => x.tags.includes('undo'));
              if (undo) {
                t.press(undo.id);
                t.wait(N.everyMs);
              }
              if (!sameSquares(before.squares, t.read().squares)) probe('stray-press', { rule: 20, found: `one press of ${sweep.name} took ${lost} pieces, and ${undo ? `one press of ${undo.name} did not bring them back` : 'nothing takes it back'}` });
            }
          }
        }
      } finally {
        opened?.dispose();
      }
    }

    // Rule 23: each thing she can do, and what shows it.
    let opened: DialogTable | undefined;
    try {
      for (const action of adapter.actions) {
        const shown = action.shown((where) => {
          opened?.dispose();
          return (opened = adapter.dialog(where, { calm }));
        });
        if (shown === null) lines.push({ part: 'dialog', rule: 23, who: 'actions', where: 'every state', what: action.id, found: `${action.how}: nothing on screen shows it` });
      }
    } finally {
      opened?.dispose();
    }

    // Rule 22 and the names, over every button seen in every sitting.
    for (const [picture, buttons] of pictures) {
      if (buttons.size < 2) continue;
      lines.push({ part: 'dialog', rule: 22, who: 'every child', where: 'every state', what: picture, found: `shown by ${[...buttons].map(([id, name]) => `${name} (${id})`).join(' and ')}` });
    }
    for (const [id, where] of nameless) lines.push({ part: 'dialog', rule: 'names', who: 'every child', where, what: id, found: 'it has no name a screen reader says' });
    for (const [name, found] of doubles) lines.push({ part: 'dialog', rule: 'names', who: 'every child', where: 'every state', what: name, found });

    return [...tally.list(), ...lines];
  };

  const plain = once(false, most);
  const calm = once(true, Math.min(most, opts.calmChildren ?? 2));
  // Rule 25: what fails only with Calm Mode on.
  const have = new Set(plain.map(keyOf));
  const onlyCalm = calm
    .filter((f) => !have.has(keyOf(f)))
    .map((f): Failure => ({ part: 'dialog', rule: 25, who: f.who, where: f.where, what: `rule ${f.rule}${f.what ? ': ' + f.what : ''}`, seed: f.seed, found: `only with Calm Mode on: ${f.found}` }));
  return { failures: [...plain, ...onlyCalm], notes: [], sittings, ms: clock() - started };
}
