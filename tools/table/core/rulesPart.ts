/*
 * The rules part of the table check: made-up children on the game's rules alone, with no page and
 * no clock (docs/dev.md "The table check"). It asks whether what a child builds is kept, how many
 * presses the table tapper needs to do what the game asks, and the rules only the game has.
 *
 * There is no button that leaves here and no wait: those are asked on the dialog and with fingers.
 */
import type { TableAdapter } from './adapter';
import { CHILDREN, coverers, makeChild, type ChildKind } from './children';
import { did, sameSquares, sit, sortOf } from './judge';
import { mixSeed, seeded } from './rng';
import { keyOf, type Failure, type Finding, type Note, type Press, type Words, type Worst } from './types';

export interface PartResult {
  failures: Failure[];
  /** Met by chance by some made-up children, or not asked this time: figures, never lines. A listed line among them is not called gone. */
  unasked: Failure[];
  notes: Note[];
  /** How many sittings were played. */
  sittings: number;
  ms: number;
}

/** One sitting to play alone, press by press (`--child <kind> --state <state> --seed <n>`). */
export interface Only {
  who: string;
  state: string;
  child: number;
  reduced?: boolean;
}

export interface PartOpts {
  children?: number;
  seed?: number;
  only?: Only;
  /** Where a sitting played alone is written, line by line. */
  trace?: (line: string) => void;
}

/** One press in words, for a sitting played alone. */
export function pressText(p: Press, words: Words): string {
  const a = p.answer;
  const act = did(p);
  const unheard = act ? `it did: ${act}` : sameSquares(p.before.squares, p.after.squares) ? 'the table is as it was' : 'the table changed';
  const answer = !a ? unheard : [a.seen ? 'the screen changed' : '', a.tone ? 'a tone' : '', a.words.length ? 'said ' + a.words.join(', ') : ''].filter(Boolean).join(', ') || 'NO ANSWER';
  const state = [p.before.busy ? 'in a wait' : '', p.before.moving ? 'something moving' : ''].filter(Boolean).join(', ');
  return `press ${String(p.n).padStart(3)}  ${(p.at / 1000).toFixed(1).padStart(6)} s  ${p.before.mode}${state ? ' (' + state + ')' : ''}: ${p.thing.id} "${p.thing.name}" (${sortOf(p, words)}) -> ${answer}${act && a ? ` [${act}]` : ''}`;
}

interface Met {
  line: Failure;
  n: number;
  /** How many children met it, by the group they played in (their kind and the state they began in). */
  groups: Map<string, number>;
  sure: boolean;
  asked: boolean;
  whole: boolean;
}

const worse = (a: Worst, b: Worst): Worst => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, Math.max(a[k] ?? 0, b[k] ?? 0)]));

/**
 * Failures as they are met, and the lines they make. What is asked the same way every run is a
 * line (`sure`). What made-up children meet by chance is a figure and never a line: a line must be
 * the same whichever children were made up.
 */
export class Tally {
  private readonly met = new Map<string, Met>();
  /** The lines some child was asked and passed. */
  private readonly passed = new Set<string>();

  /**
   * `group`: who played and where she began. `sure`: every such finding is a line. `whole`: it is
   * about all the children of the group at once, so it is not counted child by child.
   */
  add(group: string, line: Failure, opts: { sure: boolean; unasked?: boolean; passed?: boolean; whole?: boolean }): void {
    const key = keyOf(line);
    if (opts.passed) {
      // Asked of her, and she passed: the line was asked this run. A child of whom it could not be
      // asked no longer keeps it, so when no child fails it the line reads as gone.
      this.passed.add(key);
      if (this.met.get(key)?.asked === false) this.met.delete(key);
      return;
    }
    const asked = !opts.unasked;
    if (!asked && this.passed.has(key)) return;
    let have = this.met.get(key);
    // A child of whom it could not be asked says nothing about a line that others were asked: she is not counted with them.
    if (have?.asked && !asked) return;
    // The first child it was asked of: the line is hers, and the count begins with her.
    if (!have || (asked && !have.asked)) have = { line, n: 0, groups: new Map<string, number>(), sure: false, asked, whole: !!opts.whole };
    have.n++;
    have.groups.set(group, (have.groups.get(group) ?? 0) + 1);
    have.sure ||= opts.sure;
    // The line shows the worst that was met.
    if (have.line.worst && line.worst) have.line = { ...(sum(line.worst) > sum(have.line.worst) ? line : have.line), worst: worse(have.line.worst, line.worst) };
    this.met.set(key, have);
  }

  /** `of`: how many children played in a group. */
  lines(of: (group: string) => number): { failures: Failure[]; unasked: Failure[] } {
    const failures: Failure[] = [];
    const unasked: Failure[] = [];
    for (const { line, n, groups, sure, asked, whole } of this.met.values()) {
      const [group, most] = [...groups].reduce((a, b) => (b[1] / of(b[0]) > a[1] / of(a[0]) ? b : a));
      const counted = line.seed === undefined || whole ? line.found : `${most} of ${of(group)} ${group}${n > most ? ` (${n} children in all)` : ''}; child ${line.seed}: ${line.found}`;
      if (asked && sure) failures.push({ ...line, found: counted });
      else {
        // A number met by chance is no measure.
        unasked.push({ ...line, worst: undefined, slack: undefined, found: asked ? `met by chance (${counted})` : counted });
      }
    }
    return { failures, unasked };
  }
}

const sum = (w: Worst): number => Object.values(w).reduce((a, b) => a + b, 0);
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

export function runRulesPart(adapter: TableAdapter, opts: PartOpts = {}): PartResult {
  const started = Date.now();
  const run = opts.seed ?? 1;
  const N = adapter.numbers;
  const own = adapter.own;
  const tally = new Tally();
  const counts = new Map<string, number>();
  const notes: Note[] = [];
  let sittings = 0;

  for (const start of adapter.starts) {
    const where = start.id;
    if (opts.only && opts.only.state !== where) continue;
    for (const kind of CHILDREN) {
      if (opts.only && opts.only.who !== kind) continue;
      // The row layer and the coverer build on a table with nothing on it.
      if ((kind === 'row-layer' || kind === 'coverer') && !(!start.guided && start.empty)) continue;
      // Where the game asks for one thing at a time, the rules alone are played for the report of rule 21, which is about the table tapper.
      if (start.guided && kind !== 'table-tapper') continue;
      const plan = own?.plays?.(kind, start);
      const n = kind === 'coverer' ? coverers(adapter.seat(where).things()) : (opts.children ?? plan?.children ?? N.children);
      const group = `${kind}s in ${where}`;
      counts.set(group, n);
      const add = (f: Finding, child?: number, whole = false) => tally.add(group, { part: 'rules', rule: f.rule, who: kind, where: f.where ?? where, what: f.what, seed: child, found: f.found, worst: f.worst, slack: f.slack }, { sure: true, unasked: f.unasked, passed: f.passed, whole });
      const figures: number[] = [];
      const finishedIn: number[] = [];
      for (let child = 1; child <= n; child++) {
        if (opts.only && opts.only.child !== child) continue;
        const table = adapter.seat(where);
        const presses = plan?.presses ?? (start.guided ? 600 : N.leaveAfter);
        const she = makeChild(kind as ChildKind, seeded(mixSeed(run, adapter.name, where, kind, child)), presses, child);
        const until = start.guided ? () => table.finished() : plan?.until;
        const played = sit(table, (things, state) => she.next(things, state), { everyMs: 0, until });
        sittings++;
        if (opts.trace) {
          opts.trace(`${kind}, child ${child}, on the rules alone, opened in ${where}`);
          for (const p of played) opts.trace('  ' + pressText(p, adapter.words));
        }

        if (start.guided) {
          if (table.finished()) finishedIn.push(played.length);
          opts.trace?.(table.finished() ? `  done in ${played.length} presses` : `  not done after ${played.length} presses`);
          continue;
        }
        const kept = table.kept();
        if (kept && !sameSquares(kept, table.read().squares)) add({ rule: 27, found: 'the table opened again does not hold the same pieces' }, child);
        const asked = own?.onRules?.({ kind, start, table, played, chose: she.chose, how: she.how });
        for (const f of asked?.findings ?? []) {
          add(f, child);
          opts.trace?.(`  ${f.unasked ? 'not asked' : f.passed ? 'passes' : 'FAILS'} rule ${f.rule}${f.what ? ', ' + f.what : ''}: ${f.found}`);
        }
        if (asked?.figure !== undefined) figures.push(asked.figure);
      }
      if (opts.only) continue;

      if (start.guided) {
        const text = finishedIn.length ? `; presses needed: least ${Math.min(...finishedIn)}, middle ${median(finishedIn)}, most ${Math.max(...finishedIn)}` : '';
        notes.push({ part: 'rules', rule: 21, where, text: `${finishedIn.length} of ${n} table tappers did what was asked, pressing squares only${text}` });
        continue;
      }
      const all = own?.ofAll?.(kind, start, figures);
      for (const f of all?.findings ?? []) add(f, f.child, true);
      for (const note of all?.notes ?? []) notes.push({ part: 'rules', rule: note.rule, where, text: note.text });
    }
  }
  const { failures, unasked } = tally.lines((group) => counts.get(group) ?? 1);
  return { failures, unasked, notes, sittings, ms: Date.now() - started };
}
